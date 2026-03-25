import { describe, expect, it } from 'vitest';

import { createEngineState, createPlaceholderEngineState } from '../src/index';

describe('@kamijs/core state scaffold', () => {
  it('keeps the placeholder alias wired to the parity-first initializer', () => {
    const state = createEngineState('square');

    expect(createPlaceholderEngineState('square')).toEqual(state);
    expect(state).toMatchObject({
      paperType: 'square',
      historyPointer: 0,
      vertices2d: [
        [0, 0],
        [400, 0],
        [400, 400],
        [0, 400],
      ],
      border: [0, 1, 2, 3],
    });
  });
});