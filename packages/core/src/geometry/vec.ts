import type { Vec3, VecLike } from '../types';

const component = (vector: VecLike, index: 0 | 1 | 2): number => vector[index] ?? 0;

export const NULL_VECTOR: Vec3 = [0, 0, 0];

export function vectorProduct(v1: VecLike, v2: VecLike): Vec3 {
  return [
    component(v1, 1) * component(v2, 2) - component(v1, 2) * component(v2, 1),
    component(v1, 2) * component(v2, 0) - component(v1, 0) * component(v2, 2),
    component(v1, 0) * component(v2, 1) - component(v1, 1) * component(v2, 0),
  ];
}

export function scalarProduct(v1: VecLike, v2: VecLike): number {
  return component(v1, 0) * component(v2, 0)
    + component(v1, 1) * component(v2, 1)
    + component(v1, 2) * component(v2, 2);
}

export function scalarMultiply(vector: VecLike, scalar: number): Vec3 {
  return [component(vector, 0) * scalar, component(vector, 1) * scalar, component(vector, 2) * scalar];
}

export function vectorDifference(a: VecLike, b: VecLike): Vec3 {
  return [component(a, 0) - component(b, 0), component(a, 1) - component(b, 1), component(a, 2) - component(b, 2)];
}

export function sumVectors(a: VecLike, b: VecLike): Vec3 {
  return [component(a, 0) + component(b, 0), component(a, 1) + component(b, 1), component(a, 2) + component(b, 2)];
}

export function midpoint(a: VecLike, b: VecLike): Vec3 {
  return [
    (component(a, 0) + component(b, 0)) / 2,
    (component(a, 1) + component(b, 1)) / 2,
    (component(a, 2) + component(b, 2)) / 2,
  ];
}

export function vectorLength(vector: VecLike): number {
  return Math.sqrt(scalarProduct(vector, vector));
}

export function normalizeToUnitLength(vector: VecLike): Vec3 {
  const length = vectorLength(vector);

  return [component(vector, 0) / length, component(vector, 1) / length, component(vector, 2) / length];
}

export function normalizeToLength(vector: VecLike, targetLength: number): Vec3 {
  const length = vectorLength(vector);
  const factor = targetLength / length;

  return scalarMultiply(vector, factor);
}

export function normalizeToLength100(vector: VecLike): Vec3 {
  return normalizeToLength(vector, 100);
}

export function angle(v1: VecLike, v2: VecLike): number {
  const length1 = vectorLength(v1);
  const length2 = vectorLength(v2);

  if (length1 > 0 && length2 > 0) {
    let arg1 = Math.acos(component(v1, 0) / length1);
    if (component(v1, 1) < 0) {
      arg1 = 2 * Math.PI - arg1;
    }

    let arg2 = Math.acos(component(v2, 0) / length2);
    if (component(v2, 1) < 0) {
      arg2 = 2 * Math.PI - arg2;
    }

    let result = arg1 - arg2;
    while (result < 0) {
      result += 2 * Math.PI;
    }
    while (result > 2 * Math.PI) {
      result -= 2 * Math.PI;
    }

    return result;
  }

  return 0;
}