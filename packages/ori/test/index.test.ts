import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createEngineStateFromDocument, createKamiDocument, createRotationCommand } from '@kamijs/core';
import { describe, expect, it } from 'vitest';

import { importOri, parseKamiJson, serializeKamiJson } from '../src/index';

function float32Bytes(value: number): number[] {
  const buffer = new ArrayBuffer(4);
  new DataView(buffer).setFloat32(0, value, false);
  return [...new Uint8Array(buffer)];
}

function buildOriBytes(version: 2 | 3, paperType: string, corners: ReadonlyArray<readonly [number, number]>, extra: number[]): Uint8Array {
  return Uint8Array.from([
    0x4f,
    0x45,
    0x33,
    0x44,
    version,
    version === 2 ? 0x63 : 0x01,
    paperType.charCodeAt(0),
    paperType === 'E' ? corners.length : 0,
    ...corners.flatMap(([x, y]) => [...float32Bytes(x), ...float32Bytes(y)]),
    ...extra,
    0x0a,
    0x45,
    0x4f,
    0x46,
  ]);
}

describe('@kamijs/ori import', () => {
  it('decodes ORI v2 command blocks into a KamiDocument', () => {
    const bytes = buildOriBytes(2, 'N', [], [
      0x2c,
      0x00,
      0x00,
      0x07,
      0x00,
      0x0a,
      0x00,
      0x00,
      0x00,
      0x14,
      0x00,
      0x00,
      0x00,
      0x1e,
      0x00,
      0x00,
      0x00,
      0x00,
      0xff,
      0xff,
      0x00,
      0x05,
      0x00,
      0x00,
      0x00,
      0x06,
      0x00,
      0x00,
      0x00,
      0x07,
      0x00,
      0x00,
    ]);

    const result = importOri(bytes);

    expect(result.metadata.version).toBe(2);
    expect(result.document.paper).toEqual({ type: 'square' });
    expect(result.document.commands).toEqual([
      {
        kind: 'reflect',
        plane: {
          point: [410, 20, 30],
          normal: [-10, -20, -30],
        },
        targetPolygonId: 7,
      },
      {
        kind: 'cut',
        plane: {
          point: [5, 6, 7],
          normal: [5, 6, 7],
        },
      },
    ]);
    expect(createEngineStateFromDocument(result.document).history).toHaveLength(2);
  });

  it('decodes ORI v3 metadata and preserves raw blocks when requested', () => {
    const bytes = buildOriBytes(
      3,
      'E',
      [
        [0, 0],
        [2, 0],
        [2, 1],
        [0, 1],
      ],
      [
        0x43,
        10,
        20,
        30,
        0x03,
        0x5a,
        0xff,
        0xff,
        0x00,
        0x01,
        0x40,
        0x00,
        0x00,
        0x02,
        0x80,
        0x00,
        0x00,
        0x03,
        0xc0,
        0x00,
      ],
    );

    const result = importOri(bytes, { preserveRawBlocks: true });

    expect(result.metadata).toEqual({
      version: 3,
      paperColor: [10, 20, 30],
      rawBlocks: [
        Uint8Array.from([0x03, 0x5a, 0xff, 0xff, 0x00, 0x01, 0x40, 0x00, 0x00, 0x02, 0x80, 0x00, 0x00, 0x03, 0xc0, 0x00]),
      ],
    });
    expect(result.document.paper).toEqual({
      type: 'custom',
      corners: [
        [0, 0],
        [2, 0],
        [2, 1],
        [0, 1],
      ],
    });
    expect(result.document.commands).toEqual([
      {
        kind: 'rotate',
        angleDeg: -90,
        plane: {
          point: [1.25, 2.5, 3.75],
          normal: [1.25, 2.5, 3.75],
        },
      },
    ]);
    expect(result.document.metadata).toEqual({
      import: {
        source: 'ori',
        oriVersion: 3,
        paperColor: [10, 20, 30],
        rawOriBlocks: [[3, 90, 255, 255, 0, 1, 64, 0, 0, 2, 128, 0, 0, 3, 192, 0]],
      },
    });
  });

  it('imports the bundled boat example through the compressed ORI path', () => {
    const boatPath = fileURLToPath(new URL('../../../origamieditor3d/res/models/examples/boat.ori', import.meta.url));
    const result = importOri(new Uint8Array(readFileSync(boatPath)));

    expect(result.document.paper).toEqual({ type: 'square' });
    expect(result.document.commands).toHaveLength(9);
    expect(result.metadata.version).toBe(3);
    expect(result.metadata.paperColor).toEqual([10, 186, 132]);
    expect(result.document.metadata).toEqual({
      import: {
        source: 'ori',
        oriVersion: 3,
        paperColor: [10, 186, 132],
      },
    });
  });
});

describe('@kamijs/ori Kami JSON', () => {
  it('round-trips a KamiDocument through the JSON format', () => {
    const document = createKamiDocument(
      {
        type: 'custom',
        corners: [
          [0, 0],
          [4, 0],
          [4, 2],
          [0, 2],
        ],
      },
      [
        createRotationCommand(
          {
            point: [10, 0, 0],
            normal: [-1, 0, 0],
          },
          180,
          3,
        ),
      ],
      {
        name: 'roundtrip',
        import: {
          source: 'ori',
          oriVersion: 3,
          paperColor: [1, 2, 3],
          rawOriBlocks: [[1, 2, 3, 4]],
        },
      },
    );

    const json = serializeKamiJson(document, true);

    expect(parseKamiJson(json)).toEqual(document);
  });
});