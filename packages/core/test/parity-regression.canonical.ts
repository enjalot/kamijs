import { beforeAll, describe, it } from 'vitest';

import { ensureOracleHarnessCompiled, getCanonicalExamples, runCanonicalParity } from './parity-tools';

const canonicalExamples = getCanonicalExamples();

describe('canonical TS-vs-Java parity regression', () => {
  beforeAll(() => {
    ensureOracleHarnessCompiled();
  });

  for (const exampleName of canonicalExamples) {
    it(
      `matches Java snapshots and sampled queries for ${exampleName}`,
      async () => {
        await runCanonicalParity(exampleName);
      },
      120_000,
    );
  }
});