import { describe, expect, it } from 'vitest';

import { createEngineState, type PaperType, validateEngineState } from '../src/index';

const PRESET_EXPECTATIONS: Record<Exclude<PaperType, 'custom'>, { vertices2d: [number, number][]; polygon: number[] }> = {
  a4: {
    vertices2d: [
      [0, 0],
      [424.3, 0],
      [424.3, 300],
      [0, 300],
    ],
    polygon: [0, 1, 2, 3],
  },
  square: {
    vertices2d: [
      [0, 0],
      [400, 0],
      [400, 400],
      [0, 400],
    ],
    polygon: [0, 1, 2, 3],
  },
  hexagon: {
    vertices2d: [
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
    vertices2d: [
      [0, 0],
      [400, 0],
      [400, 170],
      [0, 170],
    ],
    polygon: [0, 1, 2, 3],
  },
  forint: {
    vertices2d: [
      [0, 0],
      [400, 0],
      [400, 181.82],
      [0, 181.82],
    ],
    polygon: [0, 1, 2, 3],
  },
};

describe('paper initialization', () => {
  it.each(Object.entries(PRESET_EXPECTATIONS))(
    'matches the Java reset coordinates for %s paper',
    (paperType, expected) => {
      const state = createEngineState(paperType as Exclude<PaperType, 'custom'>);

      expect(state.paperType).toBe(paperType);
      expect(state.corners).toEqual(expected.vertices2d);
      expect(state.vertices2d).toEqual(expected.vertices2d);
      expect(state.vertices3d).toEqual(expected.vertices2d.map(([x, y]) => [x, y, 0]));
      expect(state.polygons).toEqual([expected.polygon]);
      expect(state.border).toEqual(expected.polygon);
      expect(state.cutPolygonNodes).toEqual([]);
      expect(state.cutPolygonPairs).toEqual([]);
      expect(state.lastCutPolygons).toEqual([]);
      expect(validateEngineState(state)).toEqual({ valid: true, errors: [] });
    },
  );

  it('orders custom corners counter-clockwise before initializing state', () => {
    const state = createEngineState({
      type: 'custom',
      corners: [
        [2, 2],
        [0, 0],
        [2, 0],
        [0, 2],
      ],
    });

    expect(state.paperType).toBe('custom');
    expect(state.corners).toEqual([
      [2, 2],
      [0, 2],
      [0, 0],
      [2, 0],
    ]);
    expect(state.vertices2d).toEqual(state.corners);
    expect(state.vertices3d).toEqual([
      [2, 2, 0],
      [0, 2, 0],
      [0, 0, 0],
      [2, 0, 0],
    ]);
    expect(state.polygons).toEqual([[0, 1, 2, 3]]);
    expect(state.border).toEqual([0, 1, 2, 3]);
  });

  it('rejects concave custom paper definitions', () => {
    expect(() =>
      createEngineState({
        type: 'custom',
        corners: [
          [0, 0],
          [2, 0],
          [1, 1],
          [2, 2],
          [0, 2],
        ],
      }),
    ).toThrow(/concave/i);
  });
});