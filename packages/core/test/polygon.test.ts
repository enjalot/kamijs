import { describe, expect, it } from 'vitest';

import {
  ccwWindingOrder,
  isConvexPolygon,
  isCounterClockwiseWinding,
  javaParityTolerance,
  pointInPolygon,
  pointSegmentDistance,
} from '../src/index';

describe('polygon helpers', () => {
  it('orders planar points counter-clockwise', () => {
    const ordered = ccwWindingOrder([
      [0, 2],
      [2, 0],
      [0, 0],
      [2, 2],
    ]);

    expect(ordered).toEqual([
      [2, 2],
      [0, 2],
      [0, 0],
      [2, 0],
    ]);
    expect(isCounterClockwiseWinding(ordered)).toBe(true);
  });

  it('distinguishes convex polygons from concave ones', () => {
    expect(isConvexPolygon([
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ])).toBe(true);

    expect(isConvexPolygon([
      [0, 0],
      [2, 0],
      [1, 1],
      [2, 2],
      [0, 2],
    ])).toBe(false);
  });

  it('computes point-segment distance for projected and degenerate cases', () => {
    expect(pointSegmentDistance([2, 3], [0, 0], [4, 0])).toBe(3);
    expect(pointSegmentDistance([3, 4], [1, 1], [1, 1], javaParityTolerance)).toBeCloseTo(Math.sqrt(13), 10);
  });

  it('treats border points as inside the polygon', () => {
    const square = [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ] as const;

    expect(pointInPolygon([2, 2], square)).toBe(true);
    expect(pointInPolygon([4, 2], square, javaParityTolerance)).toBe(true);
    expect(pointInPolygon([5, 2], square)).toBe(false);
  });
});