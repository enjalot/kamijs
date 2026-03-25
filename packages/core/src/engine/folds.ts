import { linePlaneIntersection, planeBetweenPoints, pointOnPlane, signedDistanceToPlane } from '../geometry/plane';
import { reflectPointAcrossPlane, rotatePointAroundAxisWithTrig } from '../geometry/transforms';
import { scalarProduct, vectorDifference, vectorLength, vectorProduct } from '../geometry/vec';
import { polygonSelect } from './selection';
import type { InternalEngineState, KamiCommand, Plane, Polygon, Vec2, Vec3, VertexId } from '../types';

function removePolygon(state: InternalEngineState, polygonIndex: number): void {
  state.polygons.splice(polygonIndex, 1);
}

function addPolygon(state: InternalEngineState, polygon: Polygon): void {
  state.polygons.push(polygon);
}

function addVertex3d(state: InternalEngineState, point: Vec3): VertexId {
  state.vertices3d.push(point);
  return state.vertices3d.length - 1;
}

function addVertex2d(state: InternalEngineState, point: Vec2): void {
  state.vertices2d.push(point);
}

function isNonDegenerate(state: InternalEngineState, polygonIndex: number): boolean {
  const polygon = state.polygons[polygonIndex];
  if (polygon.length <= 1) {
    return false;
  }

  const firstPoint = state.vertices3d[polygon[0]];
  return polygon.some((vertexId) => vectorLength(vectorDifference(state.vertices3d[vertexId], firstPoint)) > 0);
}

function isCut(state: InternalEngineState, plane: Plane, polygonIndex: number): boolean {
  if (!isNonDegenerate(state, polygonIndex)) {
    return false;
  }

  let inner = false;
  let outer = false;
  for (const vertexId of state.polygons[polygonIndex]) {
    const distance = signedDistanceToPlane(plane, state.vertices3d[vertexId]);
    if (distance > 1e-8) {
      inner = true;
    } else if (distance < -1e-8) {
      outer = true;
    }

    if (inner && outer) {
      return true;
    }
  }

  return false;
}

function insertBorderVertex(state: InternalEngineState, edgeStart: VertexId, edgeEnd: VertexId, newVertexId: VertexId): void {
  for (let index = 0; index < state.border.length; index += 1) {
    if (state.border[index] === edgeStart && state.border[(index + 1) % state.border.length] === edgeEnd) {
      state.border.splice(index + 1, 0, newVertexId);
      break;
    }
  }
}

function interpolateVertex2d(start: Vec2, end: Vec2, meet: Vec3, start3d: Vec3, end3d: Vec3): Vec2 {
  const weight1 = vectorLength(vectorDifference(meet, end3d));
  const weight2 = vectorLength(vectorDifference(meet, start3d));
  const divisor = weight1 + weight2;

  return [
    (start[0] * weight1 + end[0] * weight2) / divisor,
    (start[1] * weight1 + end[1] * weight2) / divisor,
  ];
}

function resetTemporaryCutState(state: InternalEngineState): void {
  state.cutPolygonNodes = [];
  state.cutPolygonPairs = [];
  state.lastCutPolygons = [];
}

function shrink(state: InternalEngineState): void {
  for (let index = 0; index < state.polygons.length; index += 1) {
    if (state.polygons[index].length === 0) {
      removePolygon(state, index);
      index -= 1;
    }
  }
}

function shrinkAtPolygonIndex(state: InternalEngineState, polygonIndex: number): void {
  const keptPolygon = state.polygons[polygonIndex];
  removePolygon(state, polygonIndex);

  for (let index = 0; index < state.polygons.length; index += 1) {
    if (state.polygons[index].length === 0) {
      removePolygon(state, index);
      index -= 1;
    }
  }

  while (polygonIndex > state.polygons.length) {
    addPolygon(state, []);
  }

  state.polygons.splice(polygonIndex, 0, keptPolygon ?? []);
}

function polygonSelectionContains(selection: readonly number[], polygonIndex: number): boolean {
  return selection.includes(polygonIndex);
}

