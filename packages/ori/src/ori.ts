import {
  createCreaseCommand,
  createCutCommand,
  createKamiDocument,
  createReflectionCommand,
  createRotationCommand,
} from '@kamijs/core';
import type { KamiCommand, KamiDocument, PaperSpec, PaperType, Vec2, Vec3 } from '@kamijs/core';

import { extractJavaLzw } from './lzw';

const ORI_MAGIC = [0x4f, 0x45, 0x33, 0x44] as const;
const ORI_EOF = 0x0a454f46;
const PAPER_COLOR_PAYLOAD = 0x43;
const RAW_BLOCK_LENGTH = 16;
const ORIGINS: readonly Vec3[] = [
  [0, 0, 0],
  [400, 0, 0],
  [0, 400, 0],
  [0, 0, 400],
];

const PAPER_TYPE_BY_ORI_ID: Record<string, PaperType> = {
  A: 'a4',
  N: 'square',
  H: 'hexagon',
  D: 'dollar',
  F: 'forint',
  E: 'custom',
};

export type OriVersion = 2 | 3;
export type OriPaperColor = readonly [number, number, number];

export interface OriImportOptions {
  preserveRawBlocks?: boolean;
}

export interface OriImportMetadata {
  version: OriVersion;
  paperColor?: OriPaperColor;
  rawBlocks?: Uint8Array[];
}

export interface OriImportResult {
  document: KamiDocument;
  metadata: OriImportMetadata;
}

class ByteReader {
  private offset = 0;

  constructor(private readonly bytes: Uint8Array) {}

  get remaining(): number {
    return this.bytes.length - this.offset;
  }

  readUint8(): number {
    this.ensure(1);
    const value = this.bytes[this.offset]!;
    this.offset += 1;
    return value;
  }

  readUint32BE(): number {
    this.ensure(4);
    const value =
      ((this.bytes[this.offset]! << 24) >>> 0) |
      (this.bytes[this.offset + 1]! << 16) |
      (this.bytes[this.offset + 2]! << 8) |
      this.bytes[this.offset + 3]!;
    this.offset += 4;
    return value >>> 0;
  }

  readFloat32BE(): number {
    this.ensure(4);
    const view = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.offset, 4);
    const value = view.getFloat32(0, false);
    this.offset += 4;
    return value;
  }

  readBytes(length: number): Uint8Array {
    this.ensure(length);
    const value = this.bytes.slice(this.offset, this.offset + length);
    this.offset += length;
    return value;
  }

  private ensure(length: number): void {
    if (this.offset + length > this.bytes.length) {
      throw new Error('Unexpected end of ORI payload.');
    }
  }
}

function hasOriMagic(bytes: Uint8Array): boolean {
  return ORI_MAGIC.every((value, index) => bytes[index] === value);
}

function signExtend16(value: number): number {
  return value & 0x8000 ? value - 0x10000 : value;
}

function decodeComponent(intHigh: number, intLow: number, fracHigh: number, fracLow: number): number {
  const integer = signExtend16((intHigh << 8) | intLow);
  const fraction = (fracHigh << 8) | fracLow;
  return integer + Math.sign(integer) * fraction / 65536;
}

function decodePaperType(oriPaperType: number): PaperType {
  const decoded = PAPER_TYPE_BY_ORI_ID[String.fromCharCode(oriPaperType)];
  if (decoded === undefined) {
    throw new Error(`Unsupported ORI paper type: ${oriPaperType}.`);
  }
  return decoded;
}

function readPaper(reader: ByteReader): PaperSpec {
  const paperType = decodePaperType(reader.readUint8());
  if (paperType !== 'custom') {
    reader.readUint8();
    return { type: paperType };
  }

  const cornerCount = reader.readUint8();
  const corners: Vec2[] = [];
  for (let index = 0; index < cornerCount; index += 1) {
    corners.push([reader.readFloat32BE(), reader.readFloat32BE()]);
  }
  return { type: 'custom', corners };
}

function readPaperColor(reader: ByteReader): OriPaperColor {
  return [reader.readUint8(), reader.readUint8(), reader.readUint8()];
}

function readPayloads(reader: ByteReader, count: number): OriPaperColor | undefined {
  let paperColor: OriPaperColor | undefined;
  for (let index = 0; index < count; index += 1) {
    const payloadId = reader.readUint8();
    if (payloadId === PAPER_COLOR_PAYLOAD) {
      paperColor = readPaperColor(reader);
      continue;
    }
    throw new Error(`Unsupported ORI payload block: 0x${payloadId.toString(16)}.`);
  }
  return paperColor;
}

