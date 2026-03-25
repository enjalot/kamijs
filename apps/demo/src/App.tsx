import type { ChangeEvent, CSSProperties, MouseEvent } from 'react';
import { useMemo, useState } from 'react';

import type { InternalEngineState } from '@kamijs/core';

import {
  BUNDLED_BOAT_FIXTURE_URL,
  BUNDLED_BOAT_ORACLE_URL,
  buildStateForStep,
  clampStep,
  compareOracleQueries,
  createSampleDocument,
  describeCommand,
  formatPoint,
  getSnapshotForStep,
  inspectPoint,
  loadBundledOri,
  loadDocumentFromFile,
  loadOracleArtifactFromFile,
  loadOracleArtifactFromUrl,
  project3d,
  summarizeOracleDiff,
  type DemoDocumentSource,
  type OracleQueryComparison,
  type OracleQueryPayload,
  type OracleSnapshot,
  type OracleSnapshotPayload,
  type RenderableState,
} from './inspector';

type ViewMode = 'paper' | 'folded';

const initialDocument = createSampleDocument();
const panelStyle: CSSProperties = {
  background: '#fff',
  border: '1px solid #d7d9df',
  borderRadius: 16,
  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
  padding: 16,
};

function colorForPolygon(index: number): string {
  return `hsl(${(index * 57) % 360} 70% 78%)`;
}

function getPolygonPoints(state: RenderableState | OracleSnapshot, polygon: readonly number[], mode: ViewMode) {
  return polygon.map((vertexId) => {
    const sourcePoint = mode === 'paper' ? state.vertices2d[vertexId] : project3d(state.vertices3d[vertexId] ?? []);
    return sourcePoint ?? [0, 0];
  });
}

function buildViewBox(points: ReadonlyArray<readonly number[]>): string {
  if (points.length === 0) {
    return '-24 -24 448 448';
  }

  const xs = points.map((point) => point[0] ?? 0);
  const ys = points.map((point) => point[1] ?? 0);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  const padding = Math.max(width, height) * 0.12 + 12;
  return `${minX - padding} ${minY - padding} ${width + (padding * 2)} ${height + (padding * 2)}`;
}

function renderPoints(renderable: RenderableState | OracleSnapshot, mode: ViewMode) {
  const base = mode === 'paper'
    ? renderable.vertices2d
    : renderable.vertices3d.map((point) => project3d(point));
  return base.map((point) => [point[0] ?? 0, point[1] ?? 0] as const);
}

function describeDiff(summary: ReturnType<typeof summarizeOracleDiff>) {
  if (summary === null) {
    return 'No oracle snapshot loaded.';
  }

  return [
    summary.historyPointerMatch ? 'history pointer ✓' : 'history pointer mismatch',
    summary.borderMatch ? 'border ✓' : 'border mismatch',
    `${summary.polygonMismatchCount} polygon mismatches`,
    `${summary.vertex2dMismatchCount} paper-vertex mismatches (max Δ ${summary.maxVertex2dDelta.toExponential(2)})`,
    `${summary.vertex3dMismatchCount} folded-vertex mismatches (max Δ ${summary.maxVertex3dDelta.toExponential(2)})`,
  ].join(' · ');
}

function readSvgPoint(event: MouseEvent<SVGSVGElement>): readonly [number, number] {
  const rect = event.currentTarget.getBoundingClientRect();
  const viewBox = event.currentTarget.viewBox.baseVal;
  const x = viewBox.x + ((event.clientX - rect.left) / rect.width) * viewBox.width;
  const y = viewBox.y + ((event.clientY - rect.top) / rect.height) * viewBox.height;
  return [x, y];
}

