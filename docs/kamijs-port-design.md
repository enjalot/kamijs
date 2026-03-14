# KamiJS: TypeScript Port Design for Origami Editor 3D

## Document purpose

This document is a build plan for porting the **core rigid-origami engine** of Origami Editor 3D into a modern TypeScript codebase named **KamiJS**. It is written for a skilled developer who will have access to the original Java sources and who needs enough architectural guidance to move quickly without reverse-engineering the entire application from scratch.

The goal is not to recreate the old Swing desktop app. The goal is to extract and modernize the valuable parts:

- a deterministic **TypeScript core engine** for rigid origami operations
- a separate **file-format module** that can import `.ori` files and expose a readable JSON document format
- a small **demo app** for early visual inspection of engine output
- a validation strategy that uses the original Java code as an **oracle** for geometry and topology parity

The intended published packages are:

- `@kamijs/core`
- `@kamijs/ori`

The demo app is not published as part of those packages.

---

## Executive summary

Origami Editor 3D is best understood as a **geometry and topology engine with history replay**, not as a cloth simulation or force-based paper simulator.

Its core model is:

- a set of **3D vertices** in folded space
- a parallel set of **2D vertices** in unfolded paper space, with the same indices as the 3D vertices
- a list of **convex polygon faces**, each stored as indices into both vertex arrays
- a list of **fold/cut commands** that can be replayed from the initial sheet

That is good news for a JavaScript port. The hard part is not physics. The hard part is stable and repeatable:

- polygon splitting
- maintaining 2D/3D correspondence
- partial folds based on selection
- cut/rejoin bookkeeping
- deterministic replay and undo/redo

The Java code already contains the real hard work. The TypeScript port should deliberately preserve the engine semantics, data invariants, and replay model before it tries to “improve” anything.

---

## Non-negotiable design principles

1. **Port the engine, not the UI.**
   The Swing UI is legacy scaffolding. The geometry/topology engine is the asset.

2. **Preserve the Java model shape first.**
   Keep the same conceptual objects and invariants in the first working port.

3. **Use the Java engine as an oracle.**
   Every major fold operation should be validated against Java snapshots.

4. **Start from Gen2 behavior, not Gen1.**
   `OrigamiGen2` exists specifically to patch a topology bug in `cutPolygon`. Gen2 should be treated as the canonical behavior.

5. **Keep the core headless and renderer-agnostic.**
   No Three.js vectors, no DOM types, no React in `@kamijs/core`.

6. **Be deterministic.**
   Replay and snapshots must be reproducible across runs.

7. **Do not throw away “weird” Java behavior too early.**
   Some tolerances and bookkeeping decisions may look awkward but are part of stability. Copy first, refine later behind feature flags.

---

## Important findings from the Java codebase

### 1) This is a rigid-origami engine, not a deformable simulation

The engine models an origami as a mapping from **2D paper space to 3D folded space** where each polygonal region is transformed isometrically. The application performs rigid reflections, rotations, and cuts. There is no cloth solver, spring network, finite element model, or continuous physical relaxation.

Implication for KamiJS:

- do not frame this as “simulation” in the physics sense
- frame it as **piecewise-rigid geometric transformation of a polygonal sheet**
- a fast deterministic computational geometry core is the correct architecture

### 2) The core model is indexed by shared 2D/3D vertex identity

The Java `Origami` interface exposes:

- `getVertices()` → 3D vertices
- `getVertices2d()` → 2D preimages of those same vertices
- `getPolygons()` → lists of vertex indices

The same vertex index refers to both:

- a point in folded 3D space
- the corresponding point in unfolded paper space

Implication:

- KamiJS should preserve this exact indexing model
- do not duplicate topology between 2D and 3D structures
- keep a single vertex identity with parallel coordinates

### 3) Faces are convex polygons in counter-clockwise order

The interface and reset behavior assume convex faces with CCW winding.

Implication:

- use convex polygon assumptions throughout the engine
- include explicit invariant checks in debug builds
- treat any future non-convex support as out of scope

### 4) History is the real source of truth

