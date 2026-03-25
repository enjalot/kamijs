export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
export type VecLike = Vec2 | Vec3;

export type VertexId = number;
export type PolygonId = number;
export type PaperType = 'a4' | 'square' | 'hexagon' | 'dollar' | 'forint' | 'custom';
export type Polygon = VertexId[];
export type CutPolygonNode = [VertexId, VertexId, VertexId];
export type CutPolygonPair = [PolygonId, PolygonId];

export interface Plane {
  readonly point: Vec3;
  readonly normal: Vec3;
}

export interface Axis {
  readonly point: Vec3;
  readonly direction: Vec3;
}

export interface PaperSpec {
  type: PaperType;
  corners?: readonly Vec2[];
}

export interface FoldBase {
  plane: Plane;
  targetPolygonId?: PolygonId;
}

export interface ReflectionCommand extends FoldBase {
  kind: 'reflect';
}

export interface RotationCommand extends FoldBase {
  kind: 'rotate';
  angleDeg: number;
}

export interface CreaseCommand extends FoldBase {
  kind: 'crease';
}

export interface CutCommand extends FoldBase {
  kind: 'cut';
}

export type KamiCommand = ReflectionCommand | RotationCommand | CreaseCommand | CutCommand;

export interface KamiDocument {
  paper: PaperSpec;
  commands: KamiCommand[];
  metadata?: Record<string, unknown>;
}

export interface EngineState {
  vertices2d: Vec2[];
  vertices3d: Vec3[];
  polygons: Polygon[];
  border: VertexId[];
  historyPointer: number;
}

export interface InternalEngineState extends EngineState {
  paperType: PaperType;
  corners: Vec2[];
  history: KamiCommand[];
  historyStream: number[][];
  cutPolygonNodes: CutPolygonNode[];
  cutPolygonPairs: CutPolygonPair[];
  lastCutPolygons: Polygon[];
}