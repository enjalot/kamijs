import { describe, expect, it } from 'vitest';

import {
  angle,
  midpoint,
  normalizeToLength100,
  normalizeToUnitLength,
  scalarMultiply,
  scalarProduct,
  sumVectors,
  vectorDifference,
  vectorProduct,
} from '../src/index';

describe('vector primitives', () => {
  it('matches Java-style scalar, cross, sum, and difference helpers', () => {
    expect(scalarProduct([1, 2, 3], [4, -5, 6])).toBe(12);
    expect(vectorProduct([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(vectorDifference([5, 7, 9], [1, 2, 3])).toEqual([4, 5, 6]);
    expect(sumVectors([5, 7, 9], [1, 2, 3])).toEqual([6, 9, 12]);
    expect(scalarMultiply([1, -2, 3], 4)).toEqual([4, -8, 12]);
    expect(midpoint([0, 0, 0], [4, 8, 12])).toEqual([2, 4, 6]);
  });

  it('normalizes vectors to unit length and length 100', () => {
    expect(normalizeToUnitLength([3, 4, 0])).toEqual([0.6, 0.8, 0]);
    expect(normalizeToLength100([3, 4, 0])).toEqual([60, 80, 0]);
  });

  it('computes planar angles like Geometry.angle', () => {
    expect(angle([0, 1], [1, 0])).toBeCloseTo(Math.PI / 2, 10);
    expect(angle([1, 0], [0, 1])).toBeCloseTo(3 * Math.PI / 2, 10);
  });
});