function vertexBelongsToSelection(state: InternalEngineState, selection: readonly number[], vertexId: VertexId): boolean {
  for (const polygonIndex of selection) {
    if (state.polygons[polygonIndex]?.includes(vertexId)) {
      return true;
    }
  }

  return false;
}

function restoreUnselectedCutPairs(state: InternalEngineState, selection: readonly number[]): void {
  for (let index = 0; index < state.cutPolygonPairs.length; index += 1) {
    const pair = state.cutPolygonPairs[index]!;
    if (!(polygonSelectionContains(selection, pair[0]) || polygonSelectionContains(selection, pair[1]))) {
      state.polygons[pair[0]] = [...(state.lastCutPolygons[index] ?? [])];
    }
  }

  for (const pair of state.cutPolygonPairs) {
    if (!(polygonSelectionContains(selection, pair[0]) || polygonSelectionContains(selection, pair[1]))) {
      state.polygons[pair[1]] = [];
    }
  }

  state.cutPolygonPairs = [];
  state.lastCutPolygons = [];
}

export function cutPolygon(state: InternalEngineState, plane: Plane, polygonIndex: number): boolean {
  if (!isCut(state, plane, polygonIndex)) {
    return false;
  }

  const polygon = state.polygons[polygonIndex];
  const newPolygon1: Polygon = [];
  const newPolygon2: Polygon = [];
  const planeConstant = scalarProduct(plane.point, plane.normal);

  for (let index = 0; index < polygon.length; index += 1) {
    const nextIndex = (index + 1) % polygon.length;
    const startId = polygon[index];
    const endId = polygon[nextIndex];
    const startPoint = state.vertices3d[startId];
    const endPoint = state.vertices3d[endId];

    if (pointOnPlane(plane, startPoint)) {
      newPolygon1.push(startId);
      newPolygon2.push(startId);
      continue;
    }

    if (scalarProduct(startPoint, plane.normal) > planeConstant) {
      newPolygon1.push(startId);
    } else {
      newPolygon2.push(startId);
    }

    if (!planeBetweenPoints(plane, startPoint, endPoint) || pointOnPlane(plane, endPoint)) {
      continue;
    }

    const reusedNode = state.cutPolygonNodes.find(
      ([edgeA, edgeB]) => (edgeA === startId && edgeB === endId) || (edgeA === endId && edgeB === startId),
    );
    if (reusedNode !== undefined) {
      newPolygon1.push(reusedNode[2]);
      newPolygon2.push(reusedNode[2]);
      continue;
    }

    const meet = linePlaneIntersection(startPoint, vectorDifference(startPoint, endPoint), plane);
    const newVertexId = addVertex3d(state, meet);
    addVertex2d(
      state,
      interpolateVertex2d(state.vertices2d[startId], state.vertices2d[endId], meet, startPoint, endPoint),
    );

    newPolygon1.push(newVertexId);
    newPolygon2.push(newVertexId);
    state.cutPolygonNodes.push([startId, endId, newVertexId]);
    insertBorderVertex(state, startId, endId, newVertexId);
  }

  state.cutPolygonPairs.push([polygonIndex, state.polygons.length]);
  state.lastCutPolygons.push([...polygon]);
  state.polygons[polygonIndex] = newPolygon1;
  addPolygon(state, newPolygon2);
  return true;
}

export function internalReflectionFold(state: InternalEngineState, plane: Plane): void {
  shrink(state);
  resetTemporaryCutState(state);

  const faceCount = state.polygons.length;
  for (let index = 0; index < faceCount; index += 1) {
    if (isNonDegenerate(state, index)) {
      cutPolygon(state, plane, index);
    }
  }

  const planeConstant = scalarProduct(plane.point, plane.normal);
  for (let index = 0; index < state.vertices3d.length; index += 1) {
    const point = state.vertices3d[index];
    if (scalarProduct(point, plane.normal) - planeConstant > 0) {
      state.vertices3d[index] = reflectPointAcrossPlane(point, plane);
    }
  }
}

