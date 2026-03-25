import {
  createCreaseCommand,
  createEngineStateFromDocument,
  createKamiDocument,
  createReflectionCommand,
  createRotationCommand,
  find3dImageOf,
  findPolygonContaining,
  type InternalEngineState,
  type KamiCommand,
  type KamiDocument,
  type Vec2,
  type Vec3,
} from '@kamijs/core';
import { importOri, parseKamiJson } from '@kamijs/ori';

export type RenderableState = Pick<
  InternalEngineState,
  'vertices2d' | 'vertices3d' | 'polygons' | 'border' | 'historyPointer'
>;

export interface DemoDocumentSource {
  label: string;
  kind: 'sample' | 'ori' | 'kami-json';
  document: KamiDocument;
  notes: string[];
}

export interface OracleSource {
  kind: string;
  value: string;
  generation: number;
  paperType: string;
  historySize?: number;
}

export interface OracleSnapshot {
  step: number;
  vertices2d: number[][];
  vertices3d: number[][];
  polygons: number[][];
  border: number[];
  historyPointer: number;
  counts?: {
    vertices: number;
    polygons: number;
  };
}

export interface OracleSnapshotPayload {
  source: OracleSource;
  snapshots: OracleSnapshot[];
}

export interface OracleQuery {
  point2d: number[];
  polygon: number;
  image3d: number[] | null;
}

export interface OracleQueryPayload {
  source?: OracleSource;
  step: number;
  historyPointer: number;
  queries: OracleQuery[];
}

export type OracleArtifact =
  | { kind: 'snapshots'; payload: OracleSnapshotPayload }
  | { kind: 'queries'; payload: OracleQueryPayload };

export interface PointInspection {
  point2d: Vec2;
  polygonId: number | null;
  image3d: Vec3 | null;
}

export interface OracleDiffSummary {
  historyPointerMatch: boolean;
  borderMatch: boolean;
  polygonMismatchCount: number;
  vertex2dMismatchCount: number;
  vertex3dMismatchCount: number;
  maxVertex2dDelta: number;
  maxVertex3dDelta: number;
}

export interface OracleQueryComparison {
  point2d: Vec2;
  oraclePolygon: number;
  actualPolygon: number | null;
  polygonMatch: boolean;
  oracleImage3d: Vec3 | null;
  actualImage3d: Vec3 | null;
  imageMatch: boolean;
  imageDelta: number | null;
}

const ORACLE_DIFF_TOLERANCE = 1e-6;
const SAMPLE_VERTICAL_PLANE = { point: [200, 0, 0] as const, normal: [1, 0, 0] as const };
const SAMPLE_DIAGONAL_PLANE = { point: [200, 200, 0] as const, normal: [1, -1, 0] as const };

export const BUNDLED_BOAT_FIXTURE_URL = new URL('../../../origamieditor3d/res/models/examples/boat.ori', import.meta.url).href;
export const BUNDLED_BOAT_ORACLE_URL = new URL('../../../origamieditor3d/build/boat.json', import.meta.url).href;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function formatFloat(value: number): string {
  return Number.isFinite(value)
    ? value.toFixed(Math.abs(value) >= 100 ? 1 : 3).replace(/\.?0+$/, '')
    : 'NaN';
}

function toVec2(point: readonly number[]): Vec2 {
  return [point[0] ?? 0, point[1] ?? 0];
}

function toVec3(point: readonly number[] | null | undefined): Vec3 | null {
  if (point === null || point === undefined) {
    return null;
  }
  return [point[0] ?? 0, point[1] ?? 0, point[2] ?? 0];
}

function pointDelta(actual: readonly number[] | null, expected: readonly number[] | null): number | null {
  if (actual === null || expected === null) {
    return actual === expected ? 0 : null;
  }

  const length = Math.max(actual.length, expected.length);
  let maxDelta = 0;
  for (let index = 0; index < length; index += 1) {
    maxDelta = Math.max(maxDelta, Math.abs((actual[index] ?? 0) - (expected[index] ?? 0)));
  }
  return maxDelta;
}

