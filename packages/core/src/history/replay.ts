import { cloneCommand, cloneCommandList, copyEngineStateInto } from '../model/clone';
import { createEngineState, resetEngineState } from '../model/state';
import type { InternalEngineState, KamiCommand, KamiDocument, Plane, PolygonId } from '../types';
import { executeCommand } from '../engine/folds';
import {
  createCreaseCommand,
  createCutCommand,
  createReflectionCommand,
  createRotationCommand,
} from './commands';

export type CommandExecutor = (state: InternalEngineState, command: KamiCommand, index: number) => void;

export const defaultCommandExecutor: CommandExecutor = (state, command) => {
  executeCommand(state, command);
};

function clampHistoryPointer(historyPointer: number, historyLength: number): number {
  if (!Number.isFinite(historyPointer)) {
    return historyLength;
  }

  return Math.max(0, Math.min(Math.trunc(historyPointer), historyLength));
}

function cloneHistoryStreamBlock(historyStreamBlock?: readonly number[]): number[] {
  return historyStreamBlock === undefined ? [] : [...historyStreamBlock];
}

function isCreaseCommand(command: KamiCommand | undefined): boolean {
  return command?.kind === 'crease';
}

export function executeRange(
  state: InternalEngineState,
  start: number,
  steps: number,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  if (start + steps > state.history.length) {
    return state;
  }

  for (let index = start; index < start + steps && index >= 0; index += 1) {
    executor(state, state.history[index], index);
  }

  return state;
}

export function executeAll(
  state: InternalEngineState,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  return executeRange(state, 0, state.historyPointer, executor);
}

export function resetAndReplay(
  state: InternalEngineState,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  const replayed = resetEngineState(state);
  executeAll(replayed, executor);
  return copyEngineStateInto(state, replayed);
}

export function createEngineStateFromDocument(
  document: KamiDocument,
  historyPointer = document.commands.length,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  const state = createEngineState(document.paper);
  state.history = cloneCommandList(document.commands);
  state.historyStream = state.history.map(() => []);
  state.historyPointer = clampHistoryPointer(historyPointer, state.history.length);
  return resetAndReplay(state, executor);
}

export function setHistoryPointer(
  state: InternalEngineState,
  historyPointer: number,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  state.historyPointer = clampHistoryPointer(historyPointer, state.history.length);
  return resetAndReplay(state, executor);
}

export function applyCommand(
  state: InternalEngineState,
  command: KamiCommand,
  executor: CommandExecutor = defaultCommandExecutor,
  historyStreamBlock?: readonly number[],
): InternalEngineState {
  state.history.splice(state.historyPointer);
  state.historyStream.splice(state.historyPointer);
  state.history.push(cloneCommand(command));
  state.historyStream.push(cloneHistoryStreamBlock(historyStreamBlock));
  executeRange(state, state.historyPointer, 1, executor);
  state.historyPointer += 1;
  return state;
}

export function reflect(
  state: InternalEngineState,
  plane: Plane,
  targetPolygonId?: PolygonId,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  return applyCommand(state, createReflectionCommand(plane, targetPolygonId), executor);
}

export function rotate(
  state: InternalEngineState,
  plane: Plane,
  angleDeg: number,
  targetPolygonId?: PolygonId,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  return applyCommand(state, createRotationCommand(plane, angleDeg, targetPolygonId), executor);
}

export function crease(
  state: InternalEngineState,
  plane: Plane,
  targetPolygonId?: PolygonId,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  return applyCommand(state, createCreaseCommand(plane, targetPolygonId), executor);
}

export function cut(
  state: InternalEngineState,
  plane: Plane,
  targetPolygonId?: PolygonId,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  return applyCommand(state, createCutCommand(plane, targetPolygonId), executor);
}

export function undo(
  state: InternalEngineState,
  steps = 1,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  if (steps <= 0) {
    return state;
  }

  if (steps === 1) {
    if (state.historyPointer > 0) {
      state.historyPointer -= 1;
      while (state.historyPointer > 0 && isCreaseCommand(state.history[state.historyPointer - 1])) {
        state.historyPointer -= 1;
      }
      return resetAndReplay(state, executor);
    }

    return state;
  }

  if (state.historyPointer >= steps) {
    state.historyPointer -= steps;
    return resetAndReplay(state, executor);
  }

  return state;
}

export function redo(
  state: InternalEngineState,
  steps = 1,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  if (steps <= 0) {
    return state;
  }

  if (steps === 1) {
    if (state.history.length > state.historyPointer) {
      state.historyPointer += 1;
      while (state.historyPointer < state.history.length && isCreaseCommand(state.history[state.historyPointer - 1])) {
        state.historyPointer += 1;
      }
      return resetAndReplay(state, executor);
    }

    return state;
  }

  if (state.historyPointer + steps <= state.history.length) {
    state.historyPointer += steps;
    return resetAndReplay(state, executor);
  }

  return state;
}

export function redoAll(
  state: InternalEngineState,
  executor: CommandExecutor = defaultCommandExecutor,
): InternalEngineState {
  if (state.history.length > state.historyPointer) {
    state.historyPointer = state.history.length;
    return resetAndReplay(state, executor);
  }

  return state;
}