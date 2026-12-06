import type { Level } from "../../../src/architecture/architectureMetrics";
import type { ArchitecturePolicy, ArchitectureView } from "../../../src/architecture/architectureView";
import type { ArchitectureLegendSummary } from "../../../src/architecture/architectureVisualization";
import type { ArchitectureMetric } from "../../../src/architecture/architectureViewState";
import type { SemanticViewMode } from "../../../src/shared/semanticZoom";
import "./ArchitectureControls.css";

type Props = {
  metric: ArchitectureMetric;
  onMetric: (metric: ArchitectureMetric) => void;
  level: Level;
  viewMode: SemanticViewMode;
  viewDescription: string;
  policy: ArchitecturePolicy;
  onPolicy: (policy: ArchitecturePolicy) => void;
  view: ArchitectureView | null;
  summary: ArchitectureLegendSummary | null;
  loading: boolean;
  paused: boolean;
  hasGraph: boolean;
  hasRoot: boolean;
  depth: number;
  rootLabel: string;
};

const metrics = [
  ["fanIn", "Fan-in"],
  ["fanOut", "Fan-out"],
  ["cycles", "Cycles"],
  ["instability", "Instability"],
] as const;
const policies = [["default", "All"], ["value", "Value"], ["type", "Type"]] as const;

export function ArchitectureControls({ metric, onMetric, level, viewMode, viewDescription, policy, onPolicy, view, summary, loading, paused, hasGraph, hasRoot, depth, rootLabel }: Props) {
  return <div className="architectureControls">
    <section className="architectureSection" aria-label="Analysis unit">
      <div className="architectureSectionHeader">ANALYSIS UNIT</div>
      <div className="architectureUnitSummary"><strong>{level[0].toUpperCase() + level.slice(1)}</strong><span title={viewDescription}>View: {viewDescription || viewMode}</span></div>
    </section>
    <section className="architectureSection" aria-label="Metric">
      <div className="architectureSectionHeader">METRIC</div>
      <div className="architectureMetricGrid" role="group" aria-label="Architecture metric">
        {metrics.map(([value, label]) => <button key={value} type="button" className="architectureChoice" aria-pressed={metric === value} disabled={value === "instability" && level === "symbol"} title={value === "instability" && level === "symbol" ? "Instability is available for File and Folder units." : `Show ${label}`} onClick={() => onMetric(value)}>{label}</button>)}
      </div>
    </section>
    <section className="architectureSection" aria-label="Dependency policy">
      <div className="architectureSectionHeader">DEPENDENCY POLICY</div>
      <div className="architecturePolicyControl" role="group" aria-label="Dependency policy">
        {policies.map(([value, label]) => <button key={value} type="button" aria-pressed={policy === value} title={value === "default" ? "Calls, construction, references, updates, and file value uses" : `${label} dependency contexts`} onClick={() => onPolicy(value)}>{label}</button>)}
      </div>
    </section>
    <section className="architectureSection architectureLegendSummary" aria-label="Metric legend">
      <div className="architectureSectionHeader">{summary ? `${summary.metricLabel.toUpperCase()} · ${summary.levelLabel.toUpperCase()}` : "METRIC LEGEND"}</div>
      {summary ? <>
        {metric === "cycles" ? <p className="architectureHint">{summary.scale.note}</p> : <>
          <div className="architectureScaleSwatch" aria-hidden="true" />
          <div className="architectureScaleLabels"><span>{summary.scale.min}</span><span>{metric === "instability" ? "1" : summary.scale.max}</span></div>
          <p className="architectureHint">{summary.scale.note}</p>
        </>}
        {summary.hasSelection && metric === "fanIn" ? <div className="architectureLegendKeyRow"><i className="architectureKey architectureKey--incoming" />Incoming dependency · external → selected</div> : null}
        {summary.hasSelection && metric === "fanOut" ? <div className="architectureLegendKeyRow"><i className="architectureKey architectureKey--outgoing" />Outgoing dependency · selected → external</div> : null}
        {summary.hasSelection && metric === "instability" ? <><div className="architectureLegendKeyRow"><i className="architectureKey architectureKey--incoming" />Incoming · external → selected</div><div className="architectureLegendKeyRow"><i className="architectureKey architectureKey--outgoing" />Outgoing · selected → external</div></> : null}
        {summary.hasSelection && metric === "cycles" ? <div className="architectureLegendKeyRow"><i className="architectureKey architectureKey--cycle" />Selected SCC internal dependency</div> : null}
        {summary.hasSelection && summary.selectedUnits > 1 ? <div className="architectureLegendKeyRow"><i className="architectureKey architectureKey--internal" />Internal to selection</div> : null}
        {!summary.hasSelection && metric === "cycles" ? <><div className="architectureLegendKeyRow"><i className="architectureKey architectureKey--cycle" />SCC internal dependency</div><div className="architectureLegendKeyRow"><i className="architectureKey architectureKey--neutral" />Other dependency</div></> : null}
        {!summary.hasSelection && metric !== "cycles" ? <div className="architectureLegendKeyRow"><i className="architectureKey architectureKey--neutral" />Dependency edges</div> : null}
        <p className="architectureHint">{summary.guidance}</p>
        <p className="architectureHint">n/a unavailable or unmapped · ? unknown coverage · * referenced-only.</p>
      </> : <p className="architectureHint">Metric values and dependency display are unavailable until the current graph is analyzed.</p>}
    </section>
    <section className="architectureSection architectureScope" aria-label="Analysis scope and coverage">
      <div className="architectureSectionHeader">ANALYSIS SCOPE &amp; COVERAGE</div>
      {paused ? <p>Unavailable during Trace or Runtime Debug. The graph is unchanged.</p> : loading ? <p>Analysis in progress; results update when the graph arrives.</p> : !hasGraph ? <p>No graph. Generate or open a graph first.</p> : !hasRoot ? <p>Workspace root unavailable; metrics cannot be calculated.</p> : view && summary ? <>
        <p><strong>Current graph</strong> · depth {depth} · {rootLabel}</p>
        <p>{summary.analyzedFiles} analyzed files · {summary.referencedOnlyFiles} referenced-only files · {summary.unitCount} {summary.levelLabel.toLowerCase()} units</p>
        <p>{summary.dependencyPairs} dependency pairs · {summary.unitsInCycles} units in cycles</p>
        <p>{summary.scopeDescription} Not project-wide.</p>
      </> : null}
    </section>
    <div className="architectureDetailSlot" aria-label="Future selected unit details" />
  </div>;
}
