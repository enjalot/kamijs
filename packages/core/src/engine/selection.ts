import { pointOnPlane } from '../geometry/plane';
import type { InternalEngineState, Plane, PolygonId } from '../types';

export function polygonSelect(
  state: InternalEngineState,
  plane: Plane,
  polygonIndex: PolygonId,
): PolygonId[] {
  if (polygonIndex < 0 || polygonIndex >= state.polygons.length) {
    return [];
  }

  const selection: PolygonId[] = [polygonIndex];
  for (let index = 0; index < selection.length; index += 1) {
    const currentPolygon = selection[index]!;
    for (let candidate = 0; candidate < state.polygons.length; candidate += 1) {
      if (selection.includes(candidate)) {
        continue;
      }

      for (const vertexId of state.polygons[currentPolygon]!) {
        if (state.polygons[candidate]!.includes(vertexId) && !pointOnPlane(plane, state.vertices3d[vertexId]!)) {
          selection.push(candidate);
          break;
        }
      }
    }
  }

  return selection;
}