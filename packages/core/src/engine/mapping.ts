import { pointInPolygon, pointSegmentDistance } from '../geometry/polygon';
import {
  normalizeToUnitLength,
  scalarMultiply,
  scalarProduct,
  sumVectors,
  vectorDifference,
  vectorLength,
  vectorProduct,
} from '../geometry/vec';
import { getPolygonPoints2d } from '../model/state';
import type { InternalEngineState, Polygon, PolygonId, Vec2, Vec3 } from '../types';

function isStrictlyNonDegenerate(state: InternalEngineState, polygonIndex: PolygonId): boolean {
  const polygon = state.polygons[polygonIndex];
  if (polygon === undefined || polygon.length <= 2) {
    return false;
  }

  const origin = state.vertices3d[polygon[0]!];
  for (const point1Index of polygon) {
    for (const point2Index of polygon) {
      if (
        vectorLength(
          vectorProduct(
            vectorDifference(state.vertices3d[point1Index]!, origin),
            vectorDifference(state.vertices3d[point2Index]!, origin),
          ),
        ) > 0
      ) {
        return true;
      }
    }
  }

  return false;
}

function polygonHasEdge(polygon: Polygon, startVertex: number, endVertex: number): boolean {
  for (let index = 0; index < polygon.length - 1; index += 1) {
    if (
      (polygon[index] === startVertex && polygon[index + 1] === endVertex)
      || (polygon[index] === endVertex && polygon[index + 1] === startVertex)
    ) {
      return true;
    }
  }

  const lastVertex = polygon[polygon.length - 1];
  const firstVertex = polygon[0];
  return (lastVertex === startVertex && firstVertex === endVertex)
    || (lastVertex === endVertex && firstVertex === startVertex);
}

export function findPolygonContaining(state: InternalEngineState, point2d: Vec2): PolygonId | null {
  let closestSegment: [number, number] = [-1, -1];
  let minDistance = -1;

  for (let polygonIndex = 0; polygonIndex < state.polygons.length; polygonIndex += 1) {
    if (!isStrictlyNonDegenerate(state, polygonIndex)) {
      continue;
    }

    const polygon = state.polygons[polygonIndex]!;
    for (let index = 0; index < polygon.length; index += 1) {
      const startVertex = polygon[index]!;
      const endVertex = polygon[(index + 1) % polygon.length]!;
      const distance = pointSegmentDistance(point2d, state.vertices2d[startVertex]!, state.vertices2d[endVertex]!);

      if (distance < minDistance || minDistance === -1) {
        closestSegment = [startVertex, endVertex];
        minDistance = distance;
      }
    }
  }

  let closestPolygon1: PolygonId | null = null;
  let closestPolygon2: PolygonId | null = null;
  for (let polygonIndex = 0; polygonIndex < state.polygons.length; polygonIndex += 1) {
    if (!isStrictlyNonDegenerate(state, polygonIndex)) {
      continue;
    }

    if (polygonHasEdge(state.polygons[polygonIndex]!, closestSegment[0], closestSegment[1])) {
      if (closestPolygon1 === null) {
        closestPolygon1 = polygonIndex;
      } else {
        closestPolygon2 = polygonIndex;
      }
    }
  }

  if (closestPolygon1 === null) {
    return null;
  }

  if (closestPolygon2 === null) {
    return closestPolygon1;
  }

  return pointInPolygon(point2d, getPolygonPoints2d(state, state.polygons[closestPolygon1]!))
    ? closestPolygon1
    : closestPolygon2;
}

export function find3dImageOf(state: InternalEngineState, point2d: Vec2): Vec3 | null {
  const polygonIndex = findPolygonContaining(state, point2d);
  if (polygonIndex === null) {
    return null;
  }

  const imagePolygon = state.polygons[polygonIndex]!;
  const origin = state.vertices3d[imagePolygon[0]!]!;
  const origin2d = state.vertices2d[imagePolygon[0]!]!;

  for (const point1Index of imagePolygon) {
    for (const point2Index of imagePolygon) {
      let base1 = vectorDifference(state.vertices3d[point1Index]!, origin);
      let base2 = vectorDifference(state.vertices3d[point2Index]!, origin);

      if (vectorLength(vectorProduct(base1, base2)) <= 0) {
        continue;
      }

      base1 = normalizeToUnitLength(base1);
      base2 = normalizeToUnitLength(base2);

      let base1_2d = normalizeToUnitLength(vectorDifference(state.vertices2d[point1Index]!, origin2d));
      let base2_2d = normalizeToUnitLength(vectorDifference(state.vertices2d[point2Index]!, origin2d));

      const determinant = base1_2d[0] * base2_2d[1] - base1_2d[1] * base2_2d[0];
      const relativePoint = vectorDifference(point2d, origin2d);
      const coord1 = scalarProduct(relativePoint, [base2_2d[1], -base2_2d[0], 0]) / determinant;
      const coord2 = scalarProduct(relativePoint, [-base1_2d[1], base1_2d[0], 0]) / determinant;

      return sumVectors(origin, sumVectors(scalarMultiply(base1, coord1), scalarMultiply(base2, coord2)));
    }
  }

  return null;
}