An ORI file is not just a final mesh. It stores the **chain of folds/cuts**. The engine supports reset + replay, and undo/redo works by moving a history pointer and re-executing from the beginning.

Implication:

- store command history as a first-class artifact
- make state snapshots derivable from replay
- do not design around mutable final-mesh-only editing in v1

### 5) `crease` is essentially a zero-angle rotation fold

In the Java `FoldingAction.execute`, a crease invokes `internalRotationFold(..., 0)`.

Implication:

- the crease is not a separate topological primitive
- it exists primarily as a history/UI/document construct
- preserve that semantic mapping in the port

### 6) Undo/redo semantics intentionally skip crease-only steps

The Java undo/redo logic advances or rewinds past crease records in some cases.

Implication:

- port these semantics intentionally
- document them in tests
- do not simplify history behavior without checking parity impact

### 7) Gen2 fixes a real split bug

`OrigamiGen2` overrides `cutPolygon` to prevent adjacent polygons from overlapping in paper space and tearing apart in origami space.

Implication:

- port the Gen2 `cutPolygon` algorithm first
- treat Gen1 as historical context only
- make parity tests target Gen2 behavior

### 8) The engine keeps unused vertices

The code and docs show that cuts remove polygons but may leave vertices present. This also shows up in scripting notes.

Implication:

- do not garbage-collect unused vertices in parity mode
- keep exact indexing stable
- add optional compaction later, only as a non-default transform

### 9) ORI command blocks are lossy for plane representation

The Java engine compresses a plane into a 16-byte command block using an origin/hemisphere encoding and fixed-point-ish components. Importing ORI means replaying an already quantized command stream.

Implication:

- JSON should keep **full precision** when available
- ORI import must preserve the decoded command semantics
- if a command originated from ORI, consider storing the original raw 16-byte block alongside the decoded form

### 10) The border is explicitly tracked

`border` is a real engine field and is updated during cuts when intersections land on boundary edges.

Implication:

- the border cycle is not derived incidentally; it must be preserved and validated
- border behavior should be part of regression testing

### 11) `find3dImageOf` matters more than it first appears

The Java engine includes `findPolygonContaining(point2d)` and `find3dImageOf(point2d)`. These methods bridge crease-pattern interaction and 3D selection.

Implication:

- these are core engine features, not UI sugar
- they are required for selection mode, demo inspection, and script-like plane construction from paper-space points

### 12) Some numeric tolerances are surprisingly large

For example, `Geometry.isPointOnPlane` uses a tolerance that is broad enough to matter behaviorally.

Implication:

- do not “clean up” tolerances during the parity phase
- centralize tolerances into a policy object in TS
- keep a `javaParity` tolerance profile as the default during porting

---

## Scope

## In scope for v1

- headless rigid-origami engine
- square, A4, hexagon, dollar, forint, custom paper initialization
- reflection fold
- rotation fold
- crease
- cut / mutilation
- selection-restricted variants
- reset / replay / undo / redo
- 2D ↔ 3D mapping methods
- ORI import
- JSON document format
- early demo app for viewing and step inspection
- parity validation against Java using fixture examples

## Explicitly out of scope for v1

- porting Swing UI
- PDF export
- GIF export
- JAR export
- OpenCTM export
- texture export
- scripting language port
- performance optimization beyond “good enough for examples and moderate models”
- alternative engine semantics
- mesh simplification / compaction
- full clean-room redesign of the math core

## Nice-to-have after parity

- OrigamiScript parser or command adapter
- ORI export
- step diagram generation
- richer geometry queries
- worker-thread replay
- WebAssembly oracle path

---

## Licensing and provenance

This needs to be handled up front, not after the code is written.

### Code license

The Java repository is GPL-3.0. If the TypeScript port is a derivative port of the implementation, the conservative assumption is that `@kamijs/core` and `@kamijs/ori` should also be released under **GPL-3.0-or-later** unless separate permission is obtained.

**Recommendation:** assume GPL-3.0-or-later for the public npm packages unless counsel says otherwise.

### Example model files

The repository README explicitly notes that some bundled example models are copyrighted works used for demonstration/education.

This matters because the requested validation set includes:

