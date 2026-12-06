import { useMemo, useState } from "react";
import type { Level } from "../../../src/architecture/architectureMetrics";
import { POLICIES } from "../../../src/architecture/architectureMetrics";
import { ARCHITECTURE_RANKING_PAGE_SIZE, architectureRankingWindow, buildDependencyDetails, buildMetricRanking, type DependencyDetail } from "../../../src/architecture/architectureExplorer";
import { extractArchitectureCycles, type CyclePath } from "../../../src/architecture/architectureCycles";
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
  selectedCycle: { sccId: number; path: CyclePath | null } | null;
  onCycleSelect: (selection: { sccId: number; path: CyclePath | null } | null) => void;
  onSelectPair: (source: string, target: string) => void;
};

const metrics = [["fanIn", "Fan-in"], ["fanOut", "Fan-out"], ["cycles", "Cycles"], ["instability", "Instability"]] as const;
const policies = [["default", "All"], ["value", "Value"], ["type", "Type"]] as const;
const short = (value: string) => value.replace(/\\/g, "/").split("/").filter(Boolean).pop() ?? value;
const compareUnitIds = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export function ArchitectureControls(props: Props) {
  const { metric, onMetric, level, viewMode, viewDescription, policy, onPolicy, view, summary, loading, paused, hasGraph, hasRoot, depth, rootLabel, graph, root, selectedUnits, onSelectUnit, selectedAggregate, onBackFromEdge, onOpenSource } = props;
  const [visibleRankingCount, setVisibleRankingCount] = useState(20);
  const ranking = useMemo(() => view && metric !== "cycles" ? buildMetricRanking(view.report, graph?.nodes ?? [], metric, Number.MAX_SAFE_INTEGER) : null, [view, graph, metric]);
  const dependencies = useMemo(() => view && graph && root ? buildDependencyDetails(graph, root, view.report, POLICIES[policy]) : [], [view, graph, root, policy]);
  const unitMetrics = useMemo(() => new Map(view?.report.metrics.map((item) => [item.unit, item]) ?? []), [view]);
  const graphNodeById = useMemo(() => new Map((graph?.nodes ?? []).map((node) => [node.id, node])), [graph]);
  const graphEdgeById = useMemo(() => new Map((graph?.edges ?? []).map((edge) => [edge.id, edge])), [graph]);
  const selectedDependencyRows = useMemo(() => selectedUnits.size ? dependencies.filter((item) => selectedUnits.has(item.source) || selectedUnits.has(item.target)) : [], [dependencies, selectedUnits]);
  const rankingWindow = architectureRankingWindow(ranking?.total ?? 0, visibleRankingCount);
  const visibleRanking = ranking?.rows.slice(0, rankingWindow.visible) ?? [];
  const edgeDetail = selectedAggregate?.architecture ? selectedAggregate : null;
  const edgeUnitPairs = useMemo(() => edgeDetail && view ? [...new Set(edgeDetail.members.map((member) => JSON.stringify([view.nodeUnits.get(member.source), view.nodeUnits.get(member.target)])))].map((pair) => JSON.parse(pair) as [string | undefined, string | undefined]).filter((pair): pair is [string, string] => Boolean(pair[0] && pair[1])) : [], [edgeDetail, view]);
  const legendItems = edgeDetail
    ? [{ role: "overview", label: "Selected dependency edge" }]
    : metric === "cycles"
      ? props.selectedCycle?.path
        ? [{ role: "cycle", label: "Selected directed cycle path" }, { role: "context", label: "Other units in this SCC" }]
        : props.selectedCycle
          ? [{ role: "cycle", label: "SCC internal dependency" }]
          : [{ role: "overview", label: "Overview dependency" }, { role: "cycle", label: "SCC internal dependency" }]
      : !summary?.hasSelection
        ? [{ role: "overview", label: "Overview dependency" }]
        : metric === "fanIn"
          ? [{ role: "incoming", label: "Incoming dependency" }, ...(selectedUnits.size > 1 ? [{ role: "internal", label: "Internal to selection" }] : [])]
          : metric === "fanOut"
            ? [{ role: "outgoing", label: "Outgoing dependency" }, ...(selectedUnits.size > 1 ? [{ role: "internal", label: "Internal to selection" }] : [])]
            : [{ role: "incoming", label: "Incoming dependency" }, { role: "outgoing", label: "Outgoing dependency" }, ...(selectedUnits.size > 1 ? [{ role: "internal", label: "Internal to selection" }] : [])];

  return <div className="architectureControls" data-testid="architecture-inspector">
    <section className="architectureSection architectureSetup" aria-label="Analysis unit">
      <div className="architectureSectionHeader">ANALYSIS UNIT</div>
      <div className="architectureUnitSummary"><strong>{level[0].toUpperCase() + level.slice(1)}</strong><span title={viewDescription}>View: {viewDescription || viewMode}</span></div>
    </section>
    <section className="architectureSection architectureSetup" aria-label="Metric">
      <div className="architectureSectionHeader">METRIC</div>
      <div className="architectureMetricGrid" role="group" aria-label="Architecture metric">
        {metrics.map(([value, label]) => <button key={value} type="button" className="architectureChoice" aria-pressed={metric === value} disabled={value === "instability" && level === "symbol"} title={value === "instability" && level === "symbol" ? "Instability is available for File and Folder units." : `Show ${label}`} onClick={() => { setVisibleRankingCount(ARCHITECTURE_RANKING_PAGE_SIZE); onMetric(value); }}>{label}</button>)}
      </div>
    </section>
    <section className="architectureSection architectureSetup" aria-label="Dependency policy">
      <div className="architectureSectionHeader">DEPENDENCY POLICY</div>
      <div className="architecturePolicyControl" role="group" aria-label="Dependency policy">
        {policies.map(([value, label]) => <button key={value} type="button" aria-pressed={policy === value} title={value === "default" ? "Calls, construction, references, updates, and file value uses" : `${label} dependency contexts`} onClick={() => onPolicy(value)}>{label}</button>)}
      </div>
    </section>
    {summary ? <section className="architectureSection architectureLegendSummary" aria-label="Metric legend">
      <div className="architectureSectionHeader">{summary.metricLabel.toUpperCase()} · {summary.levelLabel.toUpperCase()}</div>
      <div className="architectureLegendEntries">{legendItems.map((item) => <span key={`${item.role}:${item.label}`}><i className={`architectureLegendSwatch architectureLegendSwatch--${item.role}`} aria-hidden="true"/>{item.label}</span>)}</div>
      {metric === "cycles" ? <p className="architectureHint">{summary.scale.note}</p> : <><div className="architectureScaleSwatch" aria-hidden="true"/><div className="architectureScaleLabels"><span>{summary.scale.min}</span><span>{summary.scale.max}</span></div><p className="architectureHint">{summary.scale.note}</p></>}
      {props.selectedCycle?.path ? <p className="architectureHint">Cycle starts and closes at {short(props.selectedCycle.path.units[0])}.</p> : null}
      <p className="architectureHint">n/a unavailable or unmapped · ? unknown coverage · * referenced-only.</p>
      {summary.unrepresentedPairs ? <p className="architectureHint">{summary.unrepresentedPairs} dependency pair(s) have no visible Canvas edge.</p> : null}
    </section> : null}

    {edgeDetail ? <section className="architectureSection architectureExplorer" aria-label="Dependency edge details">
      <div className="architectureExplorerHeading"><button type="button" onClick={onBackFromEdge} aria-label="Back to Architecture analysis">← Back</button><strong>Dependency details</strong></div>
      {edgeUnitPairs.length ? edgeUnitPairs.map(([source, target]) => <p key={`${source}:${target}`}><b>Source unit</b> {source} <span aria-hidden="true">→</span> <b>Target unit</b> {target}</p>) : <p>Canvas endpoints: {short(edgeDetail.source)} → {short(edgeDetail.target)}</p>}
      <p>{edgeDetail.members.length} Canvas source relation(s); policy: {policy}</p>
      <ul>{edgeDetail.members.map((member) => {
        const source = graphNodeById.get(member.source), target = graphNodeById.get(member.target);
        const relation = graphEdgeById.get(member.id);
        return <li key={member.id} title={`${source?.file ?? member.source} → ${target?.file ?? member.target}`}>
          <span>{relation?.kind ?? "dependency"}{member.label ? ` · ${member.label}` : ""}: {source?.name ?? short(member.source)} → {target?.name ?? short(member.target)}</span>
          {source && relation ? <button type="button" onClick={() => onOpenSource(relation)} title={`Open declaration in ${source.file}`}>Open declaration</button> : null}
        </li>;
      })}</ul>
      {!edgeDetail.members.length ? <p>This dependency pair has no original Canvas member in the current graph.</p> : null}
    </section> : selectedUnits.size === 0 || metric === "cycles" ? <>
      <section className="architectureSection architectureOverview" aria-label="Architecture overview">
        <div className="architectureSectionHeader">CURRENT GRAPH OVERVIEW</div>
        <div className="architectureOverviewGrid">
          <span><b>{view?.report.units ?? "—"}</b> units</span><span><b>{view?.report.edgeList.length ?? "—"}</b> directed pairs</span>
          <span><b>{view?.report.unitsInCycles ?? "—"}</b> units in cycles</span><span><b>{view?.analyzedFiles ?? "—"}</b> analyzed files</span>
          <span><b>{view?.referencedOnlyFiles ?? "—"}</b> referenced-only files</span><span><b>{depth}</b> graph depth</span>
        </div>
        <p>Current graph scope · {level} · {policy}. Not project-wide.</p>
      </section>
      {metric === "cycles" ? <><CycleExplorer view={view} dependencies={dependencies} summary={summary} selectedCycle={props.selectedCycle} onCycleSelect={props.onCycleSelect} onSelectPair={props.onSelectPair} />{selectedUnits.size ? <section className="architectureSection" aria-label="Canvas selection during cycle exploration"><div className="architectureSectionHeader">CANVAS SELECTION</div><p>{selectedUnits.size} unique selected unit(s); SCC exploration remains separate from node selection.</p></section> : null}</> : <section className="architectureSection architectureRanking" aria-label="Metric ranking">
        <div className="architectureSectionHeader">{metric === "fanIn" ? "HIGHEST INCOMING DEPENDENCIES" : metric === "fanOut" ? "HIGHEST OUTGOING DEPENDENCIES" : "INSTABILITY VALUES"}</div>
        {visibleRanking.map((item) => <button className="architectureRankRow" type="button" key={item.unit} onClick={() => onSelectUnit(item.unit)} title={item.unit}>
          <span className="architectureRankName">{item.displayName}<small>{item.unit}</small></span><span className="architectureRankValue">{item.value === null ? "n/a" : metric === "instability" ? item.value.toFixed(3) : item.value}</span>
        </button>)}
        {ranking && ranking.total > 0 ? <div className="architectureRankingPaging" aria-live="polite">
          <span>Showing {rankingWindow.visible} of {ranking.total}</span>
          {rankingWindow.remaining > 0 ? <button className="architectureShowMore" type="button" onClick={() => setVisibleRankingCount(rankingWindow.nextVisible)}>Show {rankingWindow.nextPageSize} more ({rankingWindow.remaining} remaining)</button> : visibleRankingCount > ARCHITECTURE_RANKING_PAGE_SIZE ? <button className="architectureShowMore" type="button" onClick={() => setVisibleRankingCount(ARCHITECTURE_RANKING_PAGE_SIZE)}>Show first {ARCHITECTURE_RANKING_PAGE_SIZE}</button> : null}
        </div> : null}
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
          const canvasVisible = Boolean(summary?.visiblePairs?.includes(JSON.stringify([item.source, item.target])));
          return <button type="button" className="architectureDependencyRow" key={`${item.source}\0${item.target}`} onClick={() => onSelectUnit(connected)} title={`${item.source} → ${item.target}`}>
            <span>{incoming ? "Incoming" : internal ? "Internal" : "Outgoing"}: {short(item.source)} → {short(item.target)}</span>
            <small>{item.relationCount} relation(s) · {canvasVisible ? "displayed on Canvas" : item.canvasMemberCount ? "not displayed by current filter/projection" : "analysis-only; no Canvas source edge"}{item.fileValueUseCount ? ` · ${item.fileValueUseCount} file value use(s)` : ""}</small>
          </button>;
        }) : <p>No dependency pairs for this selection and policy.</p>}
      </section>
    </>}


    <section className="architectureSection architectureScope" aria-label="Analysis scope and coverage">
      <div className="architectureSectionHeader">SCOPE &amp; COVERAGE</div>
      {paused ? <p>Unavailable during Trace or Runtime Debug.</p> : loading ? <p>Analysis in progress.</p> : !hasGraph ? <p>No graph available.</p> : !hasRoot ? <p>Workspace root unavailable.</p> : view && summary ? <><p><strong>{rootLabel}</strong> · depth {depth}</p><p>{summary.analyzedFiles} analyzed · {summary.referencedOnlyFiles} referenced-only · {summary.unitCount} {summary.levelLabel.toLowerCase()} units</p><p>{summary.scopeDescription} Not project-wide.</p></> : null}
    </section>
  </div>;
}

