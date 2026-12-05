import type { Level } from "../../../src/architecture/architectureMetrics";
import type { ArchitecturePolicy, ArchitectureView } from "../../../src/architecture/architectureView";
import "./ArchitectureControls.css";

export type ArchitectureMetric = "fanIn" | "fanOut" | "cycles" | "instability";
type Props = { metric: ArchitectureMetric; onMetric: (metric: ArchitectureMetric) => void; level: Level; onLevel: (level: Level) => void; policy: ArchitecturePolicy; onPolicy: (policy: ArchitecturePolicy) => void; view: ArchitectureView | null; loading: boolean; paused: boolean; hasGraph: boolean; hasRoot: boolean; depth: number; rootLabel: string };
export function ArchitectureControls({ metric, onMetric, level, onLevel, policy, onPolicy, view, loading, paused, hasGraph, hasRoot, depth, rootLabel }: Props) {
  return <section className="architectureControls" aria-label="Architecture Health">
    <strong>Architecture Health</strong>
    <div className="architectureControlRow">
      <label>Metric<select value={metric} onChange={(e) => onMetric(e.target.value as ArchitectureMetric)}><option value="fanIn">Fan-in</option><option value="fanOut">Fan-out</option><option value="cycles">Circular Dependency</option><option value="instability" disabled={level === "symbol"}>Instability</option></select></label>
      <label>Unit<select value={level} onChange={(e) => onLevel(e.target.value as Level)}><option value="symbol">Symbol</option><option value="file">File</option><option value="folder">Folder</option></select></label>
      <label>Policy<select value={policy} onChange={(e) => onPolicy(e.target.value as ArchitecturePolicy)}><option value="default">All uses</option><option value="value">Value uses</option><option value="type">Type uses</option></select></label>
    </div>
    {paused ? <p>Unavailable during Trace or Runtime Debug. The graph is unchanged.</p> : loading ? <p>Analysis in progress; results will update when the graph arrives.</p> : !hasGraph ? <p>No graph. Generate or open a graph first.</p> : !hasRoot ? <p>Workspace root unavailable; metrics cannot be calculated.</p> : view ? <><p>Current graph · {view.analyzedFiles === 1 ? "one analyzed file" : `${view.analyzedFiles} analyzed files`} · {view.referencedOnlyFiles} referenced-only files · depth {depth} · {rootLabel}</p><p>{view.report.units} {level} units · {view.report.edges} dependencies · {view.report.unitsInCycles} units in cycles. Filters and Focus only affect display. Not project-wide.</p></> : null}
  </section>;
}
