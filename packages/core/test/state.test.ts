import { describe, expect, it } from 'vitest';

import {
  createCreaseCommand,
  cloneEngineState,
  createEngineState,
  createReflectionCommand,
  resetEngineState,
  validateEngineState,
} from '../src/index';

describe('engine state helpers', () => {
  it('deep-clones nested engine state arrays', () => {
    const state = createEngineState('square');
    state.history.push(createReflectionCommand({ point: [1, 2, 3], normal: [0, 0, 1] }, 2));
    state.historyStream.push([1, 2, 3]);

    const clone = cloneEngineState(state);
    clone.vertices2d[0] = [9, 9];
    clone.vertices3d[0] = [9, 9, 9];
    clone.polygons[0][0] = 3;
    clone.border[0] = 3;
    clone.history[0].plane = { point: [9, 9, 9], normal: [0, 0, 1] };
    clone.historyStream[0][0] = 99;

    expect(state.vertices2d[0]).toEqual([0, 0]);
    expect(state.vertices3d[0]).toEqual([0, 0, 0]);
    expect(state.polygons[0][0]).toBe(0);
    expect(state.border[0]).toBe(0);
    expect(state.history).toHaveLength(1);
    expect(state.history[0].plane.point).toEqual([1, 2, 3]);
    expect(state.historyStream[0][0]).toBe(1);
  });

  it('allows unused vertices and reset() restores the initial border/polygon state', () => {
    const state = createEngineState('square');
    state.history.push(createCreaseCommand({ point: [0, 0, 0], normal: [0, 0, 1] }));
    state.historyStream.push([7, 8, 9]);
    state.historyPointer = 1;
    state.vertices2d.push([999, 999]);
    state.vertices3d.push([999, 999, 0]);

    expect(validateEngineState(state)).toEqual({ valid: true, errors: [] });

    const reset = resetEngineState(state);

    expect(reset.vertices2d).toEqual([
      [0, 0],
      [400, 0],
      [400, 400],
      [0, 400],
    ]);
    expect(reset.vertices3d).toEqual([
      [0, 0, 0],
      [400, 0, 0],
      [400, 400, 0],
      [0, 400, 0],
    ]);
    expect(reset.polygons).toEqual([[0, 1, 2, 3]]);
    expect(reset.border).toEqual([0, 1, 2, 3]);
    expect(reset.history).toEqual(state.history);
    expect(reset.history).not.toBe(state.history);
    expect(reset.historyStream).toEqual(state.historyStream);
    expect(reset.historyStream).not.toBe(state.historyStream);
    expect(reset.historyPointer).toBe(1);
    expect(reset.cutPolygonNodes).toEqual([]);
    expect(reset.cutPolygonPairs).toEqual([]);
    expect(reset.lastCutPolygons).toEqual([]);
  });
});