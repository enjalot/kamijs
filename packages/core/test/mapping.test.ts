import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  createEngineState,
  createEngineStateFromDocument,
  cut,
  find3dImageOf,
  findPolygonContaining,
  getPolygonPoints2d,
  polygonSelect,
  reflect,
  rotate,
  type InternalEngineState,
  type KamiCommand,
  type KamiDocument,
  type PolygonId,
  type Vec2,
  type Vec3,
} from '../src/index';

const VERTICAL_PLANE = {
  point: [200, 0, 0] as const,
  normal: [1, 0, 0] as const,
};

function expectVec3Close(actual: Vec3 | null, expected: readonly number[]): void {
  expect(actual).not.toBeNull();
  actual!.forEach((value, index) => {
    expect(value).toBeCloseTo(expected[index]!, 6);
  });
}

function loadOracleSnapshots(exampleName: string): Record<string, unknown>[] {
  const oracleScript = fileURLToPath(new URL('../../../origamieditor3d/tools/run_oracle_harness.sh', import.meta.url));
  const output = execFileSync('sh', [oracleScript, '--example', exampleName], {
    encoding: 'utf8',
  });

  return (JSON.parse(output) as { snapshots: Record<string, unknown>[] }).snapshots;
}

type OracleSnapshot = {
  polygons: number[][];
  border: number[];
};

function loadOracleQueries(exampleName: string, step: number, points: readonly Vec2[]) {
  const oracleScript = fileURLToPath(new URL('../../../origamieditor3d/tools/run_oracle_harness.sh', import.meta.url));
  const args = ['--example', exampleName, '--step', String(step)];
  for (const point of points) {
    args.push('--query2d', String(point[0]), String(point[1]));
  }

  const output = execFileSync('sh', [oracleScript, ...args], {
    encoding: 'utf8',
  });

  return JSON.parse(output) as {
    step: number;
    queries: Array<{ point2d: number[]; polygon: number; image3d: number[] | null }>;
  };
}

async function loadExampleDocument(exampleName: string): Promise<KamiDocument> {
  const oriModulePath = fileURLToPath(new URL('../../ori/src/index.ts', import.meta.url));
  const examplePath = fileURLToPath(new URL(`../../../origamieditor3d/res/models/examples/${exampleName}.ori`, import.meta.url));
  const { importOri } = (await import(oriModulePath)) as {
    importOri: (bytes: Uint8Array) => { document: KamiDocument };
  };
  return importOri(new Uint8Array(readFileSync(examplePath))).document;
}

function centroidOfPolygon(state: InternalEngineState, polygonIndex: PolygonId): Vec2 {
  const points = getPolygonPoints2d(state, state.polygons[polygonIndex]!);
  const center = points.reduce<[number, number]>(
    (sum, point) => [sum[0] + point[0] / points.length, sum[1] + point[1] / points.length],
    [0, 0],
  );
  return center;
}

function activePolygonIds(state: InternalEngineState): PolygonId[] {
  return state.polygons
    .map((polygon, index) => ({ polygon, index }))
    .filter(({ polygon }) => polygon.length > 2)
    .map(({ index }) => index);
}