function summarizePointListDiff(actual: readonly (readonly number[])[], expected: readonly (readonly number[])[]) {
  const length = Math.max(actual.length, expected.length);
  let mismatchCount = 0;
  let maxDelta = 0;

  for (let index = 0; index < length; index += 1) {
    const delta = pointDelta(actual[index] ?? null, expected[index] ?? null);
    if (delta === null || delta > ORACLE_DIFF_TOLERANCE) {
      mismatchCount += 1;
    }
    if (delta !== null) {
      maxDelta = Math.max(maxDelta, delta);
    }
  }

  return { mismatchCount, maxDelta };
}

export function clampStep(step: number, commandCount: number): number {
  if (!Number.isFinite(step)) {
    return commandCount;
  }
  return Math.max(0, Math.min(Math.trunc(step), commandCount));
}

export function createSampleDocument(): DemoDocumentSource {
  return {
    label: 'Built-in sample replay',
    kind: 'sample',
    document: createKamiDocument('square', [
      createCreaseCommand(SAMPLE_VERTICAL_PLANE),
      createRotationCommand(SAMPLE_VERTICAL_PLANE, 135),
      createReflectionCommand(SAMPLE_DIAGONAL_PLANE),
    ]),
    notes: [
      'Three-step square replay bundled in the demo for smoke checks.',
      'Use the file picker for local ORI fixtures or Kami JSON documents.',
    ],
  };
}

export function buildStateForStep(document: KamiDocument, step: number): InternalEngineState {
  return createEngineStateFromDocument(document, clampStep(step, document.commands.length));
}

export function inspectPoint(state: InternalEngineState, point2d: Vec2): PointInspection {
  return {
    point2d,
    polygonId: findPolygonContaining(state, point2d),
    image3d: find3dImageOf(state, point2d),
  };
}

export function describeCommand(command: KamiCommand | undefined, step: number): string {
  if (command === undefined) {
    return 'Step 0 — initial paper state';
  }

  const target = command.targetPolygonId === undefined ? 'global' : `polygon ${command.targetPolygonId}`;
  const plane = `plane p=${formatPoint(command.plane.point)} n=${formatPoint(command.plane.normal)}`;
  switch (command.kind) {
    case 'rotate':
      return `Step ${step} — rotate ${target} by ${formatFloat(command.angleDeg)}° (${plane})`;
    case 'reflect':
      return `Step ${step} — reflect ${target} (${plane})`;
    case 'crease':
      return `Step ${step} — crease ${target} (${plane})`;
    case 'cut':
      return `Step ${step} — cut ${target} (${plane})`;
  }
}

export function formatPoint(point: readonly number[] | null | undefined): string {
  if (point === null || point === undefined) {
    return '—';
  }
  return `[${point.map((value) => formatFloat(value)).join(', ')}]`;
}

export async function loadDocumentFromFile(file: File): Promise<DemoDocumentSource> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.ori')) {
    const result = importOri(new Uint8Array(await file.arrayBuffer()));
    return {
      label: file.name,
      kind: 'ori',
      document: result.document,
      notes: [
        `Imported ORI v${result.metadata.version}.`,
        `Paper: ${result.document.paper.type}. Commands: ${result.document.commands.length}.`,
      ],
    };
  }

  const text = await file.text();
  const parsed = JSON.parse(text) as unknown;
  if (isRecord(parsed) && (Array.isArray(parsed.snapshots) || Array.isArray(parsed.queries))) {
    throw new Error('This JSON looks like an OracleHarness artifact. Load it with the oracle diff picker instead.');
  }

  const document = parseKamiJson(text);
  return {
    label: file.name,
    kind: 'kami-json',
    document,
    notes: [`Parsed Kami JSON. Paper: ${document.paper.type}. Commands: ${document.commands.length}.`],
  };
}