- frog
- lily
- boat
- masubox

Do **not** blindly redistribute those files inside a public repo until provenance is confirmed.

**Safer approach:**

- keep fixture acquisition in a private script or local developer step
- store hashes and expected snapshots publicly
- store the actual example `.ori` files only where redistribution is permitted

---

## Proposed repository layout

Use a monorepo.

```text
kamijs/
  package.json
  pnpm-workspace.yaml
  tsconfig.base.json
  turbo.json
  .github/
  packages/
    core/
      package.json
      src/
      test/
      README.md
    ori/
      package.json
      src/
      test/
      README.md
  apps/
    demo/
      package.json
      src/
      public/
  tools/
    java-oracle/
      README.md
      scripts/
      fixtures/
      snapshots/
    fixture-acquisition/
      README.md
      scripts/
  docs/
    kamijs-port-design.md
```

### Package responsibilities

#### `@kamijs/core`

Owns:

- geometry primitives
- origami document state
- topology mutation
- fold/cut execution
- replay/history
- queries like `findPolygonContaining` and `find3dImageOf`

Must not depend on:

- browser APIs
- React
- Three.js
- file system APIs

#### `@kamijs/ori`

Owns:

- ORI decode
- JSON document encode/decode
- import adapters from ORI → core document
- optional later ORI encode

May depend on:

- `@kamijs/core`

Should not own:

- geometry execution logic

#### `apps/demo`

Owns:

- visual inspection UI
- side-by-side folded model and crease pattern
- scrub through history
- load fixture files
- compare JS result and oracle snapshots

---

## Package-level API design

## `@kamijs/core` public API

Favor plain objects and readonly arrays over classes where possible.

```ts
export type Vec2 = readonly [number, number]
export type Vec3 = readonly [number, number, number]

export type VertexId = number
export type PolygonId = number

export type PaperType = 'a4' | 'square' | 'hexagon' | 'dollar' | 'forint' | 'custom'

export interface VertexRecord {
  id: VertexId
  p2: Vec2
  p3: Vec3
}

export interface PolygonRecord {
  id: PolygonId
  vertices: VertexId[]
}

export interface Plane {
  point: Vec3
  normal: Vec3
}

export interface FoldBase {
  plane: Plane
  targetPolygonId?: PolygonId
}

export interface ReflectionCommand extends FoldBase {
  kind: 'reflect'
}

export interface RotationCommand extends FoldBase {
  kind: 'rotate'
  angleDeg: number
}

export interface CreaseCommand extends FoldBase {
  kind: 'crease'
}

export interface CutCommand extends FoldBase {
  kind: 'cut'
}

export type KamiCommand =
  | ReflectionCommand
  | RotationCommand
  | CreaseCommand
  | CutCommand

export interface PaperSpec {
  type: PaperType
  corners?: Vec2[]
}

export interface KamiDocument {
  paper: PaperSpec
  commands: KamiCommand[]
  metadata?: Record<string, unknown>
}

export interface EngineState {
  vertices2d: Vec2[]
  vertices3d: Vec3[]
  polygons: VertexId[][]
  border: VertexId[]
  historyPointer: number
}
```

### Core engine entry points

```ts
export interface KamiEngine {
  reset(): void
  executeAll(): void
  executeRange(start: number, steps: number): void
  undo(steps?: number): void
  redo(steps?: number): void
  redoAll(): void

  reflect(plane: Plane, targetPolygonId?: PolygonId): void
  rotate(plane: Plane, angleDeg: number, targetPolygonId?: PolygonId): void
  crease(plane: Plane): void
  cut(plane: Plane, targetPolygonId?: PolygonId): void

  findPolygonContaining(point2d: Vec2): PolygonId | null
  find3dImageOf(point2d: Vec2): Vec3 | null

  getState(): EngineState
  getDocument(): KamiDocument
  clone(): KamiEngine
}
```

### Public behavior rule

The public API should be **document-oriented**, but the engine may internally remain close to the Java mutation model.

That means:

- public consumers work with documents and engine instances
- internal implementation may still use mutable arrays for speed and parity

---

## Internal module design for `@kamijs/core`

