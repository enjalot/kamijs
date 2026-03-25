import type {
  KamiCommand,
  KamiDocument,
  PaperSpec,
  Plane,
  CutPolygonNode,
  CutPolygonPair,
  InternalEngineState,
  Polygon,
  Vec2,
  Vec3,
} from '../types';

export function cloneVec2(point: Vec2): Vec2 {
  return [point[0], point[1]];
}

export function cloneVec3(point: Vec3): Vec3 {
  return [point[0], point[1], point[2]];
}

export function clonePlane(plane: Plane): Plane {
  return {
    point: cloneVec3(plane.point),
    normal: cloneVec3(plane.normal),
  };
}

export function clonePolygon(polygon: readonly number[]): Polygon {
  return [...polygon];
}

export function cloneVec2List(points: readonly Vec2[]): Vec2[] {
  return points.map(cloneVec2);
}

export function cloneVec3List(points: readonly Vec3[]): Vec3[] {
  return points.map(cloneVec3);
}

export function clonePolygonList(polygons: readonly Polygon[]): Polygon[] {
  return polygons.map(clonePolygon);
}

export function cloneCutPolygonNodes(nodes: readonly CutPolygonNode[]): CutPolygonNode[] {
  return nodes.map((node) => [node[0], node[1], node[2]]);
}

export function cloneCutPolygonPairs(pairs: readonly CutPolygonPair[]): CutPolygonPair[] {
  return pairs.map((pair) => [pair[0], pair[1]]);
}

export function cloneHistoryStream(historyStream: readonly number[][]): number[][] {
  return historyStream.map((command) => [...command]);
}

export function clonePaperSpec(paper: PaperSpec): PaperSpec {
  if (paper.type === 'custom') {
    if (paper.corners === undefined) {
      throw new Error('Custom paper requires corners.');
    }

    return {
      type: 'custom',
      corners: cloneVec2List(paper.corners),
    };
  }

  return { type: paper.type };
}

export function cloneCommand(command: KamiCommand): KamiCommand {
  const foldBase =
    command.targetPolygonId === undefined
      ? { plane: clonePlane(command.plane) }
      : { plane: clonePlane(command.plane), targetPolygonId: command.targetPolygonId };

  switch (command.kind) {
    case 'reflect':
      return { kind: 'reflect', ...foldBase };
    case 'rotate':
      return { kind: 'rotate', ...foldBase, angleDeg: command.angleDeg };
    case 'crease':
      return { kind: 'crease', ...foldBase };
    case 'cut':
      return { kind: 'cut', ...foldBase };
  }
}

export function cloneCommandList(commands: readonly KamiCommand[]): KamiCommand[] {
  return commands.map(cloneCommand);
}

export function cloneKamiDocument(document: KamiDocument): KamiDocument {
  return {
    paper: clonePaperSpec(document.paper),
    commands: cloneCommandList(document.commands),
    ...(document.metadata === undefined ? {} : { metadata: { ...document.metadata } }),
  };
}

export function cloneEngineState(state: InternalEngineState): InternalEngineState {
  return {
    paperType: state.paperType,
    corners: cloneVec2List(state.corners),
    vertices2d: cloneVec2List(state.vertices2d),
    vertices3d: cloneVec3List(state.vertices3d),
    polygons: clonePolygonList(state.polygons),
    border: [...state.border],
    history: cloneCommandList(state.history),
    historyStream: cloneHistoryStream(state.historyStream),
    historyPointer: state.historyPointer,
    cutPolygonNodes: cloneCutPolygonNodes(state.cutPolygonNodes),
    cutPolygonPairs: cloneCutPolygonPairs(state.cutPolygonPairs),
    lastCutPolygons: clonePolygonList(state.lastCutPolygons),
  };
}

export function copyEngineStateInto(target: InternalEngineState, source: InternalEngineState): InternalEngineState {
  target.paperType = source.paperType;
  target.corners = cloneVec2List(source.corners);
  target.vertices2d = cloneVec2List(source.vertices2d);
  target.vertices3d = cloneVec3List(source.vertices3d);
  target.polygons = clonePolygonList(source.polygons);
  target.border = [...source.border];
  target.history = cloneCommandList(source.history);
  target.historyStream = cloneHistoryStream(source.historyStream);
  target.historyPointer = source.historyPointer;
  target.cutPolygonNodes = cloneCutPolygonNodes(source.cutPolygonNodes);
  target.cutPolygonPairs = cloneCutPolygonPairs(source.cutPolygonPairs);
  target.lastCutPolygons = clonePolygonList(source.lastCutPolygons);
  return target;
}