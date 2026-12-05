import type { Level } from "../../../src/architecture/architectureMetrics";
import type { ArchitecturePolicy, ArchitectureView } from "../../../src/architecture/architectureView";
import type { ArchitectureMetric } from "../../../src/architecture/architectureViewState";
import type { SemanticViewMode } from "../../../src/shared/semanticZoom";
import "./ArchitectureControls.css";

type Props = { metric: ArchitectureMetric; onMetric: (metric: ArchitectureMetric) => void; level: Level; viewMode: SemanticViewMode; viewDescription: string; policy: ArchitecturePolicy; onPolicy: (policy: ArchitecturePolicy) => void; view: ArchitectureView | null; loading: boolean; paused: boolean; hasGraph: boolean; hasRoot: boolean; depth: number; rootLabel: string };
export function ArchitectureControls({ metric, onMetric, level, viewMode, viewDescription, policy, onPolicy, view, loading, paused, hasGraph, hasRoot, depth, rootLabel }: Props) {
  return <div className="architectureControls">
    <section className="panel"><div className="panelHeader"><span className="panelHeaderTitleText">ANALYSIS UNIT</span></div><div className="panelBody architectureUnitSummary"><strong>{level[0].toUpperCase() + level.slice(1)}</strong><span>View: {viewDescription || viewMode}</span></div></section>
    <section className="panel"><div className="panelHeader"><span className="panelHeaderTitleText">METRIC</span></div><div className="panelBody architectureButtons" role="group" aria-label="Metric">
      {([['fanIn', 'Fan-in'], ['fanOut', 'Fan-out'], ['cycles', 'Circular Dependency'], ['instability', 'Instability']] as const).map(([value, label]) => <button key={value} type="button" className="smallBtn" aria-pressed={metric === value} disabled={value === "instability" && level === "symbol"} title={value === "instability" && level === "symbol" ? "Available for File and Folder" : label} onClick={() => onMetric(value)}>{label}</button>)}
    </div></section>
    <section className="panel"><div className="panelHeader"><span className="panelHeaderTitleText">POLICY</span></div><div className="panelBody architectureButtons architectureSegments" role="group" aria-label="Policy">{([['default', 'All uses'], ['value', 'Value uses'], ['type', 'Type uses']] as const).map(([value, label]) => <button key={value} type="button" className="smallBtn" aria-pressed={policy === value} onClick={() => onPolicy(value)}>{label}</button>)}</div></section>
    <section className="panel"><div className="panelHeader"><span className="panelHeaderTitleText">ANALYSIS SCOPE &amp; COVERAGE</span></div><div className="panelBody architectureScope">
      {paused ? <p>Unavailable during Trace or Runtime Debug. The graph is unchanged.</p> : loading ? <p>Analysis in progress; results update when the graph arrives.</p> : !hasGraph ? <p>No graph. Generate or open a graph first.</p> : !hasRoot ? <p>Workspace root unavailable; metrics cannot be calculated.</p> : view ? <><p><strong>Current graph</strong> · depth {depth} · {rootLabel}</p><p>{view.analyzedFiles} analyzed files · {view.referencedOnlyFiles} referenced-only files</p><p>{view.report.units} {level} units · {view.report.edges} dependencies · {view.report.unitsInCycles} units in cycles.</p><p>Filters and Focus affect display only. Not project-wide.</p></> : null}
    </div></section>
    <div className="architectureDetailSlot" aria-label="Future selected unit details" />
  </div>;
}
