import {
  createCreaseCommand,
  createCutCommand,
  createKamiDocument,
  createReflectionCommand,
  createRotationCommand,
} from '@kamijs/core';
import type { KamiCommand, KamiDocument, PaperSpec, Plane, Vec2, Vec3 } from '@kamijs/core';

export const KAMI_JSON_SCHEMA_VERSION = 1;

type JsonObject = Record<string, unknown>;

interface JsonPlane {
  point: Vec3;
  normal: Vec3;
}

interface JsonCommandBase {
  kind: KamiCommand['kind'];
  plane: JsonPlane;
  targetPolygonId?: number;
}

interface JsonRotationCommand extends JsonCommandBase {
  kind: 'rotate';
  angleDeg: number;
}

type JsonCommand = Exclude<JsonCommandBase, { kind: 'rotate' }> | JsonRotationCommand;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireObject(value: unknown, label: string): JsonObject {
  if (!isObject(value)) {
    throw new Error(`${label} must be an object.`);
  }
  return value;
}

function requireNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`);
  }
  return value;
}

function requireInteger(value: unknown, label: string): number {
  const number = requireNumber(value, label);
  if (!Number.isInteger(number)) {
    throw new Error(`${label} must be an integer.`);
  }
  return number;
}

function requireVec2(value: unknown, label: string): Vec2 {
  if (!Array.isArray(value) || value.length !== 2) {
    throw new Error(`${label} must be a [x, y] tuple.`);
  }
  return [requireNumber(value[0], `${label}[0]`), requireNumber(value[1], `${label}[1]`)];
}

function requireVec3(value: unknown, label: string): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) {
    throw new Error(`${label} must be a [x, y, z] tuple.`);
  }
  return [
    requireNumber(value[0], `${label}[0]`),
    requireNumber(value[1], `${label}[1]`),
    requireNumber(value[2], `${label}[2]`),
  ];
}

function parsePaper(value: unknown): PaperSpec {
  const paper = requireObject(value, 'paper');
  const type = paper.type;

  if (
    type !== 'a4' &&
    type !== 'square' &&
    type !== 'hexagon' &&
    type !== 'dollar' &&
    type !== 'forint' &&
    type !== 'custom'
  ) {
    throw new Error('paper.type must be a supported PaperType.');
  }

  if (type !== 'custom') {
    return { type };
  }

  if (!Array.isArray(paper.corners)) {
    throw new Error('paper.corners must be present for custom paper.');
  }

  return {
    type: 'custom',
    corners: paper.corners.map((corner, index) => requireVec2(corner, `paper.corners[${index}]`)),
  };
}

function parsePlane(value: unknown, label: string): Plane {
  const plane = requireObject(value, label);
  return {
    point: requireVec3(plane.point, `${label}.point`),
    normal: requireVec3(plane.normal, `${label}.normal`),
  };
}

function parseCommand(value: unknown, index: number): KamiCommand {
  const command = requireObject(value, `commands[${index}]`);
  const kind = command.kind;
  const plane = parsePlane(command.plane, `commands[${index}].plane`);
  const targetPolygonId =
    command.targetPolygonId === undefined
      ? undefined
      : requireInteger(command.targetPolygonId, `commands[${index}].targetPolygonId`);

  switch (kind) {
    case 'reflect':
      return createReflectionCommand(plane, targetPolygonId);
    case 'rotate':
      return createRotationCommand(
        plane,
        requireNumber(command.angleDeg, `commands[${index}].angleDeg`),
        targetPolygonId,
      );
    case 'crease':
      return createCreaseCommand(plane, targetPolygonId);
    case 'cut':
      return createCutCommand(plane, targetPolygonId);
    default:
      throw new Error(`Unsupported command kind at commands[${index}].`);
  }
}

function serializeCommand(command: KamiCommand): JsonCommand {
  const base = {
    kind: command.kind,
    plane: {
      point: [...command.plane.point] as Vec3,
      normal: [...command.plane.normal] as Vec3,
    },
    ...(command.targetPolygonId === undefined ? {} : { targetPolygonId: command.targetPolygonId }),
  };

  if (command.kind === 'rotate') {
    return { ...base, kind: 'rotate', angleDeg: command.angleDeg };
  }

  return base;
}

export function parseKamiJson(json: string): KamiDocument {
  const parsed = JSON.parse(json) as unknown;
  const root = requireObject(parsed, 'Kami JSON root');

  if (root.schemaVersion !== KAMI_JSON_SCHEMA_VERSION) {
    throw new Error(`Unsupported Kami JSON schemaVersion: ${String(root.schemaVersion)}.`);
  }

  if (!Array.isArray(root.commands)) {
    throw new Error('commands must be an array.');
  }

  const metadata = root.metadata;
  if (metadata !== undefined && !isObject(metadata)) {
    throw new Error('metadata must be an object when present.');
  }

  return createKamiDocument(
    parsePaper(root.paper),
    root.commands.map((command, index) => parseCommand(command, index)),
    metadata,
  );
}

export function serializeKamiJson(document: KamiDocument, pretty = false): string {
  return JSON.stringify(
    {
      schemaVersion: KAMI_JSON_SCHEMA_VERSION,
      paper:
        document.paper.type === 'custom'
          ? { type: 'custom', corners: document.paper.corners?.map((corner) => [...corner] as Vec2) }
          : { type: document.paper.type },
      ...(document.metadata === undefined ? {} : { metadata: document.metadata }),
      commands: document.commands.map(serializeCommand),
    },
    null,
    pretty ? 2 : undefined,
  );
}