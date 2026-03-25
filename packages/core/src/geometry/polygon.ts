import type { Vec2 } from '../types';
import type { ToleranceProfile } from '../tolerances';
import { defaultToleranceProfile } from '../tolerances';
import {
  angle,
  normalizeToUnitLength,
  scalarMultiply,
  scalarProduct,
  sumVectors,
  vectorDifference,
  vectorLength,
  vectorProduct,
} from './vec';

const X_AXIS: readonly [number, number, number] = [1, 0, 0];

export function ccwWindingOrder(polygon: readonly Vec2[]): Vec2[] {
  if (polygon.length === 0) {
    return [];
  }

  let center: Vec2 = [0, 0];
  for (const vertex of polygon) {
    center = [center[0] + vertex[0] / polygon.length, center[1] + vertex[1] / polygon.length];
  }

  const angles = polygon.map((vertex) => angle(vectorDifference(vertex, center), X_AXIS));

  return polygon
    .map((vertex, index) => ({ vertex: [vertex[0], vertex[1]] as Vec2, angle: angles[index] }))
    .sort((left, right) => left.angle - right.angle)
    .map(({ vertex }) => vertex);
}

export function isCounterClockwiseWinding(
  polygon: readonly Vec2[],
  tolerance: ToleranceProfile = defaultToleranceProfile,
): boolean {
  let signedArea = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const current = polygon[i];
    const next = polygon[(i + 1) % polygon.length];
    signedArea += current[0] * next[1] - next[0] * current[1];
  }

  return signedArea > tolerance.coordinateDiff;
}

export function isConvexPolygon(polygon: readonly Vec2[]): boolean {
  if (polygon.length > 3) {
    if (angle(vectorDifference(polygon[polygon.length - 1], polygon[0]), vectorDifference(polygon[1], polygon[0])) > Math.PI) {
      return false;
    }

    for (let index = 1; index < polygon.length - 1; index += 1) {
      if (angle(vectorDifference(polygon[index - 1], polygon[index]), vectorDifference(polygon[index + 1], polygon[index])) > Math.PI) {
        return false;
      }
    }

    if (angle(vectorDifference(polygon[polygon.length - 2], polygon[polygon.length - 1]), vectorDifference(polygon[0], polygon[polygon.length - 1])) > Math.PI) {
      return false;
    }
  }

  return true;
}

export function pointSegmentDistance(
  point: Vec2,
  segmentStart: Vec2,
  segmentEnd: Vec2,
  tolerance: ToleranceProfile = defaultToleranceProfile,
): number {
  let segmentDirection = vectorDifference(segmentEnd, segmentStart);
  if (vectorLength(segmentDirection) < tolerance.pointSegmentDegenerate) {
    return vectorLength(vectorDifference(segmentStart, point));
  }

  segmentDirection = normalizeToUnitLength(segmentDirection);

  const projection = sumVectors(
    segmentStart,
    scalarMultiply(segmentDirection, scalarProduct(segmentDirection, vectorDifference(point, segmentStart))),
  );

  if (scalarProduct(vectorDifference(segmentStart, projection), vectorDifference(segmentEnd, projection)) < 0) {
    return vectorLength(vectorDifference(projection, point));
  }

  const distanceToStart = vectorLength(vectorDifference(point, segmentStart));
  const distanceToEnd = vectorLength(vectorDifference(point, segmentEnd));

  return distanceToStart < distanceToEnd ? distanceToStart : distanceToEnd;
}

export function pointInPolygon(
  point: Vec2,
  polygon: readonly Vec2[],
  tolerance: ToleranceProfile = defaultToleranceProfile,
): boolean {
  if (polygon.length <= 2) {
    return false;
  }

  let sign = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index];
    const next = polygon[(index + 1) % polygon.length];
    const crossZ = vectorProduct(vectorDifference(next, current), vectorDifference(point, current))[2];

    if (crossZ > tolerance.polygonContainment) {
      if (sign >= 0) {
        sign = 1;
      } else {
        return false;
      }
    }

    if (crossZ < -tolerance.polygonContainment) {
      if (sign <= 0) {
        sign = -1;
      } else {
        return false;
      }
    }
  }

  return true;
}