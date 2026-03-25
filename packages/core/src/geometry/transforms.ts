import type { Vec3 } from '../types';
import type { Plane } from '../types';
import { linePlaneIntersection } from './plane';
import { sumVectors, vectorDifference, vectorLength } from './vec';

export function reflectPointAcrossPlane(point: Vec3, plane: Plane): Vec3 {
  const basePoint = linePlaneIntersection(point, plane.normal, plane);

  return sumVectors(basePoint, vectorDifference(basePoint, point));
}

export function rotatePointAroundAxisWithTrig(
  point: Vec3,
  axisPoint: Vec3,
  axisDirection: Vec3,
  sinPhi: number,
  cosPhi: number,
): Vec3 {
  const axisLength = vectorLength(axisDirection);
  const cx = axisDirection[0] / axisLength;
  const cy = axisDirection[1] / axisLength;
  const cz = axisDirection[2] / axisLength;

  const x = point[0] - axisPoint[0];
  const y = point[1] - axisPoint[1];
  const z = point[2] - axisPoint[2];

  const imgX = x * (cosPhi + cx * cx * (1 - cosPhi))
    + y * (cx * cy * (1 - cosPhi) - cz * sinPhi)
    + z * (cx * cz * (1 - cosPhi) + cy * sinPhi);
  const imgY = x * (cy * cx * (1 - cosPhi) + cz * sinPhi)
    + y * (cosPhi + cy * cy * (1 - cosPhi))
    + z * (cy * cz * (1 - cosPhi) - cx * sinPhi);
  const imgZ = x * (cz * cx * (1 - cosPhi) - cy * sinPhi)
    + y * (cz * cy * (1 - cosPhi) + cx * sinPhi)
    + z * (cosPhi + cz * cz * (1 - cosPhi));

  return [imgX + axisPoint[0], imgY + axisPoint[1], imgZ + axisPoint[2]];
}

export function rotatePointAroundAxis(
  point: Vec3,
  axisPoint: Vec3,
  axisDirection: Vec3,
  angleRadians: number,
): Vec3 {
  return rotatePointAroundAxisWithTrig(
    point,
    axisPoint,
    axisDirection,
    Math.sin(angleRadians),
    Math.cos(angleRadians),
  );
}