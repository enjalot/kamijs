# Fixture acquisition scaffold

This directory is reserved for local/private workflows that obtain canonical ORI fixtures without committing protected source files into the public repo.

## Canonical example workflow

The parity suite expects `.ori` files for the canonical examples:

- `frog.ori`
- `lily.ori`
- `boat.ori`
- `masubox.ori`

Recommended usage:

1. Obtain those files through a provenance-approved local/private process.
2. Store them outside the public repo, or in an ignored local directory such as `tools/java-oracle/fixtures/`.
3. Run parity with `KAMI_CANONICAL_FIXTURES_DIR=/absolute/path/to/fixtures corepack pnpm test:parity:canonical`.

Do not commit restricted fixture files or generated private snapshots back into the repository.