function StateScene({
  title,
  subtitle,
  state,
  oracleSnapshot,
  mode,
  inspectionPoint,
  inspectionImage3d,
  queryComparisons,
  highlightedPolygonId,
  onPaperClick,
}: {
  title: string;
  subtitle: string;
  state: InternalEngineState;
  oracleSnapshot?: OracleSnapshot;
  mode: ViewMode;
  inspectionPoint?: readonly [number, number];
  inspectionImage3d?: readonly number[] | null;
  queryComparisons: OracleQueryComparison[];
  highlightedPolygonId: number | null;
  onPaperClick?: (event: MouseEvent<SVGSVGElement>) => void;
}) {
  const currentPoints = renderPoints(state, mode);
  const oraclePoints = oracleSnapshot === undefined ? [] : renderPoints(oracleSnapshot, mode);
  const paperMarkerPoints: ReadonlyArray<readonly number[]> = [
    ...(inspectionPoint === undefined ? [] : [inspectionPoint]),
    ...queryComparisons.map((entry) => entry.point2d),
  ];
  const foldedMarkerPoints: ReadonlyArray<readonly number[]> = [
    ...(inspectionImage3d == null ? [] : [inspectionImage3d]),
    ...queryComparisons.flatMap((entry) => (entry.actualImage3d == null ? [] : [entry.actualImage3d])),
  ];
  const markerPoints = mode === 'paper' ? paperMarkerPoints : foldedMarkerPoints;
  const viewBox = buildViewBox([...currentPoints, ...oraclePoints, ...markerPoints]);

  return (
    <section style={{ ...panelStyle, minWidth: 0 }}>
      <div style={{ marginBottom: 12 }}>
        <h2 style={{ fontSize: 20, margin: '0 0 4px' }}>{title}</h2>
        <p style={{ color: '#475569', margin: 0 }}>{subtitle}</p>
      </div>
      <svg
        aria-label={title}
        onClick={mode === 'paper' ? onPaperClick : undefined}
        style={{ background: '#f8fafc', borderRadius: 12, cursor: mode === 'paper' ? 'crosshair' : 'default', width: '100%' }}
        viewBox={viewBox}
      >
        {state.polygons.map((polygon, index) => {
          if (polygon.length < 3) {
            return null;
          }
          const points = getPolygonPoints(state, polygon, mode).map((point) => point.join(',')).join(' ');
          const emphasized = highlightedPolygonId === index;
          return (
            <polygon
              key={`state-${index}`}
              fill={colorForPolygon(index)}
              fillOpacity={emphasized ? 0.95 : 0.6}
              points={points}
              stroke={emphasized ? '#0f172a' : '#475569'}
              strokeWidth={emphasized ? 7 : 3}
            />
          );
        })}
        {oracleSnapshot?.polygons.map((polygon, index) => {
          if (polygon.length < 3) {
            return null;
          }
          const points = getPolygonPoints(oracleSnapshot, polygon, mode).map((point) => point.join(',')).join(' ');
          return (
            <polygon
              key={`oracle-${index}`}
              fill="none"
              points={points}
              stroke="#dc2626"
              strokeDasharray="10 8"
              strokeWidth={3}
            />
          );
        })}
        {mode === 'paper' && inspectionPoint !== undefined && (
          <circle cx={inspectionPoint[0]} cy={inspectionPoint[1]} fill="#0f172a" r={10} />
        )}
        {mode === 'folded' && inspectionImage3d != null && (
          <circle cx={project3d(inspectionImage3d)[0]} cy={project3d(inspectionImage3d)[1]} fill="#0f172a" r={10} />
        )}
        {queryComparisons.map((entry, index) => {
          const point = mode === 'paper'
            ? entry.point2d
            : entry.actualImage3d == null
              ? null
              : project3d(entry.actualImage3d);
          if (point === null) {
            return null;
          }
          return (
            <circle
              key={`query-${index}`}
              cx={point[0]}
              cy={point[1]}
              fill={entry.polygonMatch && entry.imageMatch ? '#16a34a' : '#dc2626'}
              r={8}
            />
          );
        })}
      </svg>
    </section>
  );
}