function decodeCommandBlock(block: Uint8Array): KamiCommand {
  const commandByte = block[0]!;
  const origin = ORIGINS[Math.floor((commandByte % 32) / 8)]!;

  const x = decodeComponent(block[4]!, block[5]!, block[6]!, block[7]!);
  const y = decodeComponent(block[8]!, block[9]!, block[10]!, block[11]!);
  const z = decodeComponent(block[12]!, block[13]!, block[14]!, block[15]!);

  const point: Vec3 = [x + origin[0], y + origin[1], z + origin[2]];
  const normal: Vec3 = Math.floor(commandByte / 32) === 1 ? [-x, -y, -z] : [x, y, z];
  const plane = { point, normal };
  const commandId = commandByte % 8;
  const angleDeg = block[1]!;
  const polygonIndex = (block[2]! << 8) | block[3]!;

  switch (commandId) {
    case 1:
      return createReflectionCommand(plane);
    case 2:
      return createRotationCommand(plane, angleDeg);
    case 3:
      return createRotationCommand(plane, -angleDeg);
    case 4:
      return createReflectionCommand(plane, polygonIndex);
    case 5:
      return createRotationCommand(plane, angleDeg, polygonIndex);
    case 6:
      return createRotationCommand(plane, -angleDeg, polygonIndex);
    case 7:
      return createCreaseCommand(plane);
    default:
      return polygonIndex === 0xffff ? createCutCommand(plane) : createCutCommand(plane, polygonIndex);
  }
}

function readCommandBlocks(reader: ByteReader, preserveRawBlocks: boolean): { commands: KamiCommand[]; rawBlocks?: Uint8Array[] } {
  const commands: KamiCommand[] = [];
  const rawBlocks: Uint8Array[] | undefined = preserveRawBlocks ? [] : undefined;

  while (reader.remaining > 0) {
    const header = reader.readUint32BE();
    if (header === ORI_EOF) {
      break;
    }

    const block = new Uint8Array(RAW_BLOCK_LENGTH);
    block[0] = (header >>> 24) & 0xff;
    block[1] = (header >>> 16) & 0xff;
    block[2] = (header >>> 8) & 0xff;
    block[3] = header & 0xff;
    block.set(reader.readBytes(RAW_BLOCK_LENGTH - 4), 4);

    commands.push(decodeCommandBlock(block));
    rawBlocks?.push(block);
  }

  return { commands, rawBlocks };
}

function createDocumentMetadata(
  version: OriVersion,
  paperColor: OriPaperColor | undefined,
  rawBlocks: readonly Uint8Array[] | undefined,
): Record<string, unknown> {
  return {
    import: {
      source: 'ori',
      oriVersion: version,
      ...(paperColor === undefined ? {} : { paperColor: [...paperColor] }),
      ...(rawBlocks === undefined ? {} : { rawOriBlocks: rawBlocks.map((block) => Array.from(block)) }),
    },
  };
}

function decodeOriBytes(bytes: Uint8Array): Uint8Array {
  return hasOriMagic(bytes) ? bytes : extractJavaLzw(bytes);
}

export function importOri(bytes: Uint8Array, options: OriImportOptions = {}): OriImportResult {
  const payload = decodeOriBytes(bytes);
  const reader = new ByteReader(payload);

  if (!hasOriMagic(payload)) {
    throw new Error('Invalid ORI header. Expected OE3D magic.');
  }

  reader.readBytes(ORI_MAGIC.length);
  const versionByte = reader.readUint8();
  const modeOrPayloadCount = reader.readUint8();

  let version: OriVersion;
  if (versionByte === 3) {
    version = 3;
  } else if (versionByte === 2 && modeOrPayloadCount === 0x63) {
    version = 2;
  } else {
    throw new Error(`Unsupported ORI version header: ${versionByte}.`);
  }

  const paper = readPaper(reader);
  const paperColor = version === 3 && modeOrPayloadCount !== 0x63 ? readPayloads(reader, modeOrPayloadCount) : undefined;
  const { commands, rawBlocks } = readCommandBlocks(reader, options.preserveRawBlocks === true);

  const document = createKamiDocument(
    paper,
    commands,
    createDocumentMetadata(version, paperColor, rawBlocks),
  );

  return {
    document,
    metadata: {
      version,
      ...(paperColor === undefined ? {} : { paperColor }),
      ...(rawBlocks === undefined ? {} : { rawBlocks }),
    },
  };
}