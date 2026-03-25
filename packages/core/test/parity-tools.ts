import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  applyCommand,
  createEngineState,
  find3dImageOf,
  findPolygonContaining,
  getPolygonPoints2d,
  type InternalEngineState,
  type KamiDocument,
  type PolygonId,
  type Vec2,
} from '../src/index';

export const CANONICAL_FIXTURES_DIR_ENV = 'KAMI_CANONICAL_FIXTURES_DIR';
export const CANONICAL_EXAMPLES_ENV = 'KAMI_CANONICAL_EXAMPLES';
export const PARITY_DEBUG_ENV = 'KAMI_PARITY_DEBUG';
export const DEFAULT_CANONICAL_EXAMPLES = ['frog', 'lily', 'boat', 'masubox'] as const;

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const ORIGAMI_ROOT = join(REPO_ROOT, 'origamieditor3d');
const ORACLE_BUILD_DIR = join(ORIGAMI_ROOT, 'build/oracle-classes');
const ORACLE_SOURCE_LIST = join(ORIGAMI_ROOT, 'build/oracle-sources.list');
const ORACLE_MAIN_CLASS = 'origamieditor3d.origami.OracleHarness';
const ORACLE_SOURCES_DIR = join(ORIGAMI_ROOT, 'origamieditor3d');
const BUNDLED_FIXTURES_DIR = join(ORIGAMI_ROOT, 'res/models/examples');
const ORI_MODULE_PATH = fileURLToPath(new URL('../../ori/src/index.ts', import.meta.url));
const ORACLE_MAX_BUFFER = 64 * 1024 * 1024;
const QUERY_CANDIDATE_LIMIT = 12;
const QUERY_POINT_LIMIT = 3;
const COORDINATE_TOLERANCE = 1e-6;

let oracleCompiled = false;
let importOriPromise:
  | Promise<{
      importOri: (bytes: Uint8Array) => { document: KamiDocument };
    }>
  | undefined;

type OracleSnapshot = {
  historyPointer: number;
  vertices2d: number[][];
  vertices3d: number[][];
  polygons: number[][];
  border: number[];
};

type OracleSnapshotPayload = {
  source: {
    kind: string;
    value: string;
    generation: number;
    paperType: string;
    historySize: number;
  };
  snapshots: OracleSnapshot[];
};

type OracleQueryPayload = {
  step: number;
  historyPointer: number;
  queries: Array<{ point2d: number[]; polygon: number; image3d: number[] | null }>;
};

export type CanonicalFixture = {
  exampleName: string;
  fixturePath: string;
  provenance: 'local-fixtures-dir' | 'repo-bundled-example';
};

export type ParityContext = {
  exampleName: string;
  fixturePath: string;
  provenance: CanonicalFixture['provenance'];
  step: number;
  section: 'snapshot' | 'query';
  queryIndex?: number;
  queryPoint?: readonly number[];
};

function collectJavaFiles(directory: string): string[] {
  const entries = readdirSync(directory, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const entryPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      return collectJavaFiles(entryPath);
    }
    return entry.name.endsWith('.java') ? [entryPath] : [];
  });
}

function getImportOri() {
  importOriPromise ??= import(ORI_MODULE_PATH) as Promise<{
    importOri: (bytes: Uint8Array) => { document: KamiDocument };
  }>;
  return importOriPromise;
}

export function getCanonicalExamples(envValue = process.env[CANONICAL_EXAMPLES_ENV]): string[] {
  if (envValue === undefined || envValue.trim() === '') {
    return [...DEFAULT_CANONICAL_EXAMPLES];
  }

  const examples = [...new Set(envValue.split(',').map((value) => value.trim()).filter(Boolean))];
  if (examples.length === 0) {
    throw new Error(`Set ${CANONICAL_EXAMPLES_ENV} to a comma-separated list such as "boat,frog".`);
  }
  return examples;
}

