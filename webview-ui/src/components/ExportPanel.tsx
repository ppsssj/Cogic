import type { ExportFormat, ExportOutput, ExportPhase } from "../export/exportController";

export type ExportPanelState = {
  output: ExportOutput;
  format: ExportFormat;
  includeProvenance: boolean;
  phase: ExportPhase;
  message: string;
  error: string | null;
  /** P24-C: a non-error difference the user must know about (e.g. the vector export fell back to the DOM exporter). */
  notice?: string | null;
};
type Props = {
  state: ExportPanelState;
  summary: string[];
  modeNotice: string | null;
  disabledReason: string | null;
  canvasEngine: "webgl" | "reactflow";
  onChange: (patch: Partial<ExportPanelState>) => void;
  onRun: () => void;
  onCancel: () => void;
};

const OUTPUTS: Array<{ id: ExportOutput; title: string; hint: string; formats: ExportFormat[] }> = [
  { id: "snapshot", title: "Graph Snapshot", hint: "The whole current graph as a picture", formats: ["svg", "jpg"] },
  { id: "report", title: "Analysis Report", hint: "One HTML file: graph, analysis, source references", formats: ["html"] },
  { id: "data", title: "Graph Data", hint: "Structured JSON of the analysis and view", formats: ["json"] },
];
const FORMAT_NOTE: Partial<Record<ExportFormat, string>> = {
  svg: "Vector picture; text stays text.",
  jpg: "Pixels only: no ids, paths or links are stored.",
  html: "Opens offline in any browser. No scripts from elsewhere; no network.",
  json: "Schema cogic.export.v2.",
};

export function ExportPanel({ state, summary, modeNotice, disabledReason, canvasEngine, onChange, onRun, onCancel }: Props) {
  const busy = state.phase !== "idle" && state.phase !== "done" && state.phase !== "error";
  const current = OUTPUTS.find((o) => o.id === state.output) ?? OUTPUTS[0];
  const provenanceApplies = state.format !== "jpg";
  return (
    <div className="exportPanel">
      <section className="exportCard" aria-label="Scope">
        <h2>Scope</h2>
        <ul className="exportSummary">{summary.map((line) => <li key={line}>{line}</li>)}</ul>
        {modeNotice ? <p className="exportNote">{modeNotice}</p> : null}
      </section>
      <fieldset className="exportCard" disabled={busy}>
        <legend>Output</legend>
        {OUTPUTS.map((o) => (
          <label key={o.id} className="exportOption">
            <input type="radio" name="export-output" checked={state.output === o.id}
              onChange={() => onChange({ output: o.id, format: o.formats[0], error: null, message: "" })} />
            <span><strong>{o.title}</strong><small>{o.hint}</small></span>
          </label>
        ))}
      </fieldset>
      {current.formats.length > 1 ? (
        <fieldset className="exportCard" disabled={busy}>
          <legend>Format</legend>
          <div className="exportFormats" role="radiogroup" aria-label="Format">
            {current.formats.map((f) => (
              <label key={f} className="exportFormat">
                <input type="radio" name="export-format" checked={state.format === f} onChange={() => onChange({ format: f, error: null })} />
                <span>{f.toUpperCase()}</span>
              </label>
            ))}
          </div>
          <small>{FORMAT_NOTE[state.format]}</small>
        </fieldset>
      ) : <p className="exportNote">{FORMAT_NOTE[state.format]}</p>}
      <fieldset className="exportCard" disabled={busy || !provenanceApplies}>
        <legend>Include</legend>
        <label className="exportOption">
          <input type="checkbox" checked={provenanceApplies && state.includeProvenance} onChange={(e) => onChange({ includeProvenance: e.target.checked })} />
          <span><strong>Source provenance</strong><small>{provenanceApplies
            ? "Repository, commit and per-file state read from Git on this machine (no network). Source links appear only when the file matches its commit."
            : "A JPG holds pixels only, so there is nothing to attach."}</small></span>
        </label>
        <p className="exportNote">Source code text and runtime variable values are never included. Absolute local paths are removed from ids and paths; other text is not anonymised.</p>
        {state.format === "svg" || state.output === "report" ? <p className="exportNote">{canvasEngine === "webgl"
          ? "Drawn from the current WebGL scene."
          : "React Flow renderer: the picture is produced by the DOM exporter, and the report shows it as a still image."}</p> : null}
      </fieldset>
      {state.error ? <div className="exportError" role="alert">{state.error}</div> : null}
      {state.notice ? <div className="exportNotice" role="status">{state.notice}</div> : null}
      <div className="exportStatus" role="status" aria-live="polite">{busy ? state.message : state.phase === "done" ? "Saved." : ""}</div>
      <div className="exportActions">
        <button type="button" className="exportPrimary" onClick={onRun} disabled={busy || Boolean(disabledReason)} title={disabledReason ?? undefined}>
          {busy ? "Working…" : "Save…"}
        </button>
        <button type="button" onClick={onCancel} disabled={state.phase !== "provenance"} title="Only the Git lookup can be stopped; drawing and encoding finish first.">Cancel</button>
      </div>
      {disabledReason ? <p className="exportNote">{disabledReason}</p> : null}
    </div>
  );
}