export async function loadBundledOri(url: string, label: string): Promise<DemoDocumentSource> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch bundled ORI fixture from ${url}.`);
  }
  const result = importOri(new Uint8Array(await response.arrayBuffer()));
  return {
    label,
    kind: 'ori',
    document: result.document,
    notes: [
      `Bundled ORI fixture loaded (v${result.metadata.version}).`,
      `Paper: ${result.document.paper.type}. Commands: ${result.document.commands.length}.`,
    ],
  };
}

export function parseOracleArtifactText(text: string): OracleArtifact {
  const parsed = JSON.parse(text) as unknown;
  if (!isRecord(parsed)) {
    throw new Error('Oracle artifact must decode to a JSON object.');
  }

  if (Array.isArray(parsed.snapshots)) {
    return { kind: 'snapshots', payload: parsed as unknown as OracleSnapshotPayload };
  }
  if (Array.isArray(parsed.queries)) {
    return { kind: 'queries', payload: parsed as unknown as OracleQueryPayload };
  }

  throw new Error('Unsupported oracle JSON. Expected a snapshots payload or a queries payload from OracleHarness.');
}

export async function loadOracleArtifactFromFile(file: File): Promise<OracleArtifact> {
  return parseOracleArtifactText(await file.text());
}

export async function loadOracleArtifactFromUrl(url: string): Promise<OracleArtifact> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch oracle artifact from ${url}.`);
  }
  return parseOracleArtifactText(await response.text());
}

export function getSnapshotForStep(payload: OracleSnapshotPayload | undefined, step: number): OracleSnapshot | undefined {
  if (payload === undefined) {
    return undefined;
  }

  return payload.snapshots.find((snapshot) => snapshot.step === step) ?? payload.snapshots[step];
}

export function summarizeOracleDiff(
  state: RenderableState,
  snapshot: OracleSnapshot | undefined,
): OracleDiffSummary | null {
  if (snapshot === undefined) {
    return null;
  }

  const vertex2d = summarizePointListDiff(state.vertices2d, snapshot.vertices2d);
  const vertex3d = summarizePointListDiff(state.vertices3d, snapshot.vertices3d);
  const polygonLength = Math.max(state.polygons.length, snapshot.polygons.length);
  let polygonMismatchCount = 0;
  for (let index = 0; index < polygonLength; index += 1) {
    const actual = state.polygons[index] ?? [];
    const expected = snapshot.polygons[index] ?? [];
    if (actual.length !== expected.length || actual.some((value, valueIndex) => value !== expected[valueIndex])) {
      polygonMismatchCount += 1;
    }
  }

  const borderMatch = state.border.length === snapshot.border.length
    && state.border.every((value, index) => value === snapshot.border[index]);

  return {
    historyPointerMatch: state.historyPointer === snapshot.historyPointer,
    borderMatch,
    polygonMismatchCount,
    vertex2dMismatchCount: vertex2d.mismatchCount,
    vertex3dMismatchCount: vertex3d.mismatchCount,
    maxVertex2dDelta: vertex2d.maxDelta,
    maxVertex3dDelta: vertex3d.maxDelta,
  };
}

export function compareOracleQueries(
  state: InternalEngineState,
  payload: OracleQueryPayload | undefined,
): OracleQueryComparison[] {
  if (payload === undefined) {
    return [];
  }

  return payload.queries.map((query) => {
    const point2d = toVec2(query.point2d);
    const actualPolygon = findPolygonContaining(state, point2d);
    const actualImage3d = find3dImageOf(state, point2d);
    const oracleImage3d = toVec3(query.image3d);
    const imageDelta = pointDelta(actualImage3d, oracleImage3d);
    return {
      point2d,
      oraclePolygon: query.polygon,
      actualPolygon,
      polygonMatch: actualPolygon === query.polygon,
      oracleImage3d,
      actualImage3d,
      imageMatch: imageDelta !== null && imageDelta <= ORACLE_DIFF_TOLERANCE,
      imageDelta,
    };
  });
}

export function project3d(point: readonly number[]): Vec2 {
  const [x = 0, y = 0, z = 0] = point;
  return [x - (y * 0.4), z - (y * 0.25)];
}