export function resolveCanonicalFixture(exampleName: string): CanonicalFixture {
  const fixturesDir = process.env[CANONICAL_FIXTURES_DIR_ENV]?.trim();
  if (fixturesDir !== undefined && fixturesDir !== '') {
    const fixturePath = resolve(fixturesDir, `${exampleName}.ori`);
    if (!existsSync(fixturePath)) {
      throw new Error(
        `Missing canonical fixture "${exampleName}" in ${fixturesDir}. `
        + `Expected ${fixturePath}.`,
      );
    }
    return { exampleName, fixturePath, provenance: 'local-fixtures-dir' };
  }

  const fixturePath = join(BUNDLED_FIXTURES_DIR, `${exampleName}.ori`);
  if (!existsSync(fixturePath)) {
    throw new Error(
      `Missing canonical fixture "${exampleName}". `
      + `Set ${CANONICAL_FIXTURES_DIR_ENV}=/absolute/path/to/fixtures or provide ${fixturePath}.`,
    );
  }
  return { exampleName, fixturePath, provenance: 'repo-bundled-example' };
}

export async function loadCanonicalDocument(exampleName: string): Promise<{ fixture: CanonicalFixture; document: KamiDocument }> {
  const fixture = resolveCanonicalFixture(exampleName);
  const { importOri } = await getImportOri();
  const document = importOri(new Uint8Array(readFileSync(fixture.fixturePath))).document;
  return { fixture, document };
}

