# KamiJS

TypeScript monorepo scaffold for the KamiJS port of Origami Editor 3D.

## Workspace layout

- `packages/core` — placeholder `@kamijs/core` package
- `packages/ori` — placeholder `@kamijs/ori` package
- `apps/demo` — minimal Vite/React demo bootstrap
- `tools/` — scaffolding for oracle and fixture workflows

## Commands

- `corepack pnpm install`
- `corepack pnpm build`
- `corepack pnpm test`
- `corepack pnpm test:parity:canonical`
- `corepack pnpm --filter @kamijs/demo dev`

## Demo inspector

- `corepack pnpm --filter @kamijs/demo dev` launches the replay/parity inspector.
- The demo accepts local `.ori` fixtures, Kami JSON documents, and OracleHarness JSON outputs (`snapshots` or `queries`).
- For a fast smoke check inside the app, use the bundled `boat` fixture/parity button.
- To generate local oracle JSON for another fixture, run `origamieditor3d/tools/run_oracle_harness.sh --input /absolute/path/model.ori --output tools/java-oracle/snapshots/model.snapshots.json`.
- To export sampled query parity for a specific step, add `--step <n> --query2d <x> <y>` pairs to the same harness command and load the resulting JSON through the oracle picker.

## Canonical parity regression

- `corepack pnpm test:parity:canonical` runs the opt-in TS-vs-Java canonical regression suite for `frog`, `lily`, `boat`, and `masubox`.
- Set `KAMI_CANONICAL_FIXTURES_DIR=/absolute/path/to/private-fixtures` to use locally supplied `.ori` fixtures instead of the repo checkout copy.
- Set `KAMI_CANONICAL_EXAMPLES=boat,frog` to run a subset and `KAMI_PARITY_DEBUG=1` (or `corepack pnpm test:parity:canonical:debug`) for extra mismatch hints.
- The default `corepack pnpm test` suite stays fixture-agnostic; canonical parity is a separate workflow because fixture provenance may vary by environment.
