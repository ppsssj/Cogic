import { useMemo, useState } from "react";
import type { Level } from "../../../src/architecture/architectureMetrics";
import { POLICIES } from "../../../src/architecture/architectureMetrics";
import { buildDependencyDetails, buildMetricRanking } from "../../../src/architecture/architectureExplorer";
import type { ArchitecturePolicy, ArchitectureView } from "../../../src/architecture/architectureView";
import type { ArchitectureLegendSummary } from "../../../src/architecture/architectureVisualization";
import type { ArchitectureMetric } from "../../../src/architecture/architectureViewState";
import type { GraphEdge, GraphPayload } from "../../../src/shared/protocol";
import type { AggregateSelection } from "./AggregateEdge";
import type { SemanticViewMode } from "../../../src/shared/semanticZoom";
import "./ArchitectureControls.css";

type Props = {
  metric: ArchitectureMetric; onMetric: (metric: ArchitectureMetric) => void; level: Level;
  viewMode: SemanticViewMode; viewDescription: string; policy: ArchitecturePolicy; onPolicy: (policy: ArchitecturePolicy) => void;
  view: ArchitectureView | null; summary: ArchitectureLegendSummary | null; loading: boolean; paused: boolean;
  hasGraph: boolean; hasRoot: boolean; depth: number; rootLabel: string; graph?: GraphPayload; root?: string;
  selectedUnits: ReadonlySet<string>; onSelectUnit: (unit: string) => void;
  selectedAggregate: AggregateSelection | null; onBackFromEdge: () => void;
  onOpenSource: (edge: GraphEdge) => void;
};

const metrics = [["fanIn", "Fan-in"], ["fanOut", "Fan-out"], ["cycles", "Cycles"], ["instability", "Instability"]] as const;
const policies = [["default", "All"], ["value", "Value"], ["type", "Type"]] as const;
const short = (value: string) => value.replace(/\\/g, "/").split("/").filter(Boolean).pop() ?? value;