```text
packages/core/src/
  index.ts
  types.ts
  constants.ts
  tolerances.ts
  geometry/
    vec.ts
    plane.ts
    polygon.ts
    convexity.ts
    queries.ts
  model/
    paper.ts
    state.ts
    invariants.ts
    clone.ts
  history/
    commands.ts
    replay.ts
    undoRedo.ts
  engine/
    KamiEngineImpl.ts
    folds.ts
    selection.ts
    cutPolygon.gen2.ts
    border.ts
    mapping.ts
  debug/
    validateState.ts
    hashState.ts
```

### `geometry/*`

Direct ports of math helpers from `Geometry.java`.

Must include:

- scalar product
- cross product
- vector diff / sum
- normalization
- line-plane intersection
- reflection
- Rodrigues-style rotation
- CCW winding order for 2D point lists
- convexity checks
- point-inside-polygon
- point-segment distance
- plane-between-points checks
- point-on-plane checks with centralized tolerance policy

### `model/*`

Owns canonical state representation and initialization.

Must preserve Java invariants:

- `vertices2d.length === vertices3d.length`
- polygon indices refer into both arrays
- polygon vertex order remains CCW
- unused vertices are allowed
- `border` is explicit state

### `history/*`

Owns:

- normalized command model
- replay semantics
- crease-skipping undo/redo parity

### `engine/folds.ts`

Owns execution of:

- reflection
- rotation
- crease
- cut

This module should mirror Java method structure enough to make code comparison easy:

- `internalReflectionFold`
- `internalRotationFold`
- `internalMutilation`
- `shrink`
- `cutPolygon`

### `engine/selection.ts`

Owns:

- `polygonSelect`
- flood or region-selection logic through split topology
- selection-restricted fold/cut execution

This is an area where the developer should intentionally compare against Java source rather than redesign.

### `engine/cutPolygon.gen2.ts`

This should be treated as the most critical topology module.

Its design should explicitly preserve the Gen2 mechanics:

- split a convex polygon into two new convex polygons when a plane cuts it
- reuse previously created cut nodes when the same original edge is revisited
- create new 3D intersection vertex via line-plane intersection
- create matching 2D vertex via edge interpolation in paper space
- update `cutpolygon_nodes`
- update `cutpolygon_pairs`
- preserve `last_cut_polygons`
- update `border` if the cut crosses a border edge

### `engine/mapping.ts`

Owns:

- `findPolygonContaining(point2d)`
- `find3dImageOf(point2d)`

Port this carefully because it powers selection mode and plane construction from paper-space points.

---

## Exact state model to preserve from Java

The first TS implementation should preserve the Java mental model almost literally.

```ts
interface InternalState {
  vertices3d: Vec3[]
  vertices2d: Vec2[]
  polygons: VertexId[][]
  border: VertexId[]

  history: InternalAction[]
  historyStream?: RawOriCommandBlock[]
  historyPointer: number

  paperType: PaperType
  corners: Vec2[]

  cutpolygonNodes: [VertexId, VertexId, VertexId][]
  cutpolygonPairs: [PolygonId, PolygonId][]
  lastCutPolygons: VertexId[][]
}
```

### Why preserve this shape

Because the Java implementation depends on temporary topology bookkeeping during a fold/cut sequence. A cleaner-looking graph model may be attractive, but it is the wrong first move if parity is the priority.

---

## Paper initialization behavior

Port the Java presets exactly.

### Preset shapes

- `a4` → rectangle `(0,0)`, `(424.3,0)`, `(424.3,300)`, `(0,300)`
- `square` → `(0,0)`, `(400,0)`, `(400,400)`, `(0,400)`
- `hexagon` → six-point regular-ish preset as in Java reset
- `dollar` → `(0,0)`, `(400,0)`, `(400,170)`, `(0,170)`
- `forint` → `(0,0)`, `(400,0)`, `(400,181.82)`, `(0,181.82)`
- `custom` → corners supplied by caller, ordered by CCW winding

### Reset behavior

On reset:

- `vertices3d` starts flat on `z=0`
- `vertices2d` mirrors initial 2D coordinates
- `polygons` contains exactly one polygon referencing all initial vertices
- `border` is initialized to that polygon

Do not reinterpret or normalize the sheet coordinates in v1.

---

## Fold semantics to preserve

## Reflection fold

### Global reflection

1. Shrink empty polygons.
2. Reset temporary cut bookkeeping.
3. Split every non-degenerate polygon by the fold plane.
4. Determine which side of the plane to reflect.
5. Reflect all vertices in that half-space across the plane.

### Partial reflection

1. Determine selected region from `polygonSelect`.
2. Reflect vertices belonging to selected polygons.
3. Reunite or discard temporary split polygons outside the selection.
4. Shrink while preserving the selected polygon index behavior.

## Rotation fold

### Global rotation

1. Shrink and split all polygons against the plane.
2. Determine the fold line by finding vertices that lie on the plane.
3. Verify a non-degenerate collinear fold axis.
4. Rotate only the vertices on the chosen half-space around that axis.

### Partial rotation

Same structure, but only selected polygons participate.

### Important note

The axis derivation depends on the post-cut topology. Port this exactly before attempting any “nicer” fold-axis formulation.

## Crease

A crease is a zero-angle rotation fold. It changes topology where needed but not final geometry.

## Cut / mutilation

### Global cut

1. Shrink and split polygons against the cut plane.
2. Remove polygons on the side pointed to by the plane normal.

### Partial cut

1. Determine selected region.
2. Delete only selected polygons that lie on the chosen side.
3. Reconcile temporary split bookkeeping outside the selection.

---

## Selection model

Selection mode is central, not optional.

User-facing behavior in the original app is:

- the user clicks a point in the crease pattern
- the engine identifies which paper-space region contains that point
- the next fold/cut is restricted to that region bounded by the fold line

### Engine requirements

Implement and expose:

- `findPolygonContaining(point2d)`
- `polygonSelect(plane, polygonIndex)`

### Porting guidance

Do not invent a new general graph traversal until you have read the Java `polygonSelect` implementation closely.

The right first implementation is:

- preserve the Java logic and its assumptions
- port it into a testable standalone TS module
- validate it heavily with partial-fold examples

This is one of the easiest parts to get “almost right” and still break real models.

---

## 2D ↔ 3D mapping

The engine must expose robust mapping from paper-space points to folded-space points.

### `findPolygonContaining(point2d)`

The Java implementation:

- finds the closest segment in paper space
- finds up to two polygons sharing that segment
- determines which polygon contains the point

### `find3dImageOf(point2d)`

The Java implementation then:

- selects the containing polygon
- picks two non-collinear basis directions in 3D and their matching 2D directions
- solves for local coordinates in the 2D polygon basis
- maps that point into 3D using the corresponding 3D basis

### Why this matters

This is required for:

- crease-pattern selection
- script parameters like `plane` with 2D points
- demo inspection tools
- debugging topology mismatches

Treat this as a core feature, not a helper.

---

## ORI format design for `@kamijs/ori`

## Responsibilities

- read `.ori` files
- decode compressed bytes
- parse header and command stream
- return a `KamiDocument`
- preserve imported raw command blocks when useful for parity
- read and write a JSON representation used by KamiJS

## ORI facts from the Java implementation

The Java IO layer indicates:

- file magic is `OE3D`
- version 2 and version 3 exist
- version 3 may contain payloads such as paper color
- custom paper corners are stored as float32 pairs
- command blocks are 16 bytes each
- EOF marker is `0x0A454F46`
- the file is LZW-compressed

## v1 recommendation

Support:

- ORI **import** for v2 and v3
- JSON **read/write**

Do **not** spend time on ORI export until the engine has parity.

## Public API

```ts
export interface OriImportOptions {
  preserveRawBlocks?: boolean
}

export interface OriImportResult {
  document: KamiDocument
  metadata: {
    version: 2 | 3
    paperColor?: [number, number, number]
    rawBlocks?: Uint8Array[]
  }
}

export function importOri(bytes: Uint8Array, options?: OriImportOptions): OriImportResult
export function parseKamiJson(json: string): KamiDocument
export function serializeKamiJson(doc: KamiDocument, pretty?: boolean): string
```

