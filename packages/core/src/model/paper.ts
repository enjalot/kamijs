import { ccwWindingOrder, isConvexPolygon } from '../geometry/polygon';
import type { PaperSpec, PaperType, Vec2, VertexId } from '../types';
import { cloneVec2List } from './clone';

export interface PaperDefinition {
  paperType: PaperType;
  corners: Vec2[];
  polygon: VertexId[];
}

const PAPER_PRESETS: Record<Exclude<PaperType, 'custom'>, Omit<PaperDefinition, 'paperType'>> = {
  a4: {
    corners: [
      [0, 0],
      [424.3, 0],
      [424.3, 300],
      [0, 300],
    ],
    polygon: [0, 1, 2, 3],
  },
  square: {
    corners: [
      [0, 0],
      [400, 0],
      [400, 400],
      [0, 400],
    ],
    polygon: [0, 1, 2, 3],
  },
  hexagon: {
    corners: [
      [300, 346.41],
      [400, 173.205],
      [300, 0],
      [100, 0],
      [0, 173.205],
      [100, 346.41],
    ],
    polygon: [5, 4, 3, 2, 1, 0],
  },
  dollar: {
    corners: [
      [0, 0],
      [400, 0],
      [400, 170],
      [0, 170],
    ],
    polygon: [0, 1, 2, 3],
  },
  forint: {
    corners: [
      [0, 0],
      [400, 0],
      [400, 181.82],
      [0, 181.82],
    ],
    polygon: [0, 1, 2, 3],
  },
};

function createSequentialPolygon(vertexCount: number): VertexId[] {
  return Array.from({ length: vertexCount }, (_, index) => index);
}

export function getPaperPresetDefinition(
  paperType: Exclude<PaperType, 'custom'>,
): Omit<PaperDefinition, 'paperType'> {
  const preset = PAPER_PRESETS[paperType];

  return {
    corners: cloneVec2List(preset.corners),
    polygon: [...preset.polygon],
  };
}

export function normalizeCustomCorners(corners: readonly Vec2[]): Vec2[] {
  if (corners.length < 3) {
    throw new Error('Custom paper requires at least three corners.');
  }

  const orderedCorners = ccwWindingOrder(corners);
  if (!isConvexPolygon(orderedCorners)) {
    throw new Error('Unexpected concave polygon');
  }

  return cloneVec2List(orderedCorners);
}

export function resolvePaperDefinition(paper: PaperSpec | PaperType = 'square'): PaperDefinition {
  const paperSpec = typeof paper === 'string' ? { type: paper } : paper;

  if (paperSpec.type === 'custom') {
    if (paperSpec.corners === undefined) {
      throw new Error('Custom paper requires corners.');
    }

    const corners = normalizeCustomCorners(paperSpec.corners);

    return {
      paperType: 'custom',
      corners,
      polygon: createSequentialPolygon(corners.length),
    };
  }

  const preset = getPaperPresetDefinition(paperSpec.type);

  return {
    paperType: paperSpec.type,
    corners: preset.corners,
    polygon: preset.polygon,
  };
}