export function ArchitectureControls(props: Props) {
  const { metric, onMetric, level, viewMode, viewDescription, policy, onPolicy, view, summary, loading, paused, hasGraph, hasRoot, depth, rootLabel, graph, root, selectedUnits, onSelectUnit, selectedAggregate, onBackFromEdge, onOpenSource } = props;
  const [showMore, setShowMore] = useState(false);
  const ranking = useMemo(() => view && metric !== "cycles" ? buildMetricRanking(view.report, graph?.nodes ?? [], metric, Number.MAX_SAFE_INTEGER) : null, [view, graph, metric]);
  const dependencies = useMemo(() => view && graph && root ? buildDependencyDetails(graph, root, view.report, POLICIES[policy]) : [], [view, graph, root, policy]);
  const unitMetrics = view ? new Map(view.report.metrics.map((item) => [item.unit, item])) : new Map();
  const graphNodeById = new Map((graph?.nodes ?? []).map((node) => [node.id, node]));
  const selectedDependencyRows = selectedUnits.size ? dependencies.filter((item) => selectedUnits.has(item.source) || selectedUnits.has(item.target)) : [];
  const visibleRanking = ranking?.rows.slice(0, showMore ? 200 : 20) ?? [];
  const edgeDetail = selectedAggregate?.architecture ? selectedAggregate : null;
  const edgeUnitPairs = edgeDetail && view ? [...new Set(edgeDetail.members.map((member) => JSON.stringify([view.nodeUnits.get(member.source), view.nodeUnits.get(member.target)])))].map((pair) => JSON.parse(pair) as [string | undefined, string | undefined]).filter((pair): pair is [string, string] => Boolean(pair[0] && pair[1])) : [];

  return <div className="architectureControls" data-testid="architecture-inspector">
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

    {edgeDetail ? <section className="architectureSection architectureExplorer" aria-label="Dependency edge details">
      <div className="architectureExplorerHeading"><button type="button" onClick={onBackFromEdge} aria-label="Back to Architecture analysis">← Back</button><strong>Dependency details</strong></div>
      {edgeUnitPairs.length ? edgeUnitPairs.map(([source, target]) => <p key={`${source}:${target}`}><b>Source unit</b> {source} <span aria-hidden="true">→</span> <b>Target unit</b> {target}</p>) : <p>Canvas endpoints: {short(edgeDetail.source)} → {short(edgeDetail.target)}</p>}
      <p>{edgeDetail.members.length} Canvas source relation(s); policy: {policy}</p>
      <ul>{edgeDetail.members.map((member) => {
        const source = graphNodeById.get(member.source), target = graphNodeById.get(member.target);
        return <li key={member.id} title={`${source?.file ?? member.source} → ${target?.file ?? member.target}`}>
          <span>{member.kind}{member.label ? ` · ${member.label}` : ""}: {source?.name ?? short(member.source)} → {target?.name ?? short(member.target)}</span>
          {source ? <button type="button" onClick={() => onOpenSource(member)} title={`Open declaration in ${source.file}`}>Open declaration</button> : null}
        </li>;
      })}</ul>
      {!edgeDetail.members.length ? <p>This dependency pair has no original Canvas member in the current graph.</p> : null}
    </section> : selectedUnits.size === 0 ? <>
      <section className="architectureSection architectureOverview" aria-label="Architecture overview">
        <div className="architectureSectionHeader">CURRENT GRAPH OVERVIEW</div>
        <div className="architectureOverviewGrid">
          <span><b>{view?.report.units ?? "—"}</b> units</span><span><b>{view?.report.edgeList.length ?? "—"}</b> directed pairs</span>
          <span><b>{view?.report.unitsInCycles ?? "—"}</b> units in cycles</span><span><b>{view?.analyzedFiles ?? "—"}</b> analyzed files</span>
          <span><b>{view?.referencedOnlyFiles ?? "—"}</b> referenced-only files</span><span><b>{depth}</b> graph depth</span>
        </div>
        <p>Current graph scope · {level} · {policy}. Not project-wide.</p>
      </section>
      {metric === "cycles" ? <section className="architectureSection" aria-label="Cycle summary"><div className="architectureSectionHeader">CIRCULAR DEPENDENCIES</div><p>{view?.report.sccs.length ?? 0} multi-unit SCC(s) · {view?.report.unitsInCycles ?? 0} units. Detailed path exploration is separate from ranking.</p></section> : <section className="architectureSection architectureRanking" aria-label="Metric ranking">
        <div className="architectureSectionHeader">{metric === "fanIn" ? "HIGHEST INCOMING DEPENDENCIES" : metric === "fanOut" ? "HIGHEST OUTGOING DEPENDENCIES" : "INSTABILITY VALUES"}</div>
        {visibleRanking.map((item) => <button className="architectureRankRow" type="button" key={item.unit} onClick={() => onSelectUnit(item.unit)} title={item.unit}>
          <span className="architectureRankName">{item.displayName}<small>{item.unit}</small></span><span className="architectureRankValue">{item.value === null ? "n/a" : metric === "instability" ? item.value.toFixed(3) : item.value}</span>
        </button>)}
        {ranking && ranking.total > 20 ? <button className="architectureShowMore" type="button" onClick={() => setShowMore((value) => !value)}>{showMore ? "Show fewer" : `Show more (${ranking.total - 20} more)`}</button> : null}
      </section>}
    </> : <>
      <section className="architectureSection architectureSelectedDetails" aria-label="Selected Architecture units">
        <div className="architectureSectionHeader">{selectedUnits.size === 1 ? "SELECTED UNIT" : "SELECTED UNITS"}</div>
        <p>{selectedUnits.size} unique {level} unit(s); values are not summed or averaged.</p>
        {selectedUnits.size === 1 ? [...selectedUnits].map((unit) => {
          const data = unitMetrics.get(unit);
          const symbol = level === "symbol" ? graphNodeById.get(unit) : undefined;
          return <div className="architectureMetricFacts" data-current-metric={metric} key={unit}>
            <strong title={unit}>{symbol ? `${symbol.kind}: ${symbol.name}` : unit}</strong>
            <span data-metric="fanIn">Fan-in <b>{data?.fanIn ?? "n/a"}</b></span><span data-metric="fanOut">Fan-out <b>{data?.fanOut ?? "n/a"}</b></span>
            {level !== "symbol" ? <span data-metric="instability">Instability <b>{data?.instability === null || data?.instability === undefined ? "n/a" : data.instability.toFixed(3)}</b></span> : null}
            <span>Cycles <b>{data?.scc === null || data?.scc === undefined ? "No multi-unit SCC" : `SCC ${data.scc + 1}`}</b></span>
            <span>Self-loop <b>{data?.selfLoops ?? "unknown"}</b></span><span>Coverage <b>{data?.coverage ?? "unknown"}</b></span>
          </div>;
        }) : <ul>{[...selectedUnits].sort().map((unit) => <li key={unit} title={unit}>{short(unit)}</li>)}</ul>}
      </section>
      <section className="architectureSection architectureDependencies" aria-label="Dependencies">
        <div className="architectureSectionHeader">DEPENDENCIES · CURRENT GRAPH POLICY</div>
        {selectedDependencyRows.length ? selectedDependencyRows.map((item) => {
          const internal = selectedUnits.has(item.source) && selectedUnits.has(item.target);
          const incoming = !selectedUnits.has(item.source) && selectedUnits.has(item.target);
          const connected = incoming ? item.source : item.target;
          return <button type="button" className="architectureDependencyRow" key={`${item.source}\0${item.target}`} onClick={() => onSelectUnit(connected)} title={`${item.source} → ${item.target}`}>
            <span>{incoming ? "Incoming" : internal ? "Internal" : "Outgoing"}: {short(item.source)} → {short(item.target)}</span>
            <small>{item.relationCount} source relation(s) · {item.canvasMemberCount} Canvas member(s){item.fileValueUseCount ? ` · ${item.fileValueUseCount} file value use(s)` : ""}</small>
          </button>;
        }) : <p>No dependency pairs for this selection and policy.</p>}
      </section>
    </>}

    {summary ? <section className="architectureSection architectureLegendSummary" aria-label="Metric legend">
      <div className="architectureSectionHeader">{summary.metricLabel.toUpperCase()} · {summary.levelLabel.toUpperCase()}</div>
      {metric === "cycles" ? <p className="architectureHint">{summary.scale.note}</p> : <><div className="architectureScaleSwatch" aria-hidden="true"/><div className="architectureScaleLabels"><span>{summary.scale.min}</span><span>{summary.scale.max}</span></div><p className="architectureHint">{summary.scale.note}</p></>}
      <p className="architectureHint">n/a unavailable or unmapped · ? unknown coverage · * referenced-only.</p>
      {summary.unrepresentedPairs ? <p className="architectureHint">{summary.unrepresentedPairs} dependency pair(s) have no visible Canvas edge.</p> : null}
    </section> : null}
    <section className="architectureSection architectureScope" aria-label="Analysis scope and coverage">
      <div className="architectureSectionHeader">SCOPE &amp; COVERAGE</div>
      {paused ? <p>Unavailable during Trace or Runtime Debug.</p> : loading ? <p>Analysis in progress.</p> : !hasGraph ? <p>No graph available.</p> : !hasRoot ? <p>Workspace root unavailable.</p> : view && summary ? <><p><strong>{rootLabel}</strong> · depth {depth}</p><p>{summary.analyzedFiles} analyzed · {summary.referencedOnlyFiles} referenced-only · {summary.unitCount} {summary.levelLabel.toLowerCase()} units</p><p>{summary.scopeDescription} Not project-wide.</p></> : null}
    </section>
  </div>;
}