---

## Proposed Kami JSON format

The JSON format should be readable, stable, and lossless relative to KamiJS semantics.

### Example

```json
{
  "schemaVersion": 1,
  "paper": {
    "type": "square"
  },
  "metadata": {
    "name": "boat",
    "import": {
      "source": "ori",
      "oriVersion": 3,
      "paperColor": [0, 0, 255]
    }
  },
  "commands": [
    {
      "kind": "rotate",
      "plane": {
        "point": [62.15, 0, 0],
        "normal": [-1, 0, 0]
      },
      "angleDeg": 180,
      "rawOriBlock": "base64:..."
    }
  ]
}
```

### JSON design rules

1. Use explicit 3D plane points and normals.
2. Preserve sign and full numeric precision.
3. Use `targetPolygonId` only when partial operations exist in the source.
4. Optionally keep `rawOriBlock` for imported ORI commands.
5. Keep metadata separate from engine semantics.

### Why store `rawOriBlock`

Because ORI plane encoding is lossy. Storing the raw block allows:

- exact round-trip debug visibility
- parity diagnostics
- future ORI export work

---

## Java oracle strategy

This is the most important part of the port plan.

The goal is to **use the existing Java engine to validate the TypeScript engine continuously**.

## Oracle deliverable

Create a small Java harness that:

- loads an ORI or script-derived model
- replays the model step-by-step
- emits structured JSON snapshots after each step

### Snapshot format

```json
{
  "step": 12,
  "vertices2d": [[0,0],[400,0]],
  "vertices3d": [[0,0,0],[400,0,0]],
  "polygons": [[0,1,2,3]],
  "border": [0,1,2,3],
  "historyPointer": 12,
  "counts": {
    "vertices": 18,
    "polygons": 9
  }
}
```

### Validation modes

#### 1) Snapshot parity

Compare JS vs Java for:

- vertex count
- polygon count
- border sequence
- per-vertex positions within tolerance
- polygon index membership and order

#### 2) Query parity

For sampled points, compare:

- `findPolygonContaining`
- `find3dImageOf`

#### 3) Replay parity

Compare state after:

- each step
- undo/redo sequences
- replay from imported JSON

## Canonical fixture set

Use these requested examples:

- frog
- lily
- boat
- masubox

### Fixture policy

Because example redistribution may be restricted, structure fixtures as:

- `tools/fixture-acquisition` downloads or copies them locally
- public repo stores only derived snapshots/hashes if needed
- CI either uses private fixture storage or skips protected fixtures in public runs

## State comparison policy

Implement two diff levels:

### Strict diff

- exact polygon indices and ordering
- exact border ordering
- tight coordinate tolerance

### Relaxed geometric diff

- equivalent polygons under cyclic rotation
- coordinate tolerance suited for ORI-imported quantized planes

Use strict diff for parity development. Use relaxed diff only when diagnosing.

---

## Testing strategy

## Unit tests

### Geometry

- vector math
- line-plane intersection
- reflection
- rotation around axis
- point-in-polygon
- point-segment distance
- convexity checks
- CCW ordering

### Paper initialization

- preset shapes
- custom corners order normalization
- convexity rejection

### History semantics

- add command
- reset + replay
- crease behavior
- undo/redo skipping crease-only steps

## Topology tests

- split polygon once
- split same edge across adjacent polygons
- border update on cut
- no duplicate cut nodes for same edge pair
- empty polygon shrink behavior
- partial fold rejoin behavior

## Oracle regression tests

For each fixture and each step:

- compare counts
- compare all vertices
- compare all polygons
- compare border
- compare sampled query outputs

## Property-style tests

- replaying the same document twice yields same hash
- reset + executeAll equals incremental execution
- cloning preserves state
- every polygon references valid vertex indices
- every polygon remains convex in paper space
- `vertices2d.length === vertices3d.length`

## Visual regression support

The demo app should make it easy to inspect:

- 3D folded result
- crease pattern
- selected polygon/region
- current command
- numeric diff if oracle snapshot loaded

