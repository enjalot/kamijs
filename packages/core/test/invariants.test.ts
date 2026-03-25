import { describe, expect, it } from 'vitest';

import { assertValidEngineState, createEngineState, validateEngineState } from '../src/index';

describe('engine state invariants', () => {
  it('reports length and history-pointer mismatches', () => {
    const state = createEngineState('square');
    state.vertices3d.pop();
    state.historyPointer = 1;

    const result = validateEngineState(state);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('vertices2d.length (4) must equal vertices3d.length (3)');
    expect(result.errors).toContain('historyPointer (1) must be between 0 and history.length (0)');
    expect(result.errors).toContain('polygon 0 contains an out-of-bounds vertex index');
    expect(result.errors).toContain('border contains an out-of-bounds vertex index');
  });

  it('reports winding and border-edge failures', () => {
    const state = createEngineState('square');
    state.polygons[0] = [0, 3, 2, 1];
    state.border = [0, 2, 1, 3];

    const result = validateEngineState(state);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('polygon 0 must be counter-clockwise in paper space');
    expect(result.errors).toContain('border edge 0->2 does not exist in any polygon');
  });

  it('throws a debug assertion error for invalid states', () => {
    const state = createEngineState('square');
    state.border = [0, 2, 1, 3];

    expect(() => assertValidEngineState(state, 'debug check')).toThrow(/debug check: border edge 0->2/);
  });
});