export function ensureOracleHarnessCompiled(): void {
  if (oracleCompiled) {
    return;
  }

  const javaFiles = collectJavaFiles(ORACLE_SOURCES_DIR).sort();
  if (javaFiles.length === 0) {
    throw new Error(`No Java oracle sources found under ${ORACLE_SOURCES_DIR}.`);
  }

  mkdirSync(join(ORIGAMI_ROOT, 'build'), { recursive: true });
  mkdirSync(ORACLE_BUILD_DIR, { recursive: true });
  writeFileSync(ORACLE_SOURCE_LIST, `${javaFiles.join('\n')}\n`);

  try {
    execFileSync('javac', ['-d', ORACLE_BUILD_DIR, `@${ORACLE_SOURCE_LIST}`], {
      cwd: ORIGAMI_ROOT,
      encoding: 'utf8',
      maxBuffer: ORACLE_MAX_BUFFER,
      stdio: 'pipe',
    });
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to compile the Java oracle harness with javac. ${message}`);
  }

  oracleCompiled = true;
}

function runOracle(args: string[]): string {
  ensureOracleHarnessCompiled();
  return execFileSync('java', ['-cp', `${ORACLE_BUILD_DIR}:${ORIGAMI_ROOT}`, ORACLE_MAIN_CLASS, ...args], {
    cwd: ORIGAMI_ROOT,
    encoding: 'utf8',
    maxBuffer: ORACLE_MAX_BUFFER,
    stdio: 'pipe',
  });
}

export function loadOracleSnapshots(fixture: CanonicalFixture): OracleSnapshotPayload {
  return JSON.parse(runOracle(['--input', fixture.fixturePath])) as OracleSnapshotPayload;
}

function loadOracleQueries(fixture: CanonicalFixture, step: number, points: readonly Vec2[]): OracleQueryPayload {
  const args = ['--input', fixture.fixturePath, '--step', String(step)];
  for (const point of points) {
    args.push('--query2d', String(point[0]), String(point[1]));
  }
  return JSON.parse(runOracle(args)) as OracleQueryPayload;
}

function activePolygonIds(state: InternalEngineState): PolygonId[] {
  return state.polygons
    .map((polygon, index) => ({ polygon, index }))
    .filter(({ polygon }) => polygon.length > 2)
    .map(({ index }) => index);
}

function centroidOfPolygon(state: InternalEngineState, polygonIndex: PolygonId): Vec2 {
  const points = getPolygonPoints2d(state, state.polygons[polygonIndex]!);
  const [x, y] = points.reduce<[number, number]>(
    (sum, point) => [sum[0] + point[0] / points.length, sum[1] + point[1] / points.length],
    [0, 0],
  );
  return [x, y];
}

function getSampleQueryCandidates(state: InternalEngineState): Array<{ polygonIndex: PolygonId; point: Vec2 }> {
  return activePolygonIds(state)
    .slice(0, QUERY_CANDIDATE_LIMIT)
    .map((polygonIndex) => ({ polygonIndex, point: centroidOfPolygon(state, polygonIndex) }));
}

function isDebugMode(): boolean {
  const value = process.env[PARITY_DEBUG_ENV];
  return value === '1' || value === 'true';
}

function findCyclicShift(actual: readonly number[], expected: readonly number[]): number | null {
  if (actual.length !== expected.length || actual.length === 0) {
    return null;
  }

  for (let shift = 0; shift < actual.length; shift += 1) {
    let matches = true;
    for (let index = 0; index < actual.length; index += 1) {
      if (actual[(index + shift) % actual.length] !== expected[index]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return shift;
    }
  }
  return null;
}

export function formatParityFailure(
  context: ParityContext,
  path: string,
  expected: unknown,
  actual: unknown,
  detail?: string,
): string {
  const lines = [
    `Canonical parity mismatch for ${context.exampleName}.`,
    `Section: ${context.section}`,
    `Step: ${context.step}`,
    `Fixture: ${context.fixturePath}`,
    `Provenance: ${context.provenance}`,
    `Path: ${path}`,
    `Expected: ${JSON.stringify(expected)}`,
    `Actual: ${JSON.stringify(actual)}`,
  ];

  if (context.queryIndex !== undefined) {
    lines.push(`Query index: ${context.queryIndex}`);
  }
  if (context.queryPoint !== undefined) {
    lines.push(`Query point: ${JSON.stringify(context.queryPoint)}`);
  }
  if (detail !== undefined) {
    lines.push(detail);
  }
  return lines.join('\n');
}

function throwParityFailure(
  context: ParityContext,
  path: string,
  expected: unknown,
  actual: unknown,
  detail?: string,
): never {
  throw new Error(formatParityFailure(context, path, expected, actual, detail));
}

function assertIntegerArrayEqual(
  actual: readonly number[],
  expected: readonly number[],
  path: string,
  context: ParityContext,
): void {
  if (actual.length !== expected.length) {
    throwParityFailure(context, `${path}.length`, expected.length, actual.length);
  }

  for (let index = 0; index < expected.length; index += 1) {
    if (actual[index] !== expected[index]) {
      const shift = isDebugMode() ? findCyclicShift(actual, expected) : null;
      const detail = shift === null
        ? undefined
        : `Relaxed diagnostic: sequences match under cyclic shift ${shift}. Strict parity still requires exact ordering.`;
      throwParityFailure(context, `${path}[${index}]`, expected[index], actual[index], detail);
    }
  }
}

function assertPointEqual(
  actual: readonly number[],
  expected: readonly number[],
  path: string,
  context: ParityContext,
): void {
  if (actual.length !== expected.length) {
    throwParityFailure(context, `${path}.length`, expected.length, actual.length);
  }

  for (let index = 0; index < expected.length; index += 1) {
    const delta = Math.abs(actual[index]! - expected[index]!);
    if (delta > COORDINATE_TOLERANCE) {
      throwParityFailure(
        context,
        `${path}[${index}]`,
        expected[index],
        actual[index],
        `Coordinate delta ${delta} exceeds tolerance ${COORDINATE_TOLERANCE}.`,
      );
    }
  }
}

export function assertSnapshotParity(
  state: InternalEngineState,
  expected: OracleSnapshot,
  fixture: CanonicalFixture,
  step: number,
): void {
  const context: ParityContext = {
    exampleName: fixture.exampleName,
    fixturePath: fixture.fixturePath,
    provenance: fixture.provenance,
    section: 'snapshot',
    step,
  };

  if (state.historyPointer !== expected.historyPointer) {
    throwParityFailure(context, 'historyPointer', expected.historyPointer, state.historyPointer);
  }

  if (state.polygons.length !== expected.polygons.length) {
    throwParityFailure(context, 'polygons.length', expected.polygons.length, state.polygons.length);
  }
  state.polygons.forEach((polygon, polygonIndex) => {
    assertIntegerArrayEqual(polygon, expected.polygons[polygonIndex]!, `polygons[${polygonIndex}]`, context);
  });

  assertIntegerArrayEqual(state.border, expected.border, 'border', context);

  if (state.vertices2d.length !== expected.vertices2d.length) {
    throwParityFailure(context, 'vertices2d.length', expected.vertices2d.length, state.vertices2d.length);
  }
  state.vertices2d.forEach((point, pointIndex) => {
    assertPointEqual(point, expected.vertices2d[pointIndex]!, `vertices2d[${pointIndex}]`, context);
  });

  if (state.vertices3d.length !== expected.vertices3d.length) {
    throwParityFailure(context, 'vertices3d.length', expected.vertices3d.length, state.vertices3d.length);
  }
  state.vertices3d.forEach((point, pointIndex) => {
    assertPointEqual(point, expected.vertices3d[pointIndex]!, `vertices3d[${pointIndex}]`, context);
  });
}

export function assertQueryParity(
  state: InternalEngineState,
  fixture: CanonicalFixture,
  step: number,
): void {
  const candidates = getSampleQueryCandidates(state);
  if (candidates.length === 0) {
    return;
  }

  const payload = loadOracleQueries(
    fixture,
    step,
    candidates.map(({ point }) => point),
  );
  const baseContext: ParityContext = {
    exampleName: fixture.exampleName,
    fixturePath: fixture.fixturePath,
    provenance: fixture.provenance,
    section: 'query',
    step,
  };

  if (payload.step !== step) {
    throwParityFailure(baseContext, 'step', step, payload.step);
  }
  if (payload.queries.length !== candidates.length) {
    throwParityFailure(baseContext, 'queries.length', candidates.length, payload.queries.length);
  }

  const stableQueries = payload.queries
    .map((query, index) => ({ query, ...candidates[index]! }))
    .filter(({ query, polygonIndex }) => query.polygon === polygonIndex)
    .slice(0, QUERY_POINT_LIMIT);

  stableQueries.forEach(({ query, point }, index) => {
    const context: ParityContext = {
      ...baseContext,
      queryIndex: index,
      queryPoint: point,
    };
    assertPointEqual(query.point2d, point, `queries[${index}].point2d`, context);

    const polygon = findPolygonContaining(state, point) ?? -1;
    if (polygon !== query.polygon) {
      throwParityFailure(context, `queries[${index}].polygon`, query.polygon, polygon);
    }

    const image = find3dImageOf(state, point);
    if (query.image3d === null) {
      if (image !== null) {
        throwParityFailure(context, `queries[${index}].image3d`, null, image);
      }
      return;
    }

    if (image === null) {
      throwParityFailure(context, `queries[${index}].image3d`, query.image3d, null);
    }
    assertPointEqual(image, query.image3d, `queries[${index}].image3d`, context);
  });
}

export async function runCanonicalParity(exampleName: string): Promise<CanonicalFixture> {
  const { fixture, document } = await loadCanonicalDocument(exampleName);
  const oracle = loadOracleSnapshots(fixture);

  if (oracle.source.historySize !== document.commands.length) {
    throw new Error(
      `Canonical fixture ${exampleName} produced ${oracle.source.historySize} Java steps but ${document.commands.length} TS commands.`,
    );
  }
  if (oracle.snapshots.length !== document.commands.length + 1) {
    throw new Error(
      `Canonical fixture ${exampleName} produced ${oracle.snapshots.length} snapshots; expected ${document.commands.length + 1}.`,
    );
  }

  const state = createEngineState(document.paper);
  assertSnapshotParity(state, oracle.snapshots[0]!, fixture, 0);
  assertQueryParity(state, fixture, 0);

  document.commands.forEach((command, commandIndex) => {
    applyCommand(state, command);
    const step = commandIndex + 1;
    assertSnapshotParity(state, oracle.snapshots[step]!, fixture, step);
    assertQueryParity(state, fixture, step);
  });

  return fixture;
}