import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  createEngineState,
  createEngineStateFromDocument,
  createKamiDocument,
  createRotationCommand,
  crease,
  cut,
  reflect,
  rotate,
  type KamiCommand,
  type KamiDocument,
  type InternalEngineState,
  type Vec2,
  type Vec3,
} from '../src/index';

const VERTICAL_PLANE = {
  point: [200, 0, 0] as const,
  normal: [1, 0, 0] as const,
};

const HORIZONTAL_PLANE = {
  point: [0, 200, 0] as const,
  normal: [0, 1, 0] as const,
};

function countPoint2d(points: readonly Vec2[], expected: Vec2): number {
  return points.filter((point) => point[0] === expected[0] && point[1] === expected[1]).length;
}

function expectPointListClose(actual: readonly Vec2[] | readonly Vec3[], expected: readonly number[][]): void {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((point, pointIndex) => {
    expect(point).toHaveLength(expected[pointIndex].length);
    point.forEach((value, coordinateIndex) => {
      expect(value).toBeCloseTo(expected[pointIndex][coordinateIndex]!, 6);
    });
  });
}

function expectStateToMatchSnapshot(state: InternalEngineState, snapshot: Record<string, unknown>): void {
  expect(state.historyPointer).toBe(snapshot.historyPointer);
  expect(state.polygons).toEqual(snapshot.polygons);
  expect(state.border).toEqual(snapshot.border);
  expectPointListClose(state.vertices2d, snapshot.vertices2d as number[][]);
  expectPointListClose(state.vertices3d, snapshot.vertices3d as number[][]);
}

function loadOracleSnapshots(exampleName: string): Record<string, unknown>[] {
  const oracleScript = fileURLToPath(new URL('../../../origamieditor3d/tools/run_oracle_harness.sh', import.meta.url));
  const output = execFileSync('sh', [oracleScript, '--example', exampleName], {
    encoding: 'utf8',
  });

  return (JSON.parse(output) as { snapshots: Record<string, unknown>[] }).snapshots;
}

async function loadExampleDocument(exampleName: string): Promise<KamiDocument> {
  const oriModulePath = fileURLToPath(new URL('../../ori/src/index.ts', import.meta.url));
  const examplePath = fileURLToPath(new URL(`../../../origamieditor3d/res/models/examples/${exampleName}.ori`, import.meta.url));
  const { importOri } = (await import(oriModulePath)) as {
    importOri: (bytes: Uint8Array) => { document: KamiDocument };
  };
  return importOri(new Uint8Array(readFileSync(examplePath))).document;
}

describe('Gen2 fold topology and replay', () => {
  it('reuses a single shared-edge cut node across adjacent polygons', () => {
    const state = createEngineState('square');

    crease(state, VERTICAL_PLANE);
    crease(state, HORIZONTAL_PLANE);

    expect(state.vertices2d).toHaveLength(9);
    expect(state.cutPolygonNodes).toHaveLength(3);
    expect(countPoint2d(state.vertices2d, [200, 200])).toBe(1);
  });

  it('updates the border during global cut splitting without compacting removed topology', () => {
    const state = createEngineState('square');

    cut(state, VERTICAL_PLANE);

    expect(state.vertices2d.slice(4)).toEqual([
      [200, 0],
      [200, 400],
    ]);
    expect(state.polygons).toEqual([[], [0, 4, 5, 3]]);
    expect(state.border).toEqual([0, 4, 1, 2, 5, 3]);
  });

  it('shrinks away empty polygons before later global operations execute', () => {
    const state = createEngineState('square');

    cut(state, VERTICAL_PLANE);
    reflect(state, HORIZONTAL_PLANE);

    expect(state.polygons).toHaveLength(2);
    expect(state.polygons.every((polygon) => polygon.length > 0)).toBe(true);
    expect(state.vertices3d[3]).toEqual([0, 0, 0]);
    expect(state.vertices3d[5]).toEqual([200, 0, 0]);
  });

  it('treats crease as a zero-angle rotation while still applying Gen2 splits', () => {
    const state = createEngineState('square');
    const originalVertices = [...state.vertices3d];

    crease(state, VERTICAL_PLANE);

    expect(state.vertices3d.slice(0, 4)).toEqual(originalVertices);
    expect(state.vertices3d.slice(4)).toEqual([
      [200, 0, 0],
      [200, 400, 0],
    ]);
    expect(state.polygons).toEqual([
      [4, 1, 2, 5],
      [0, 4, 5, 3],
    ]);
    expect(state.border).toEqual([0, 4, 1, 2, 5, 3]);
  });

  it('wires global rotation through replay/history with 3D fold-axis motion', () => {
    const state = createEngineStateFromDocument(createKamiDocument('square', [createRotationCommand(VERTICAL_PLANE, 90)]));

    expect(state.historyPointer).toBe(1);
    expect(state.vertices3d[1]).toEqual([200, 0, 200]);
    expect(state.vertices3d[2]).toEqual([200, 400, 200]);
    expect(state.polygons).toEqual([
      [4, 1, 2, 5],
      [0, 4, 5, 3],
    ]);
  });

  it('matches early Java-oracle snapshots for the first supported bundled fixture steps', async () => {
    const candidates = ['boat', 'frog', 'lily', 'masubox'] as const;
    const candidateStates = await Promise.all(
      candidates.map(async (exampleName) => {
        const document = await loadExampleDocument(exampleName);
        const executablePrefixLength = document.commands.findIndex((command: KamiCommand) => command.targetPolygonId !== undefined);
        const supportedSteps = Math.min(executablePrefixLength === -1 ? document.commands.length : executablePrefixLength, 2);
        return { exampleName, document, supportedSteps };
      }),
    );
    const chosen = candidateStates
      .find((candidate) => candidate.supportedSteps > 0);

    expect(chosen).toBeDefined();

    const oracleSnapshots = loadOracleSnapshots(chosen!.exampleName);
    for (let step = 0; step <= chosen!.supportedSteps; step += 1) {
      const state = createEngineStateFromDocument(chosen!.document, step);
      expectStateToMatchSnapshot(state, oracleSnapshots[step]!);
    }
  });

  it('applies global rotate incrementally through the public command API', () => {
    const state = createEngineState('square');

    rotate(state, VERTICAL_PLANE, 90);

    expect(state.historyPointer).toBe(1);
    expect(state.history).toHaveLength(1);
    expect(state.vertices3d[1]).toEqual([200, 0, 200]);
  });
});