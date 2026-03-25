import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { App } from './App';
import {
  compareOracleQueries,
  createSampleDocument,
  formatPoint,
  parseOracleArtifactText,
  summarizeOracleDiff,
} from './inspector';
import { createEngineStateFromDocument } from '@kamijs/core';

describe('@kamijs/demo inspector', () => {
  it('renders the inspector shell', () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('KamiJS demo inspector');
    expect(markup).toContain('Replay and parity diagnostics');
    expect(markup).toContain('Folded model');
    expect(markup).toContain('Crease pattern');
  });

  it('creates a bundled sample replay with scrubbable commands', () => {
    const sample = createSampleDocument();

    expect(sample.kind).toBe('sample');
    expect(sample.document.commands).toHaveLength(3);
    expect(sample.notes[0]).toContain('Three-step');
  });

  it('summarizes oracle diffs and compares oracle queries', () => {
    const sample = createSampleDocument();
    const state = createEngineStateFromDocument(sample.document, sample.document.commands.length);
    const snapshot = {
      step: sample.document.commands.length,
      vertices2d: state.vertices2d.map((point) => [...point]),
      vertices3d: state.vertices3d.map((point) => [...point]),
      polygons: state.polygons.map((polygon) => [...polygon]),
      border: [...state.border],
      historyPointer: state.historyPointer,
    };

    expect(summarizeOracleDiff(state, snapshot)?.polygonMismatchCount).toBe(0);

    const queries = compareOracleQueries(state, {
      step: state.historyPointer,
      historyPointer: state.historyPointer,
      queries: [
        {
          point2d: [100, 200],
          polygon: 0,
          image3d: null,
        },
      ],
    });

    expect(queries).toHaveLength(1);
    expect(typeof queries[0]?.polygonMatch).toBe('boolean');
  });

  it('parses oracle snapshot payloads and formats point output', () => {
    const artifact = parseOracleArtifactText(JSON.stringify({
      source: { kind: 'file', value: 'frog.ori', generation: 2, paperType: 'Square', historySize: 1 },
      snapshots: [{ step: 0, vertices2d: [], vertices3d: [], polygons: [], border: [], historyPointer: 0 }],
    }));

    expect(artifact.kind).toBe('snapshots');
    expect(formatPoint([1.25, 2, 3])).toBe('[1.25, 2, 3]');
  });
});