---

## Demo app design

The demo app should be built early, but it must remain a consumer of the packages, not part of them.

## Stack recommendation

- Vite
- React
- Three.js for 3D view
- SVG for crease pattern
- Zustand or simple reducer for view state

## Must-have features

1. Load JSON document.
2. Load ORI file via `@kamijs/ori`.
3. Render folded model in 3D.
4. Render crease pattern side-by-side.
5. Step slider across history.
6. Show current command.
7. Click in crease pattern and display `find3dImageOf` result.
8. Optional oracle overlay/diff view.

## Nice-to-have features

- highlight selected region for partial folds
- show polygon IDs on hover
- show border cycle
- export current snapshot to JSON

## Renderer boundary rule

The demo app must receive **plain engine state** and build render meshes from it. The core must not contain rendering code.

---

## Numeric policy

Use JavaScript `number` everywhere in v1.

### Why

- Java uses double heavily for runtime geometry
- JS number is double precision
- parity is easier with one numeric representation

### Tolerance design

Create a centralized tolerance profile.

```ts
export interface ToleranceProfile {
  pointOnPlane: number
  sideOfPlane: number
  polygonContainment: number
  coordinateDiff: number
}
```

Provide:

- `javaParityTolerance`
- `strictTolerance`

### Important rule

Do not spread literal epsilons throughout the port. Centralize them so parity tuning is controlled and reviewable.

---

## Performance guidance

Do not optimize too early. The priority is correct replay.

### Good enough for v1

- mutable arrays internally
- full replay on undo/redo
- full state recompute for step scrubbing

### Future optimization points

- memoized step snapshots
- structural sharing for history
- worker-thread replay for large models
- typed arrays for rendering transfer

### Anti-goal for v1

Do not replace the indexed polygon model with a half-edge mesh during the parity phase.

---

## Migration strategy from Java to TypeScript

## Phase 0: repo and legal setup

Deliverables:

- monorepo scaffold
- package names and build config
- license decision documented
- fixture provenance plan documented

Exit criteria:

- repo builds
- package publishing dry-run works

## Phase 1: file import and fixture acquisition

Deliverables:

- ORI importer skeleton
- Kami JSON schema
- fixture acquisition workflow
- Java oracle harness skeleton

Exit criteria:

- can import boat ORI to JSON document
- can emit Java snapshot JSON for the same source file

## Phase 2: geometry primitives and reset model

Deliverables:

- core geometry module
- paper presets
- state invariants
- clone/reset/replay scaffolding

Exit criteria:

- empty-sheet parity with Java for all paper presets

## Phase 3: command history and replay

Deliverables:

- command model
- replay engine
- undo/redo semantics

Exit criteria:

- history pointer behavior matches Java on small synthetic cases

## Phase 4: Gen2 cut and global folds

Deliverables:

- `cutPolygon.gen2.ts`
- global reflection
- global rotation
- global cut
- crease

Exit criteria:

- boat step parity begins passing or nearly passing

## Phase 5: selection and partial operations

Deliverables:

- `polygonSelect`
- partial reflect/rotate/cut
- 2D ↔ 3D mapping

Exit criteria:

- masubox and frog partial-fold cases validate step-by-step

## Phase 6: demo app

Deliverables:

- side-by-side viewer
- step slider
- fixture loader
- diff panel

Exit criteria:

- developer can visually inspect all four canonical fixtures

## Phase 7: polish and publish

Deliverables:

- README docs
- examples
- API cleanup
- npm publishing

Exit criteria:

- `@kamijs/core` and `@kamijs/ori` publishable

---

## Recommended implementation order inside the engine

1. `Geometry.java` → `geometry/*`
2. paper preset `reset()` behavior
3. state invariants and debug validator
4. history model and replay pointer
5. `commandBlock`/ORI decode understanding in `@kamijs/ori`
6. `OrigamiGen2.cutPolygon`
7. global reflection
8. global rotation
9. crease
10. global cut
11. `findPolygonContaining`
12. `find3dImageOf`
13. `polygonSelect`
14. partial reflection
15. partial rotation
16. partial cut
17. demo app

