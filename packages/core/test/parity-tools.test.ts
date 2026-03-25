import { describe, expect, it } from 'vitest';

import {
  DEFAULT_CANONICAL_EXAMPLES,
  formatParityFailure,
  getCanonicalExamples,
  type ParityContext,
} from './parity-tools';

describe('parity regression helpers', () => {
  it('defaults to the canonical example list when no override is provided', () => {
    expect(getCanonicalExamples(undefined)).toEqual([...DEFAULT_CANONICAL_EXAMPLES]);
    expect(getCanonicalExamples('')).toEqual([...DEFAULT_CANONICAL_EXAMPLES]);
  });

  it('parses and de-duplicates comma-separated canonical example overrides', () => {
    expect(getCanonicalExamples(' boat, frog,boat , lily ')).toEqual(['boat', 'frog', 'lily']);
  });

  it('formats actionable mismatch diagnostics with path and provenance context', () => {
    const context: ParityContext = {
      exampleName: 'frog',
      fixturePath: '/tmp/frog.ori',
      provenance: 'local-fixtures-dir',
      section: 'snapshot',
      step: 7,
    };

    const message = formatParityFailure(context, 'border[2]', 4, 9, 'Coordinate delta 5 exceeds tolerance.');

    expect(message).toContain('Canonical parity mismatch for frog.');
    expect(message).toContain('Step: 7');
    expect(message).toContain('Path: border[2]');
    expect(message).toContain('Provenance: local-fixtures-dir');
    expect(message).toContain('Coordinate delta 5 exceeds tolerance.');
  });
});