export function internalRotationFold(state: InternalEngineState, plane: Plane, angleDeg: number): 0 | 1 {
  shrink(state);
  resetTemporaryCutState(state);

  const faceCount = state.polygons.length;
  for (let index = 0; index < faceCount; index += 1) {
    if (isNonDegenerate(state, index)) {
      cutPolygon(state, plane, index);
    }
  }

  const foldingPoints: VertexId[] = [];
  const planeConstant = scalarProduct(plane.point, plane.normal);
  for (let index = 0; index < state.vertices3d.length; index += 1) {
    if (pointOnPlane(plane, state.vertices3d[index])) {
      foldingPoints.push(index);
    }
  }

  let collinear = false;
  let farPoint = -1;
  let maxDistance = -1;
  if (foldingPoints.length >= 2) {
    for (const foldingPoint of foldingPoints) {
      const distance = vectorLength(
        vectorDifference(state.vertices3d[foldingPoint], state.vertices3d[foldingPoints[0]]),
      );
      if (distance > 0) {
        collinear = true;
        if (distance > maxDistance) {
          farPoint = foldingPoint;
          maxDistance = distance;
        }
      }
    }
  }

  if (collinear && farPoint >= 0) {
    for (let index = 1; index < foldingPoints.length && index !== farPoint; index += 1) {
      if (
        vectorLength(
          vectorProduct(
            vectorDifference(state.vertices3d[foldingPoints[0]], state.vertices3d[foldingPoints[index]]),
            vectorDifference(state.vertices3d[farPoint], state.vertices3d[foldingPoints[index]]),
          ),
        ) >
        vectorLength(vectorDifference(state.vertices3d[foldingPoints[0]], state.vertices3d[farPoint]))
      ) {
        collinear = false;
        break;
      }
    }
  }

  if (!collinear || farPoint < 0) {
    return 1;
  }

  const axisPoint = state.vertices3d[foldingPoints[0]];
  const axisDirection = vectorDifference(axisPoint, state.vertices3d[farPoint]);
  const sinPhi = Math.sin((angleDeg * Math.PI) / 180);
  const cosPhi = Math.cos((angleDeg * Math.PI) / 180);

  for (let index = 0; index < state.vertices3d.length; index += 1) {
    const point = state.vertices3d[index];
    if (scalarProduct(point, plane.normal) - planeConstant > 0) {
      state.vertices3d[index] = rotatePointAroundAxisWithTrig(point, axisPoint, axisDirection, sinPhi, cosPhi);
    }
  }

  return 0;
}

export function internalMutilation(state: InternalEngineState, plane: Plane): void {
  shrink(state);
  resetTemporaryCutState(state);

  const polygonCount = state.polygons.length;
  for (let index = 0; index < polygonCount; index += 1) {
    if (isNonDegenerate(state, index)) {
      cutPolygon(state, plane, index);
    }
  }

  const planeConstant = scalarProduct(plane.point, plane.normal);
  for (let index = 0; index < state.polygons.length; index += 1) {
    for (const vertexId of state.polygons[index]) {
      if (scalarProduct(state.vertices3d[vertexId], plane.normal) > planeConstant && !pointOnPlane(plane, state.vertices3d[vertexId])) {
        state.polygons[index] = [];
        break;
      }
    }
  }
}

export function internalReflectionFoldPartial(state: InternalEngineState, plane: Plane, polygonIndex: number): void {
  const selection = polygonSelect(state, plane, polygonIndex);
  if (selection.length === 0) {
    return;
  }

  for (let index = 0; index < state.vertices3d.length; index += 1) {
    if (vertexBelongsToSelection(state, selection, index)) {
      state.vertices3d[index] = reflectPointAcrossPlane(state.vertices3d[index]!, plane);
    }
  }

  restoreUnselectedCutPairs(state, selection);
  shrinkAtPolygonIndex(state, polygonIndex);
}