export function App() {
  const [documentSource, setDocumentSource] = useState<DemoDocumentSource>(initialDocument);
  const [step, setStep] = useState(initialDocument.document.commands.length);
  const [oracleSnapshots, setOracleSnapshots] = useState<OracleSnapshotPayload>();
  const [oracleQueries, setOracleQueries] = useState<OracleQueryPayload>();
  const [status, setStatus] = useState('Loaded built-in sample replay.');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [inspectionPoint, setInspectionPoint] = useState<readonly [number, number]>();

  const clampedStep = clampStep(step, documentSource.document.commands.length);
  const state = useMemo(() => buildStateForStep(documentSource.document, clampedStep), [documentSource, clampedStep]);
  const appliedCommand = clampedStep === 0 ? undefined : documentSource.document.commands[clampedStep - 1];
  const upcomingCommand = documentSource.document.commands[clampedStep];
  const inspection = useMemo(
    () => (inspectionPoint === undefined ? undefined : inspectPoint(state, inspectionPoint)),
    [inspectionPoint, state],
  );
  const currentSnapshot = getSnapshotForStep(oracleSnapshots, clampedStep);
  const diffSummary = summarizeOracleDiff(state, currentSnapshot);
  const queryComparisons = useMemo(
    () => (oracleQueries?.step === clampedStep ? compareOracleQueries(state, oracleQueries) : []),
    [clampedStep, oracleQueries, state],
  );

  async function handleDocumentUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.currentTarget.value = '';
    if (file === undefined) {
      return;
    }

    setBusy(true);
    setError(undefined);
    try {
      const next = await loadDocumentFromFile(file);
      setDocumentSource(next);
      setStep(next.document.commands.length);
      setInspectionPoint(undefined);
      setStatus(`Loaded ${file.name}.`);
    }
    catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
    finally {
      setBusy(false);
    }
  }

  async function handleOracleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.currentTarget.value = '';
    if (file === undefined) {
      return;
    }

    setBusy(true);
    setError(undefined);
    try {
      const artifact = await loadOracleArtifactFromFile(file);
      if (artifact.kind === 'snapshots') {
        setOracleSnapshots(artifact.payload);
        setStatus(`Loaded oracle snapshots from ${file.name}.`);
      }
      else {
        setOracleQueries(artifact.payload);
        setStatus(`Loaded oracle queries from ${file.name}.`);
      }
    }
    catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
    finally {
      setBusy(false);
    }
  }

  async function loadBundledBoatParity() {
    setBusy(true);
    setError(undefined);
    try {
      const [nextDocument, artifact] = await Promise.all([
        loadBundledOri(BUNDLED_BOAT_FIXTURE_URL, 'Bundled boat.ori'),
        loadOracleArtifactFromUrl(BUNDLED_BOAT_ORACLE_URL),
      ]);
      setDocumentSource(nextDocument);
      setStep(nextDocument.document.commands.length);
      setInspectionPoint(undefined);
      if (artifact.kind === 'snapshots') {
        setOracleSnapshots(artifact.payload);
      }
      setStatus('Loaded bundled boat fixture and boat oracle snapshots.');
    }
    catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
    finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ background: '#f1f5f9', color: '#0f172a', fontFamily: 'system-ui, sans-serif', minHeight: '100vh', padding: 24 }}>
      <div style={{ margin: '0 auto', maxWidth: 1440 }}>
        <header style={{ ...panelStyle, marginBottom: 16 }}>
          <p style={{ color: '#2563eb', fontSize: 13, fontWeight: 700, letterSpacing: '0.08em', margin: '0 0 8px', textTransform: 'uppercase' }}>
            KamiJS demo inspector
          </p>
          <h1 style={{ fontSize: 34, margin: '0 0 8px' }}>Replay and parity diagnostics</h1>
          <p style={{ color: '#475569', lineHeight: 1.6, margin: '0 0 16px', maxWidth: 960 }}>
            Load a local ORI fixture or Kami JSON document, scrub the history, inspect paper-to-folded mappings, and overlay OracleHarness snapshots for parity debugging.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
            <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
              <span>Document / fixture</span>
              <input accept=".ori,.json,application/json" disabled={busy} onChange={handleDocumentUpload} type="file" />
            </label>
            <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
              <span>Oracle diff JSON</span>
              <input accept=".json,application/json" disabled={busy} onChange={handleOracleUpload} type="file" />
            </label>
            <button onClick={() => { setDocumentSource(createSampleDocument()); setStep(createSampleDocument().document.commands.length); setInspectionPoint(undefined); setStatus('Reset to built-in sample replay.'); }} style={{ borderRadius: 10, border: '1px solid #cbd5e1', padding: '8px 12px' }} type="button">
              Reset sample
            </button>
            <button onClick={loadBundledBoatParity} style={{ background: '#2563eb', border: 'none', borderRadius: 10, color: '#fff', padding: '8px 12px' }} type="button">
              Load bundled boat parity pair
            </button>
            <button onClick={() => { setOracleSnapshots(undefined); setOracleQueries(undefined); setStatus('Cleared oracle artifacts.'); }} style={{ borderRadius: 10, border: '1px solid #cbd5e1', padding: '8px 12px' }} type="button">
              Clear oracle data
            </button>
          </div>
          <details>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Usage notes</summary>
            <ul style={{ color: '#475569', lineHeight: 1.6, marginBottom: 0 }}>
              <li>Use the bundled boat button for a fast local smoke check.</li>
              <li>Document input accepts `.ori` fixtures and Kami JSON (`schemaVersion: 1`).</li>
              <li>Oracle input accepts JSON emitted by `origamieditor3d.origami.OracleHarness` with either `snapshots` or `queries`.</li>
              <li>Click the paper/crease panel to run `findPolygonContaining` + `find3dImageOf` on the selected 2D point.</li>
            </ul>
          </details>
        </header>

        <section style={{ ...panelStyle, display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', marginBottom: 16 }}>
          <div>
            <h2 style={{ fontSize: 18, marginTop: 0 }}>Loaded document</h2>
            <p style={{ margin: '0 0 8px' }}><strong>{documentSource.label}</strong> · {documentSource.kind}</p>
            <p style={{ color: '#475569', margin: '0 0 8px' }}>Paper: {documentSource.document.paper.type} · Commands: {documentSource.document.commands.length}</p>
            <ul style={{ color: '#475569', margin: 0, paddingLeft: 20 }}>
              {documentSource.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 style={{ fontSize: 18, marginTop: 0 }}>Step scrubber</h2>
            <label htmlFor="step-range">Step {clampedStep} / {documentSource.document.commands.length}</label>
            <input
              id="step-range"
              max={documentSource.document.commands.length}
              min={0}
              onChange={(event) => setStep(Number(event.target.value))}
              style={{ display: 'block', marginTop: 8, width: '100%' }}
              type="range"
              value={clampedStep}
            />
            <p style={{ color: '#475569', marginBottom: 4 }}>{describeCommand(appliedCommand, clampedStep)}</p>
            <p style={{ color: '#64748b', margin: 0 }}>Next: {describeCommand(upcomingCommand, clampedStep + 1)}</p>
          </div>
          <div>
            <h2 style={{ fontSize: 18, marginTop: 0 }}>Parity diff</h2>
            <p style={{ color: '#475569', margin: '0 0 8px' }}>{describeDiff(diffSummary)}</p>
            <p style={{ color: '#64748b', margin: 0 }}>
              {oracleSnapshots === undefined
                ? 'Load OracleHarness snapshots to overlay red outlines on both views.'
                : `Snapshot source: ${oracleSnapshots.source.value} (${oracleSnapshots.source.kind}).`}
            </p>
            {oracleQueries !== undefined && oracleQueries.step !== clampedStep && (
              <p style={{ color: '#b45309', marginBottom: 0 }}>
                Loaded query payload is for step {oracleQueries.step}; scrub to that step to compare query parity.
              </p>
            )}
          </div>
        </section>

        {(status !== undefined || error !== undefined) && (
          <section style={{ ...panelStyle, marginBottom: 16 }}>
            <p style={{ color: '#0369a1', margin: '0 0 4px' }}>{status}</p>
            {error !== undefined && <p style={{ color: '#b91c1c', margin: 0 }}>{error}</p>}
          </section>
        )}

        <section style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', marginBottom: 16 }}>
          <StateScene
            highlightedPolygonId={inspection?.polygonId ?? null}
            inspectionImage3d={inspection?.image3d}
            inspectionPoint={inspection?.point2d}
            mode="folded"
            oracleSnapshot={currentSnapshot}
            queryComparisons={queryComparisons}
            state={state}
            subtitle="Projected folded-model view derived from the current replay state."
            title="Folded model"
          />
          <StateScene
            highlightedPolygonId={inspection?.polygonId ?? null}
            inspectionImage3d={inspection?.image3d}
            inspectionPoint={inspection?.point2d}
            mode="paper"
            onPaperClick={(event) => setInspectionPoint(readSvgPoint(event))}
            oracleSnapshot={currentSnapshot}
            queryComparisons={queryComparisons}
            state={state}
            subtitle="Crease-pattern / paper-space view. Click to inspect a query point."
            title="Crease pattern"
          />
        </section>

        <section style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
          <section style={panelStyle}>
            <h2 style={{ fontSize: 20, marginTop: 0 }}>Click/query inspection</h2>
            {inspection === undefined ? (
              <p style={{ color: '#475569', marginBottom: 0 }}>Click the crease-pattern panel to inspect a paper-space point.</p>
            ) : (
              <dl style={{ display: 'grid', gap: 8, gridTemplateColumns: 'max-content 1fr', margin: 0 }}>
                <dt>Point 2D</dt>
                <dd style={{ margin: 0 }}>{formatPoint(inspection.point2d)}</dd>
                <dt>Containing polygon</dt>
                <dd style={{ margin: 0 }}>{inspection.polygonId ?? 'none'}</dd>
                <dt>Mapped 3D image</dt>
                <dd style={{ margin: 0 }}>{formatPoint(inspection.image3d)}</dd>
              </dl>
            )}
          </section>
          <section style={panelStyle}>
            <h2 style={{ fontSize: 20, marginTop: 0 }}>Oracle query comparisons</h2>
            {queryComparisons.length === 0 ? (
              <p style={{ color: '#475569', marginBottom: 0 }}>Load an OracleHarness query payload for the current step to compare sampled query points.</p>
            ) : (
              <ol style={{ color: '#475569', lineHeight: 1.6, margin: 0, paddingLeft: 20 }}>
                {queryComparisons.map((entry, index) => (
                  <li key={`${index}-${entry.point2d.join(',')}`}>
                    {formatPoint(entry.point2d)} · polygon {String(entry.actualPolygon)} / oracle {entry.oraclePolygon} · image {formatPoint(entry.actualImage3d)} / oracle {formatPoint(entry.oracleImage3d)}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}

export default App;