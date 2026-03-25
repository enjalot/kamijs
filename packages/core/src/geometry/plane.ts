import type { Plane, Vec3 } from '../types';
import type { ToleranceProfile } from '../tolerances';
import { defaultToleranceProfile } from '../tolerances';
import { scalarProduct } from './vec';

export function signedDistanceToPlane(plane: Plane, point: Vec3): number {
  const planeConstant = scalarProduct(plane.point, plane.normal);
  const numerator = scalarProduct(point, plane.normal) - planeConstant;
  const denominator = Math.sqrt(Math.max(scalarProduct(plane.normal, plane.normal), 1));

  return numerator / denominator;
}

export function planeBetweenPoints(
  plane: Plane,
  a: Vec3,
  b: Vec3,
  tolerance: ToleranceProfile = defaultToleranceProfile,
): boolean {
  let inner = false;
  let outer = false;

  const distanceA = signedDistanceToPlane(plane, a);
  if (distanceA > tolerance.sideOfPlane) {
    inner = true;
  }
  if (distanceA < -tolerance.sideOfPlane) {
    outer = true;
  }

  const distanceB = signedDistanceToPlane(plane, b);
  if (distanceB > tolerance.sideOfPlane) {
    inner = true;
  }
  if (distanceB < -tolerance.sideOfPlane) {
    outer = true;
  }

  return inner && outer;
}

export function pointOnPlane(
  plane: Plane,
  point: Vec3,
  tolerance: ToleranceProfile = defaultToleranceProfile,
): boolean {
  return Math.abs(signedDistanceToPlane(plane, point)) < tolerance.pointOnPlane;
}

export function linePlaneIntersection(linePoint: Vec3, lineDirection: Vec3, plane: Plane): Vec3 {
  const planeConstant = scalarProduct(plane.point, plane.normal);
  const denominator = scalarProduct(plane.normal, lineDirection);
  const t = -(scalarProduct(plane.normal, linePoint) - planeConstant) / denominator;

  return [
    linePoint[0] + t * lineDirection[0],
    linePoint[1] + t * lineDirection[1],
    linePoint[2] + t * lineDirection[2],
  ];
}