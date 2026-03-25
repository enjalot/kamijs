# Java oracle parity workflow

The canonical parity runner feeds the same local `.ori` fixture into both:

- the TypeScript engine via `@kamijs/ori` + `@kamijs/core`
- the Java oracle via `origamieditor3d.origami.OracleHarness --input <fixture>`

This keeps provenance handling explicit and avoids relying on bundled example names when developers need to supply local/private fixtures.

## Entry points

- `corepack pnpm test:parity:canonical`
- `KAMI_CANONICAL_FIXTURES_DIR=/absolute/path/to/fixtures corepack pnpm test:parity:canonical`
- `KAMI_CANONICAL_EXAMPLES=boat,frog corepack pnpm test:parity:canonical`
- `corepack pnpm test:parity:canonical:debug`

## Behavior

- strict per-step snapshot comparison is the default
- sampled `findPolygonContaining` / `find3dImageOf` parity runs at each step using polygon centroids
- failures stop at the first difference and report the example, step, path, fixture, and provenance
- debug mode adds relaxed hints (for example cyclic-sequence matches) without changing pass/fail rules

`tools/java-oracle/fixtures/` and `tools/java-oracle/snapshots/` are ignored so local restricted assets and derived artifacts stay untracked.