The order matters. `cutPolygon` is the foundation for most non-trivial behavior.

---

## Invariants to assert in debug mode

Run these after every command in dev/test builds.

1. `vertices2d.length === vertices3d.length`
2. all polygon vertex indices are in bounds
3. polygon vertex arrays contain no immediate duplicates
4. non-empty polygons are convex in paper space
5. border indices are in bounds
6. every border edge corresponds to an existing edge in some polygon or is otherwise explainable by Java parity behavior
7. `historyPointer <= history.length`
8. `find3dImageOf(vertices2d[i])` is near `vertices3d[i]` for sampled active vertices

Add a `validateState(state)` helper and use it aggressively.

---

## Design choices for the JSON document format

## Choice: document stores commands, not snapshots

Reason:

- aligns with Java/ORI mental model
- simpler source control diffs
- preserves instructional sequence
- lets the demo scrub naturally

## Choice: engine state is derived, not serialized by default

Reason:

- avoids stale caches
- avoids locking in internal topology encodings too early

## Choice: imported ORI data may include raw blocks

Reason:

- helps debugging quantization issues
- helps future ORI export work

---

## Publishing design

## `@kamijs/core`

### Build

- TypeScript
- ESM + CJS dual output
- declaration maps
- source maps

### Exports

```json
{
  "name": "@kamijs/core",
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "require": "./dist/index.cjs"
    }
  }
}
```

## `@kamijs/ori`

Same pattern. Keep it thin.

## Versioning

Use independent package versions only if release cadence differs. Otherwise keep them synchronized initially.

---

## Risks and mitigations

## Risk: topology almost matches but diverges after several steps

This is the most likely failure mode.

Mitigation:

- compare per-step snapshots, not just final outputs
- inspect first divergence, not final failure
- keep demo app step scrubber available early

## Risk: developer “improves” the math too early

Mitigation:

- parity-first rule
- keep Java-linked comments at ported methods
- require oracle tests for any algorithm rewrite

## Risk: example file redistribution problems

Mitigation:

- separate acquisition from public storage
- keep hashes and derived snapshots public, raw files private if needed

## Risk: ORI import creates command semantics that differ from hand-authored JSON

Mitigation:

- store origin metadata
- optionally keep raw command blocks
- write tests for ORI-imported replay vs JSON-authored replay

## Risk: tolerance mismatches create phantom topology differences

Mitigation:

- central tolerance profiles
- diff tooling that highlights first differing edge/vertex

---

## Concrete acceptance criteria

The port is successful when all of the following are true:

1. `@kamijs/core` can initialize all supported paper types.
2. `@kamijs/core` supports reflect, rotate, crease, and cut in both global and partial forms.
3. `@kamijs/ori` can import ORI v2/v3 files into Kami JSON.
4. The Java oracle and TypeScript engine produce matching step snapshots for:
   - frog
   - lily
   - boat
   - masubox
5. The demo app can visually inspect those examples with step scrubbing.
6. Undo/redo behavior matches Java on regression tests.
7. `findPolygonContaining` and `find3dImageOf` match Java on sampled points.
8. The packages build cleanly and are ready to publish under `@kamijs`.

---

## Recommended first sprint

A realistic first sprint should aim at this and nothing more:

- scaffold monorepo
- add `@kamijs/core` and `@kamijs/ori`
- port geometry helpers
- port paper presets and reset behavior
- write state invariant validator
- build Java oracle harness that emits snapshots
- import one ORI file (boat) and inspect metadata + raw commands
- stand up minimal demo app that can render a flat sheet and a replay slider stub

This gives immediate proof that the repo structure is right and that parity work can start from a solid base.

---

## Final recommendation

The biggest mistake would be treating this like a fresh design problem. It is not. The Java code already solved the hard parts, especially the topology bookkeeping around cuts and partial folds.

So the right strategy is:

- port the engine semantics closely
- isolate them in a clean TypeScript package
- use the Java implementation as a permanent validation oracle until parity is achieved
- only then start making the engine more elegant

That path gets you a modern, publishable, browser-friendly origami engine while preserving the stability earned by the original codebase.