describe('mapping queries and partial operations', () => {
  it('finds containing polygons and maps 2D points into folded 3D space', () => {
    const state = createEngineState('square');

    rotate(state, VERTICAL_PLANE, 90);

    expect(findPolygonContaining(state, [100, 200])).toBe(1);
    expect(findPolygonContaining(state, [300, 200])).toBe(0);
    expect(findPolygonContaining(state, [200, 200])).toBe(0);
    expectVec3Close(find3dImageOf(state, [100, 200]), [100, 200, 0]);
    expectVec3Close(find3dImageOf(state, [300, 200]), [200, 200, 100]);
    expectVec3Close(find3dImageOf(state, [200, 200]), [200, 200, 0]);
  });

  it('selects connected polygons only through vertices off the selection plane', () => {
    const state = createEngineState('square');

    rotate(state, VERTICAL_PLANE, 0);
    rotate(state, { point: [0, 200, 0], normal: [0, 1, 0] }, 0);

    const topLeft = findPolygonContaining(state, [100, 300]);
    const bottomLeft = findPolygonContaining(state, [100, 100]);
    const topRight = findPolygonContaining(state, [300, 300]);
    const bottomRight = findPolygonContaining(state, [300, 100]);

    expect(topLeft).not.toBeNull();
    expect(bottomLeft).not.toBeNull();
    expect(topRight).not.toBeNull();
    expect(bottomRight).not.toBeNull();

    const selection = polygonSelect(state, VERTICAL_PLANE, topLeft!);
    expect(selection).toContain(topLeft!);
    expect(selection).toContain(bottomLeft!);
    expect(selection).not.toContain(topRight!);
    expect(selection).not.toContain(bottomRight!);
  });

  it('applies partial reflect and rotate only to the selected region', () => {
    const reflected = createEngineState('square');
    rotate(reflected, VERTICAL_PLANE, 0);

    const leftPolygon = findPolygonContaining(reflected, [100, 200]);
    expect(leftPolygon).toBe(1);

    reflect(reflected, VERTICAL_PLANE, leftPolygon!);
    expect(reflected.vertices3d[0]).toEqual([400, 0, 0]);
    expect(reflected.vertices3d[3]).toEqual([400, 400, 0]);
    expect(reflected.vertices3d[1]).toEqual([400, 0, 0]);
    expect(reflected.vertices3d[2]).toEqual([400, 400, 0]);

    const rotated = createEngineState('square');
    rotate(rotated, VERTICAL_PLANE, 0);
    rotate(rotated, VERTICAL_PLANE, 90, leftPolygon!);

    expectVec3Close(rotated.vertices3d[0]!, [200, 0, -200]);
    expectVec3Close(rotated.vertices3d[3]!, [200, 400, -200]);
    expect(rotated.vertices3d[1]).toEqual([400, 0, 0]);
    expect(rotated.vertices3d[2]).toEqual([400, 400, 0]);
  });

  it('keeps selected polygon indices stable during partial cuts', () => {
    const state = createEngineState('square');
    rotate(state, VERTICAL_PLANE, 0);

    const rightPolygon = findPolygonContaining(state, [300, 200]);
    expect(rightPolygon).toBe(0);

    cut(state, VERTICAL_PLANE, rightPolygon!);

    expect(state.polygons[0]).toEqual([]);
    expect(state.polygons[1]).toEqual([0, 4, 5, 3]);
    expect(state.vertices2d.slice(4)).toEqual([
      [200, 0],
      [200, 400],
    ]);
  });

  it('matches Java-oracle partial-step snapshots and sampled mapping queries for a bundled example', async () => {
    const candidates = ['masubox', 'frog', 'lily', 'boat'] as const;
    const candidateStates = await Promise.all(
      candidates.map(async (exampleName) => {
        const document = await loadExampleDocument(exampleName);
        const firstPartialIndex = document.commands.findIndex((command: KamiCommand) => command.targetPolygonId !== undefined);
        return { exampleName, document, firstPartialIndex };
      }),
    );
    const chosen = candidateStates.find((candidate) => candidate.firstPartialIndex >= 0);

    expect(chosen).toBeDefined();

    const step = chosen!.firstPartialIndex + 1;
    const state = createEngineStateFromDocument(chosen!.document, step);
    const oracleSnapshots = loadOracleSnapshots(chosen!.exampleName) as OracleSnapshot[];
    expect(state.polygons).toEqual(oracleSnapshots[step]!.polygons);
    expect(state.border).toEqual(oracleSnapshots[step]!.border);

    const samplePoints = activePolygonIds(state).slice(0, 3).map((polygonIndex) => centroidOfPolygon(state, polygonIndex));
    expect(samplePoints.length).toBeGreaterThan(0);

    const oracleQueries = loadOracleQueries(chosen!.exampleName, step, samplePoints);
    oracleQueries.queries.forEach((query, index) => {
      expect(findPolygonContaining(state, samplePoints[index]!)).toBe(query.polygon);

      const image = find3dImageOf(state, samplePoints[index]!);
      if (query.image3d === null) {
        expect(image).toBeNull();
      }
      else {
        expectVec3Close(image, query.image3d);
      }
    });
  });
});