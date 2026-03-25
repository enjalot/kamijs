export interface ToleranceProfile {
  readonly pointOnPlane: number;
  readonly sideOfPlane: number;
  readonly polygonContainment: number;
  readonly pointSegmentDegenerate: number;
  readonly coordinateDiff: number;
}

export const javaParityTolerance: ToleranceProfile = {
  pointOnPlane: 1,
  sideOfPlane: 1e-8,
  polygonContainment: 1e-8,
  pointSegmentDegenerate: 1e-8,
  coordinateDiff: 1e-8,
};

export const strictTolerance: ToleranceProfile = {
  pointOnPlane: 1e-9,
  sideOfPlane: 1e-9,
  polygonContainment: 1e-9,
  pointSegmentDegenerate: 1e-12,
  coordinateDiff: 1e-9,
};

export const defaultToleranceProfile = javaParityTolerance;