import {
  cloneCommand,
  cloneCommandList,
  cloneKamiDocument,
  clonePaperSpec,
  clonePlane,
  cloneVec2List,
} from '../model/clone';
import type {
  CreaseCommand,
  CutCommand,
  InternalEngineState,
  KamiCommand,
  KamiDocument,
  PaperSpec,
  PaperType,
  Plane,
  PolygonId,
  ReflectionCommand,
  RotationCommand,
} from '../types';

function normalizePaperSpec(paper: PaperSpec | PaperType): PaperSpec {
  return typeof paper === 'string' ? { type: paper } : clonePaperSpec(paper);
}

export function createReflectionCommand(plane: Plane, targetPolygonId?: PolygonId): ReflectionCommand {
  return targetPolygonId === undefined
    ? { kind: 'reflect', plane: clonePlane(plane) }
    : { kind: 'reflect', plane: clonePlane(plane), targetPolygonId };
}

export function createRotationCommand(
  plane: Plane,
  angleDeg: number,
  targetPolygonId?: PolygonId,
): RotationCommand {
  return targetPolygonId === undefined
    ? { kind: 'rotate', plane: clonePlane(plane), angleDeg }
    : { kind: 'rotate', plane: clonePlane(plane), angleDeg, targetPolygonId };
}

export function createCreaseCommand(plane: Plane, targetPolygonId?: PolygonId): CreaseCommand {
  return targetPolygonId === undefined
    ? { kind: 'crease', plane: clonePlane(plane) }
    : { kind: 'crease', plane: clonePlane(plane), targetPolygonId };
}

export function createCutCommand(plane: Plane, targetPolygonId?: PolygonId): CutCommand {
  return targetPolygonId === undefined
    ? { kind: 'cut', plane: clonePlane(plane) }
    : { kind: 'cut', plane: clonePlane(plane), targetPolygonId };
}

export function createKamiDocument(
  paper: PaperSpec | PaperType = 'square',
  commands: readonly KamiCommand[] = [],
  metadata?: Record<string, unknown>,
): KamiDocument {
  return {
    paper: normalizePaperSpec(paper),
    commands: cloneCommandList(commands),
    ...(metadata === undefined ? {} : { metadata: { ...metadata } }),
  };
}

export function appendCommandToDocument(document: KamiDocument, command: KamiCommand): KamiDocument {
  const next = cloneKamiDocument(document);
  next.commands.push(cloneCommand(command));
  return next;
}

export function createDocumentFromEngineState(
  state: Pick<InternalEngineState, 'paperType' | 'corners' | 'history'>,
  metadata?: Record<string, unknown>,
): KamiDocument {
  const paper =
    state.paperType === 'custom'
      ? { type: 'custom' as const, corners: cloneVec2List(state.corners) }
      : { type: state.paperType };

  return createKamiDocument(paper, state.history, metadata);
}