export function internalRotationFoldPartial(
  state: InternalEngineState,
  plane: Plane,
  angleDeg: number,
  polygonIndex: number,
): void {
  const selection = polygonSelect(state, plane, polygonIndex);
  if (selection.length === 0) {
    return;
  }

  const foldingPoints: VertexId[] = [];

  for (let index = 0; index < state.vertices3d.length; index += 1) {
    if (pointOnPlane(plane, state.vertices3d[index]!) && vertexBelongsToSelection(state, selection, index)) {
      foldingPoints.push(index);
    }
  }

  let collinear = false;
  let farPoint = -1;
  let maxDistance = -1;
  if (foldingPoints.length >= 2) {
    for (const foldingPoint of foldingPoints) {
      const distance = vectorLength(vectorDifference(state.vertices3d[foldingPoint]!, state.vertices3d[foldingPoints[0]!]!));
      if (distance > 0) {
        collinear = true;
        if (distance > maxDistance) {
          farPoint = foldingPoint;
          maxDistance = distance;
        }
      }
    }
  }

  if (collinear && farPoint >= 0) {
    for (let index = 1; index < foldingPoints.length && index !== farPoint; index += 1) {
      if (
        vectorLength(
          vectorProduct(
            vectorDifference(state.vertices3d[foldingPoints[0]!]!, state.vertices3d[foldingPoints[index]!]!),
            vectorDifference(state.vertices3d[farPoint]!, state.vertices3d[foldingPoints[index]!]!),
          ),
        ) > vectorLength(vectorDifference(state.vertices3d[foldingPoints[0]!]!, state.vertices3d[farPoint]!))
      ) {
        collinear = false;
        break;
      }
    }
  }

  if (collinear && farPoint >= 0) {
    const axisPoint = state.vertices3d[foldingPoints[0]!]!;
    const axisDirection = vectorDifference(axisPoint, state.vertices3d[farPoint]!);
    const sinPhi = Math.sin((angleDeg * Math.PI) / 180);
    const cosPhi = Math.cos((angleDeg * Math.PI) / 180);

    for (let index = 0; index < state.vertices3d.length; index += 1) {
      if (vertexBelongsToSelection(state, selection, index)) {
        state.vertices3d[index] = rotatePointAroundAxisWithTrig(state.vertices3d[index]!, axisPoint, axisDirection, sinPhi, cosPhi);
      }
    }
  }

  restoreUnselectedCutPairs(state, selection);
  shrinkAtPolygonIndex(state, polygonIndex);
}

export function internalMutilationPartial(state: InternalEngineState, plane: Plane, polygonIndex: number): void {
  const selection = polygonSelect(state, plane, polygonIndex);
  if (selection.length === 0) {
    return;
  }
  const planeConstant = scalarProduct(plane.point, plane.normal);

  for (const selectedPolygonIndex of selection) {
    for (const vertexId of state.polygons[selectedPolygonIndex] ?? []) {
      if (scalarProduct(state.vertices3d[vertexId]!, plane.normal) > planeConstant) {
        state.polygons[selectedPolygonIndex] = [];
        break;
      }
    }
  }

  restoreUnselectedCutPairs(state, selection);
  shrinkAtPolygonIndex(state, polygonIndex);
}

export function executeCommand(state: InternalEngineState, command: KamiCommand): void {
  if (command.targetPolygonId !== undefined) {
    switch (command.kind) {
      case 'reflect':
        internalReflectionFoldPartial(state, command.plane, command.targetPolygonId);
        break;
      case 'rotate':
        internalRotationFoldPartial(state, command.plane, command.angleDeg, command.targetPolygonId);
        break;
      case 'crease':
        internalRotationFoldPartial(state, command.plane, 0, command.targetPolygonId);
        break;
      case 'cut':
        internalMutilationPartial(state, command.plane, command.targetPolygonId);
        break;
    }
    return;
  }

  switch (command.kind) {
    case 'reflect':
      internalReflectionFold(state, command.plane);
      break;
    case 'rotate':
      internalRotationFold(state, command.plane, command.angleDeg);
      break;
    case 'crease':
      internalRotationFold(state, command.plane, 0);
      break;
    case 'cut':
      internalMutilation(state, command.plane);
      break;
  }
}