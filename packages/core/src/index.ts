import { createEngineState } from './model/state';
import type { InternalEngineState, PaperType } from './types';

export type {
  Axis,
  CreaseCommand,
  CutPolygonNode,
  CutPolygonPair,
  CutCommand,
  EngineState,
  InternalEngineState,
  KamiCommand,
  KamiDocument,
  FoldBase,
  PaperSpec,
  PaperType,
  Plane,
  Polygon,
  PolygonId,
  ReflectionCommand,
  RotationCommand,
  Vec2,
  Vec3,
  VecLike,
  VertexId,
} from './types';
export type { ToleranceProfile } from './tolerances';
export {
  defaultToleranceProfile,
  javaParityTolerance,
  strictTolerance,
} from './tolerances';
export {
  NULL_VECTOR,
  angle,
  midpoint,
  normalizeToLength,
  normalizeToLength100,
  normalizeToUnitLength,
  scalarMultiply,
  scalarProduct,
  sumVectors,
  vectorDifference,
  vectorLength,
  vectorProduct,
} from './geometry/vec';
export {
  linePlaneIntersection,
  planeBetweenPoints,
  pointOnPlane,
  signedDistanceToPlane,
} from './geometry/plane';
export {
  reflectPointAcrossPlane,
  rotatePointAroundAxis,
  rotatePointAroundAxisWithTrig,
} from './geometry/transforms';
export {
  ccwWindingOrder,
  isConvexPolygon,
  isCounterClockwiseWinding,
  pointInPolygon,
  pointSegmentDistance,
} from './geometry/polygon';
export { cloneEngineState, cloneKamiDocument } from './model/clone';
export { find3dImageOf, findPolygonContaining } from './engine/mapping';
export { polygonSelect } from './engine/selection';
export { getPaperPresetDefinition, normalizeCustomCorners, resolvePaperDefinition } from './model/paper';
export {
  createBorderFromPolygon,
  createEngineState,
  createFlatVertices3d,
  createVertices2dFromCorners,
  getPolygonPoints2d,
  resetEngineState,
} from './model/state';
export {
  appendCommandToDocument,
  createCreaseCommand,
  createCutCommand,
  createDocumentFromEngineState,
  createKamiDocument,
  createReflectionCommand,
  createRotationCommand,
} from './history/commands';
export type { CommandExecutor } from './history/replay';
export {
  applyCommand,
  createEngineStateFromDocument,
  crease,
  cut,
  defaultCommandExecutor,
  executeAll,
  executeRange,
  redo,
  redoAll,
  reflect,
  resetAndReplay,
  rotate,
  setHistoryPointer,
  undo,
} from './history/replay';
export type { EngineStateValidationResult } from './debug/validateState';
export { assertValidEngineState, validateEngineState } from './debug/validateState';

export type PlaceholderPaperType = PaperType;
export type PlaceholderEngineState = InternalEngineState;

export function createPlaceholderEngineState(
  paperType: PlaceholderPaperType = 'square',
): PlaceholderEngineState {
  return createEngineState(paperType);
}