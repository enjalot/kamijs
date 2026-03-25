import type { InternalEngineState, KamiCommand, PaperSpec, PaperType, Vec2, Vec3, VertexId } from '../types';
import { cloneCommandList, cloneHistoryStream, cloneVec2List } from './clone';
import { resolvePaperDefinition } from './paper';

export function createVertices2dFromCorners(corners: readonly Vec2[]): Vec2[] {
  return cloneVec2List(corners);
}

export function createFlatVertices3d(corners: readonly Vec2[]): Vec3[] {
  return corners.map((corner) => [corner[0], corner[1], 0]);
}

export function createBorderFromPolygon(polygon: readonly VertexId[]): VertexId[] {
  return [...polygon];
}

function initializeState(
  paperType: PaperType,
  corners: readonly Vec2[],
  polygon: readonly VertexId[],
  history: readonly KamiCommand[],
  historyStream: readonly number[][],
  historyPointer: number,
): InternalEngineState {
  const vertices2d = createVertices2dFromCorners(corners);
  const vertices3d = createFlatVertices3d(corners);
  const initialPolygon = [...polygon];

  return {
    paperType,
    corners: cloneVec2List(corners),
    vertices2d,
    vertices3d,
    polygons: [initialPolygon],
    border: createBorderFromPolygon(initialPolygon),
    history: cloneCommandList(history),
    historyStream: cloneHistoryStream(historyStream),
    historyPointer,
    cutPolygonNodes: [],
    cutPolygonPairs: [],
    lastCutPolygons: [],
  };
}

export function createEngineState(paper: PaperSpec | PaperType = 'square'): InternalEngineState {
  const { paperType, corners, polygon } = resolvePaperDefinition(paper);

  return initializeState(paperType, corners, polygon, [], [], 0);
}

export function resetEngineState(state: InternalEngineState): InternalEngineState {
  const { paperType, corners, polygon } = resolvePaperDefinition({
    type: state.paperType,
    corners: state.corners,
  });

  return initializeState(paperType, corners, polygon, state.history, state.historyStream, state.historyPointer);
}

export function getPolygonPoints2d(state: Pick<InternalEngineState, 'vertices2d'>, polygon: readonly VertexId[]): Vec2[] {
  return polygon.map((vertexId) => state.vertices2d[vertexId]);
}