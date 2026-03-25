import { describe, expect, it } from 'vitest';

import {
  applyCommand,
  cloneKamiDocument,
  createCreaseCommand,
  createDocumentFromEngineState,
  createEngineState,
  createEngineStateFromDocument,
  createKamiDocument,
  createReflectionCommand,
  createRotationCommand,
  cut,
  executeAll,
  executeRange,
  redo,
  redoAll,
  reflect,
  resetAndReplay,
  rotate,
  setHistoryPointer,
  undo,
  type CommandExecutor,
  type InternalEngineState,
  type KamiCommand,
} from '../src/index';

const TEST_PLANE = {
  point: [10, 20, 30] as const,
  normal: [0, 0, 1] as const,
};

function createSyntheticExecutor(trace: string[]): CommandExecutor {
  return (state, command, index) => {
    trace.push(`${index}:${command.kind}`);

    const [x, y, z] = state.vertices3d[0];
    switch (command.kind) {
      case 'reflect':
        state.vertices3d[0] = [x + 1, y, z];
        break;
      case 'rotate':
        state.vertices3d[0] = [x, y + command.angleDeg, z];
        break;
      case 'crease':
        state.vertices3d[0] = [x, y, z + 1];
        break;
      case 'cut':
        state.vertices3d[0] = [x - 1, y, z];
        break;
    }
  };
}

function createCommandSequence(): KamiCommand[] {
  return [
    createReflectionCommand(TEST_PLANE),
    createCreaseCommand(TEST_PLANE),
    createRotationCommand(TEST_PLANE, 90),
  ];
}

function snapshotState(state: InternalEngineState): Record<string, unknown> {
  return {
    vertices3d: state.vertices3d,
    historyPointer: state.historyPointer,
    history: state.history,
    historyStream: state.historyStream,
  };
}

describe('history and replay semantics', () => {
  it('creates cloneable documents and derives state from them', () => {
    const document = createKamiDocument(
      {
        type: 'custom',
        corners: [
          [0, 0],
          [2, 0],
          [0, 2],
        ],
      },
      createCommandSequence(),
      { label: 'synthetic' },
    );
    const cloned = cloneKamiDocument(document);
    cloned.commands[0].plane = { point: [99, 99, 99], normal: [0, 0, 1] };

    expect(document.commands[0].plane.point).toEqual([10, 20, 30]);

    const trace: string[] = [];
    const state = createEngineStateFromDocument(document, 2, createSyntheticExecutor(trace));

    expect(state.paperType).toBe('custom');
    expect(state.history).toHaveLength(3);
    expect(state.historyPointer).toBe(2);
    expect(state.historyStream).toEqual([[], [], []]);
    expect(trace).toEqual(['0:reflect', '1:crease']);

    const roundTrip = createDocumentFromEngineState(state, { source: 'state' });
    expect(roundTrip.paper).toEqual({ type: 'custom', corners: state.corners });
    expect(roundTrip.commands).toEqual(state.history);
    expect(roundTrip.metadata).toEqual({ source: 'state' });
  });

  it('replays executeRange/executeAll through the current history pointer', () => {
    const state = createEngineState('square');
    state.history = createCommandSequence();
    state.historyPointer = 2;

    const rangeTrace: string[] = [];
    executeRange(state, 1, 1, createSyntheticExecutor(rangeTrace));
    expect(rangeTrace).toEqual(['1:crease']);

    resetAndReplay(state);
    const allTrace: string[] = [];
    executeAll(state, createSyntheticExecutor(allTrace));
    expect(allTrace).toEqual(['0:reflect', '1:crease']);
  });

  it('truncates redo history when a new command is appended at the pointer', () => {
    const trace: string[] = [];
    const state = createEngineState('square');
    reflect(state, TEST_PLANE, undefined, createSyntheticExecutor(trace));
    rotate(state, TEST_PLANE, 45, undefined, createSyntheticExecutor(trace));

    undo(state, 1, createSyntheticExecutor(trace));
    cut(state, TEST_PLANE, undefined, createSyntheticExecutor(trace));

    expect(state.history.map((command) => command.kind)).toEqual(['reflect', 'cut']);
    expect(state.historyPointer).toBe(2);
    expect(state.historyStream).toEqual([[], []]);
  });

  it('matches incremental execution with reset+replay for generated command sequences', () => {
    const factories = [
      () => createReflectionCommand(TEST_PLANE),
      () => createCreaseCommand(TEST_PLANE),
      () => createRotationCommand(TEST_PLANE, 30),
    ];

    for (let first = 0; first < factories.length; first += 1) {
      for (let second = 0; second < factories.length; second += 1) {
        const commands = [factories[first](), factories[second]()];

        const incrementalTrace: string[] = [];
        const incremental = createEngineState('square');
        for (const command of commands) {
          applyCommand(incremental, command, createSyntheticExecutor(incrementalTrace));
        }

        incremental.vertices2d.push([999, 999]);
        incremental.vertices3d.push([999, 999, 999]);

        const replayedTrace: string[] = [];
        resetAndReplay(incremental, createSyntheticExecutor(replayedTrace));

        const fromDocument = createEngineStateFromDocument(
          createKamiDocument('square', commands),
          commands.length,
          createSyntheticExecutor([]),
        );

        expect(snapshotState(incremental)).toEqual(snapshotState(fromDocument));
        expect(replayedTrace).toEqual(commands.map((command, index) => `${index}:${command.kind}`));
      }
    }
  });

  it('applies crease-aware single-step undo/redo and preserves Java multi-step pointer behavior', () => {
    const state = createEngineStateFromDocument(createKamiDocument('square', [...createCommandSequence(), createReflectionCommand(TEST_PLANE)]));

    undo(state);
    expect(state.historyPointer).toBe(3);

    undo(state);
    expect(state.historyPointer).toBe(1);

    redo(state);
    expect(state.historyPointer).toBe(3);

    redoAll(state);
    expect(state.historyPointer).toBe(4);

    setHistoryPointer(state, 4);
    undo(state, 2);
    expect(state.historyPointer).toBe(2);

    redo(state, 2);
    expect(state.historyPointer).toBe(4);
  });
});