import { isConvexPolygon, isCounterClockwiseWinding } from '../geometry/polygon';
import type { InternalEngineState, Polygon, VertexId } from '../types';
import { getPolygonPoints2d } from '../model/state';

export interface EngineStateValidationResult {
  valid: boolean;
  errors: string[];
}

function isVertexIdInBounds(vertexId: VertexId, vertexCount: number): boolean {
  return Number.isInteger(vertexId) && vertexId >= 0 && vertexId < vertexCount;
}

function hasImmediateDuplicateVertices(polygon: readonly VertexId[]): boolean {
  return polygon.some((vertexId, index) => vertexId === polygon[(index + 1) % polygon.length]);
}

function polygonHasDirectedEdge(polygon: readonly VertexId[], start: VertexId, end: VertexId): boolean {
  return polygon.some((vertexId, index) => vertexId === start && polygon[(index + 1) % polygon.length] === end);
}

function allIndicesInBounds(indices: readonly VertexId[], vertexCount: number): boolean {
  return indices.every((vertexId) => isVertexIdInBounds(vertexId, vertexCount));
}

export function validateEngineState(state: InternalEngineState): EngineStateValidationResult {
  const errors: string[] = [];
  const vertexCount2d = state.vertices2d.length;
  const vertexCount3d = state.vertices3d.length;

  if (vertexCount2d !== vertexCount3d) {
    errors.push(`vertices2d.length (${vertexCount2d}) must equal vertices3d.length (${vertexCount3d})`);
  }

  if (state.historyPointer < 0 || state.historyPointer > state.history.length) {
    errors.push(`historyPointer (${state.historyPointer}) must be between 0 and history.length (${state.history.length})`);
  }

  const vertexCount = Math.min(vertexCount2d, vertexCount3d);
  state.polygons.forEach((polygon, polygonIndex) => {
    if (!allIndicesInBounds(polygon, vertexCount)) {
      errors.push(`polygon ${polygonIndex} contains an out-of-bounds vertex index`);
      return;
    }

    if (polygon.length === 0) {
      return;
    }

    if (polygon.length < 3) {
      errors.push(`polygon ${polygonIndex} must be empty or contain at least 3 vertices`);
      return;
    }

    if (hasImmediateDuplicateVertices(polygon)) {
      errors.push(`polygon ${polygonIndex} contains immediate duplicate vertices`);
    }

    const polygonPoints = getPolygonPoints2d(state, polygon);
    if (!isCounterClockwiseWinding(polygonPoints)) {
      errors.push(`polygon ${polygonIndex} must be counter-clockwise in paper space`);
    }
    if (!isConvexPolygon(polygonPoints)) {
      errors.push(`polygon ${polygonIndex} must be convex in paper space`);
    }
  });

  if (!allIndicesInBounds(state.border, vertexCount)) {
    errors.push('border contains an out-of-bounds vertex index');
  }

  if (state.border.length > 0) {
    if (state.border.length < 3) {
      errors.push('border must be empty or contain at least 3 vertices');
    }

    if (hasImmediateDuplicateVertices(state.border)) {
      errors.push('border contains immediate duplicate vertices');
    }

    if (allIndicesInBounds(state.border, vertexCount)) {
      state.border.forEach((vertexId, index) => {
        const nextVertexId = state.border[(index + 1) % state.border.length];
        const matchingPolygon = state.polygons.find((polygon: Polygon) => polygonHasDirectedEdge(polygon, vertexId, nextVertexId));

        if (matchingPolygon === undefined) {
          errors.push(`border edge ${vertexId}->${nextVertexId} does not exist in any polygon`);
        }
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function assertValidEngineState(
  state: InternalEngineState,
  label = 'Invalid engine state',
): InternalEngineState {
  const result = validateEngineState(state);

  if (!result.valid) {
    throw new Error(`${label}: ${result.errors.join('; ')}`);
  }

  return state;
}