function CycleExplorer({ view, dependencies, summary, selectedCycle, onCycleSelect, onSelectPair }: Pick<Props, "view" | "summary" | "selectedCycle" | "onCycleSelect" | "onSelectPair"> & { dependencies: DependencyDetail[] }) {
  const sccs = useMemo(() => [...(view?.report.sccs ?? [])].sort((a, b) => a.units.length - b.units.length || compareUnitIds(a.units[0], b.units[0])), [view]);
  const detailByPair = useMemo(() => new Map(dependencies.map((item) => [JSON.stringify([item.source, item.target]), item])), [dependencies]);
  const selectedScc = useMemo(() => view?.report.sccs.find((candidate) => candidate.id === selectedCycle?.sccId) ?? null, [selectedCycle?.sccId, view]);
  const cycles = useMemo(() => selectedScc ? extractArchitectureCycles(view!.report, selectedScc.id) : null, [selectedScc, view]);
  const selfLoops = useMemo(() => (view?.report.metrics ?? []).filter((unit) => unit.selfLoops > 0).sort((a, b) => a.unit.localeCompare(b.unit)), [view]);
  if (!view) return <section className="architectureSection"><p>Cycle results unavailable.</p></section>;
  return <section className="architectureSection architectureCycles" aria-label="Circular dependency explorer">
    <div className="architectureSectionHeader">CIRCULAR COMPONENTS · NOT A SEVERITY RANKING</div>
    <p>{view.report.sccs.length} multi-unit SCC(s), shown by size then stable unit name. Self-loops are separate.</p>
    {sccs.map((scc) => {
      const selected = selectedCycle?.sccId === scc.id;
      const selectedCycles = selected ? cycles : null;
      return <div className="architectureScc" key={scc.id}>
        <button type="button" aria-pressed={selected} onClick={() => onCycleSelect(selected ? null : { sccId: scc.id, path: null })}>
          SCC {scc.id + 1} · {scc.units.length} units · {scc.edges} internal pairs
        </button>
        {selected ? <>
          <ul className="architectureCycleUnits">{scc.units.map((unit) => <li key={unit} title={unit}>{short(unit)}</li>)}</ul>
          <div className="architectureSectionHeader">REPRESENTATIVE DIRECTED CYCLES</div>
          {selectedCycles?.paths.map((path, index) => <div className="architectureCycle" key={`${index}:${path.units.join("|")}`}>
            <button type="button" className="architectureCyclePath" aria-pressed={selectedCycle?.path?.units.join("|") === path.units.join("|")} onClick={() => onCycleSelect({ sccId: scc.id, path })}>
              Path {index + 1}: {path.units.map(short).join(" → ")}
            </button>
            <ol>{path.units.slice(0, -1).map((source, segment) => {
              const target = path.units[segment + 1], detail = detailByPair.get(JSON.stringify([source, target]));
              const onCanvas = Boolean(summary?.visiblePairs?.includes(JSON.stringify([source, target])));
              return <li key={`${source}:${target}`}>
                <button type="button" disabled={!onCanvas} onClick={() => onSelectPair(source, target)} title={onCanvas ? "Open the represented Architecture dependency" : detail?.canvasMemberCount ? "This dependency has Canvas members, but the current filter or projection hides them." : "Analysis-only dependency; no matching original Canvas relation is available to open."}>
                  {short(source)} → {short(target)} · {onCanvas ? "Canvas edge" : detail?.canvasMemberCount ? "not displayed" : "analysis-only dependency"}
                </button>
              </li>;
            })}</ol>
          </div>)}
          {selectedCycles?.truncated ? <p>Showing a bounded deterministic sample; more cycles may exist.</p> : null}
          {!selectedCycles?.paths.length ? <p>No directed cycle path found in the report.</p> : null}
        </> : null}
      </div>;
    })}
    {selfLoops.length ? <div className="architectureSelfLoops"><b>Self-loops · not multi-unit SCCs</b><ul>{selfLoops.map((unit) => <li key={unit.unit} title={unit.unit}>{short(unit.unit)} · {unit.selfLoops}</li>)}</ul></div> : null}
  </section>;
}
