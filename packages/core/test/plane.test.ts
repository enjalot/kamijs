import { describe, expect, it } from 'vitest';

import {
  javaParityTolerance,
  linePlaneIntersection,
  planeBetweenPoints,
  pointOnPlane,
  reflectPointAcrossPlane,
  rotatePointAroundAxis,
  rotatePointAroundAxisWithTrig,
  signedDistanceToPlane,
  strictTolerance,
  type Plane,
} from '../src/index';

describe('plane and transform primitives', () => {
  const horizontalPlane: Plane = {
    point: [0, 0, 0],
    normal: [0, 0, 1],
  };

  it('computes signed distance and line-plane intersection', () => {
    expect(signedDistanceToPlane(horizontalPlane, [0, 0, 5])).toBe(5);
    expect(linePlaneIntersection([1, 2, 3], [0, 0, -2], horizontalPlane)).toEqual([1, 2, 0]);
  });

  it('uses centralized tolerance profiles for point-on-plane checks', () => {
    const almostOnPlane: readonly [number, number, number] = [0, 0, javaParityTolerance.pointOnPlane - 0.001];

    expect(pointOnPlane(horizontalPlane, almostOnPlane)).toBe(true);
    expect(pointOnPlane(horizontalPlane, almostOnPlane, strictTolerance)).toBe(false);
  });

  it('detects when a plane lies between two points', () => {
    expect(planeBetweenPoints(horizontalPlane, [0, 0, 1], [0, 0, -1])).toBe(true);
    expect(planeBetweenPoints(horizontalPlane, [0, 0, 1], [0, 0, 0.5])).toBe(false);
  });

  it('reflects a point across a plane', () => {
    expect(reflectPointAcrossPlane([3, -2, 5], horizontalPlane)).toEqual([3, -2, -5]);
  });

  it('rotates around an axis using radians or precomputed trig', () => {
    expect(rotatePointAroundAxis([1, 0, 0], [0, 0, 0], [0, 0, 1], Math.PI / 2)[0]).toBeCloseTo(0, 10);
    expect(rotatePointAroundAxis([1, 0, 0], [0, 0, 0], [0, 0, 1], Math.PI / 2)[1]).toBeCloseTo(1, 10);

    const rotated = rotatePointAroundAxisWithTrig([0, 1, 0], [0, 0, 0], [1, 0, 0], 1, 0);
    expect(rotated[0]).toBeCloseTo(0, 10);
    expect(rotated[1]).toBeCloseTo(0, 10);
    expect(rotated[2]).toBeCloseTo(1, 10);
  });
});