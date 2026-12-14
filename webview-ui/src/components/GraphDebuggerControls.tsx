import { ArrowLeftRight, Check, ChevronDown, ChevronUp, ExternalLink, Play, RotateCcw, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { CallPathAnalysis, CallReachability } from "../../../src/graphDebugger/callPathAnalysis";
import type { EndpointPickingMode } from "../../../src/graphDebugger/endpointPicking";
import type { GraphEdge, GraphNode, GraphPayload } from "../../../src/shared/protocol";
import { isRuntimeEndpointCandidate } from "../../../src/runtime/runtimeObservationPolicy";
import {
  COMPARISON_METRICS, incompleteObservationReason, NO_COMPATIBLE_SAMPLES,
  OBSERVATION_UNCERTAINTY, RELATION_COMPARISON, RELATION_METRICS, UNCERTAINTY_METRICS, UNCERTAINTY_NOTE,
} from "../../../src/shared/runtimeComparisonPresentation";
import "./GraphDebuggerControls.css";

import type { projectObservation, RuntimeObservationView } from "../../../src/graphDebugger/observationProjection";
type Props = {
  mode: "static" | "compare" | "runtime";
  onModeChange: (mode: "static" | "compare" | "runtime") => void;
  projection: ReturnType<typeof projectObservation> | null;
  runtimeState: RuntimeObservationView | null;
  runtimeDebugState: string;
  onRuntimeStart: () => void;
  onRuntimeStep: () => void;
  onRuntimeCancel: () => void;
  followExecution: boolean;
  onToggleFollowExecution: () => void;
  onReturnToExecution: () => void;
  graph?: GraphPayload;
  selectedNode: GraphNode | null;
  startId: string | null;
  endId: string | null;
  analysis: CallPathAnalysis | null;
  reachability: CallReachability | null;
  queryMode: "between" | "from-start" | "to-end" | null;
  pickingEndpoint: EndpointPickingMode | null;
  pickError: string | null;
  hasRun: boolean;
  selectedPathIndex: number | null;
  showDataflow: boolean;
  selectedRelationIds: string[];
  displayedEdgeIds: ReadonlySet<string>;
  graphDepth: number;
  endCandidateIds: ReadonlySet<string>;
  startCandidateIds: ReadonlySet<string>;
  onSetStart: (id: string | null) => void;
  onSetEnd: (id: string | null) => void;
  onTogglePicking: (endpoint: EndpointPickingMode) => void;
  onSwap: () => void;
  onRun: () => void;
  onReset: () => void;
  onShowDataflow: (show: boolean) => void;
  onSelectPath: (index: number | null) => void;
  onSelectRelation: (ids: string[] | null) => void;
  onSelectNode: (id: string) => void;
  onOpenNode: (id: string) => void;
};

const labelOf = (node: GraphNode | undefined) => node ? `${node.name}()` : "Choose a graph symbol";
const supported = (node: GraphNode | null | undefined) => Boolean(node && node.kind !== "file" && node.kind !== "interface");
type Projection = NonNullable<Props["projection"]>;
type MetricKey = keyof typeof COMPARISON_METRICS;

function metricValue(projection: Projection, key: MetricKey) {
  switch (key) {
    case "matchesStatic": return projection.observed.size;
    case "staticOnly": return projection.staticOnly.length;
    case "runtimeOnly": return projection.overlay.length;
    case "unresolvedObservations": return projection.unresolved;
    case "possiblyObservedStaticRelations": return projection.uncertain.size;
  }
}

function ComparisonMetric({ metric, projection }: { metric: MetricKey; projection: Projection | null }) {
  const { label, description } = COMPARISON_METRICS[metric];
  return <div className="graphDebuggerMetric" data-metric={metric}><dt title={description}>{label}</dt><dd>{projection ? metricValue(projection, metric) : "—"}</dd></div>;
}

function selectionMetric(id: string, projection: Projection): MetricKey | undefined {
  if (projection.observed.has(id)) return "matchesStatic";
  if (projection.uncertain.has(id)) return "possiblyObservedStaticRelations";
  if (projection.staticOnly.includes(id)) return "staticOnly";
  if (projection.overlay.some(edge => edge.id === id)) return "runtimeOnly";
}

export function GraphDebuggerControls(props: Props) {
  const { mode, onModeChange, runtimeState, runtimeDebugState, onRuntimeStart, onRuntimeStep, onRuntimeCancel, followExecution, onToggleFollowExecution, onReturnToExecution, graph, selectedNode, startId, endId, analysis, reachability, queryMode, pickingEndpoint, pickError, hasRun, selectedPathIndex, showDataflow, selectedRelationIds, displayedEdgeIds, graphDepth, endCandidateIds, startCandidateIds, onSetStart, onSetEnd, onTogglePicking, onSwap, onRun, onReset, onShowDataflow, onSelectPath, onSelectRelation, onSelectNode, onOpenNode } = props;
  const [showAllPaths, setShowAllPaths] = useState(false);
  const [showAllRelations, setShowAllRelations] = useState(false);
  const [showAllSymbols, setShowAllSymbols] = useState(false);
  const [endpointLimit, setEndpointLimit] = useState(8);
  const nodeById = useMemo(() => new Map((graph?.nodes ?? []).map((node) => [node.id, node])), [graph]);
  const relations = useMemo(() => analysis?.edges ?? reachability?.edges ?? [], [analysis, reachability]);
  const relationById = useMemo(() => new Map(relations.map((edge) => [edge.id, edge])), [relations]);
  const selectedRelations = selectedRelationIds.map((id) => relationById.get(id)).filter((edge): edge is GraphEdge => Boolean(edge));
  const paths = analysis?.representativePaths ?? [];
  const pairReady = Boolean(queryMode === "between" && hasRun && analysis);
  const resultReady = Boolean(hasRun && (analysis || reachability));
  const errorMessage = !hasRun || queryMode !== "between" ? null : !analysis ? "The current GraphPayload no longer contains these endpoints. Choose Start and End again." : null;
  const candidateGroups = [
    ...(startId ? [{ direction: "end" as const, ids: endCandidateIds }] : []),
    ...(endId ? [{ direction: "start" as const, ids: startCandidateIds }] : []),
  ].map((group) => ({ ...group, nodes: (graph?.nodes ?? []).filter((node) => (mode === "static" ? supported(node) : isRuntimeEndpointCandidate(node)) && group.ids.has(node.id)) }));
  const runtimeEndpointsReady = [startId, endId].every(id => Boolean(id && nodeById.get(id) && isRuntimeEndpointCandidate(nodeById.get(id)!)));
  const branchCount = reachability?.branchNodeIds.length ?? 0;
  const mergeCount = reachability?.mergeNodeIds.length ?? 0;

  const status = runtimeState?.status;
  const reason = status === "Incomplete" ? incompleteObservationReason(runtimeState?.reason) : runtimeState?.reason;
  const samples = status === "Cancelled" ? [] : runtimeState?.snapshots ?? [];
  const projection = samples.length ? props.projection : null;
  const observationNotice = !projection ? NO_COMPATIBLE_SAMPLES
    : !samples.some(sample => sample.observation?.relations.length) ? "The compatible stack samples contain no observation relations."
    : null;

  return <div className="graphDebuggerControls">
    <nav className="graphDebuggerModeTabs" aria-label="Graph analysis mode">{(["static", "compare", "runtime"] as const).map((item) => <button type="button" key={item} aria-pressed={mode === item} onClick={() => onModeChange(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}</nav>
    {mode !== "static" ? <section className="graphDebuggerSection graphDebuggerRuntime">
      {mode === "runtime" ? <>
        <div className="graphDebuggerSectionTitle">RUNTIME OBSERVATION</div>
        <div className="graphDebuggerHint">Debug session: {runtimeDebugState}. DAP stops are sampled snapshots, not a complete execution trace.</div>
        <div className="graphDebuggerStatus" role="status">{status ?? "Ready"}{reason ? ` · ${reason}` : ""}</div>
        <div className="graphDebuggerActions"><button className="btnPrimary" type="button" disabled={!runtimeEndpointsReady || runtimeDebugState !== "paused"} onClick={onRuntimeStart}>Observe Start–End</button><button className="smallBtn" type="button" disabled={runtimeState?.status !== "Observing"} onClick={onRuntimeStep}>Step and sample</button><button className="smallBtn" type="button" disabled={!runtimeState || !["Observing", "Waiting for Start"].includes(runtimeState.status ?? "")} onClick={onRuntimeCancel}>Cancel</button></div>
        <div className="graphDebuggerHint">Choose functions or methods in absolute TypeScript or JavaScript source files. Executable source positions are checked when observation starts.</div>
        <div className="graphDebuggerActions"><button className="smallBtn" type="button" aria-pressed={followExecution} onClick={onToggleFollowExecution}>Follow Execution {followExecution ? "On" : "Off"}</button><button className="smallBtn" type="button" onClick={onReturnToExecution}>Return to current frame</button></div>
        <dl className="graphDebuggerMetrics" aria-label="Runtime observation">
          <div className="graphDebuggerMetric"><dt>Stack samples</dt><dd>{projection ? samples.length : "—"}</dd></div>
          <div className="graphDebuggerMetric"><dt>Capture mode</dt><dd>{runtimeState?.captureMode ?? "—"}</dd></div>
          <ComparisonMetric metric="runtimeOnly" projection={projection} />
        </dl>
        <div className="graphDebuggerHint">{COMPARISON_METRICS.runtimeOnly.description}</div>
        {projection && samples.slice(-12).map((entry, index) => <div className="graphDebuggerRelationMember" key={`${entry.snapshot?.observedAt}:${index}`}><strong>{entry.snapshot?.frames?.[0]?.name ?? "Unmapped frame"}</strong><small>{entry.snapshot?.observedAt ?? ""} · {entry.observation?.mappings?.[0]?.status ?? "unmapped"}</small></div>)}
      </> : <>
        <div className="graphDebuggerSectionTitle">STATIC / RUNTIME COMPARISON</div>
        <div className="graphDebuggerStatus" role="status">
          {status ?? "Ready to observe in Runtime"}{reason ? ` · ${reason}` : ""}
          {projection ? ` · ${samples.length} stack ${samples.length === 1 ? "sample" : "samples"}` : ""}
        </div>
        <div className="graphDebuggerMetricHeading">{RELATION_COMPARISON}</div>
        <dl className="graphDebuggerMetrics" aria-label={RELATION_COMPARISON}>
          {RELATION_METRICS.map(metric => <ComparisonMetric key={metric} metric={metric} projection={projection} />)}
        </dl>
        <div className="graphDebuggerHint">{COMPARISON_METRICS.staticOnly.description}</div>
        <div className="graphDebuggerMetricHeading">{OBSERVATION_UNCERTAINTY}</div>
        <dl className="graphDebuggerMetrics" aria-label={OBSERVATION_UNCERTAINTY}>
          {UNCERTAINTY_METRICS.map(metric => <ComparisonMetric key={metric} metric={metric} projection={projection} />)}
        </dl>
        <div className="graphDebuggerHint">{UNCERTAINTY_NOTE}</div>
        <details className="graphDebuggerHint">
          <summary>How these counts are defined</summary>
          <ul>
            {(["matchesStatic", "runtimeOnly", ...UNCERTAINTY_METRICS] as const).map(metric => <li key={metric}>
              <strong>{COMPARISON_METRICS[metric].label}</strong> · {COMPARISON_METRICS[metric].description}
            </li>)}
          </ul>
        </details>
      </>}
      {observationNotice ? <div className="graphDebuggerHint">{observationNotice}</div> : null}
      {startId && endId && !endCandidateIds.has(endId) && <div className="graphDebuggerHint">No static path connects these endpoints at this depth.</div>}
      {projection && <div className="graphDebuggerHint">
        Green · {COMPARISON_METRICS.matchesStatic.label}. Purple dashed · {COMPARISON_METRICS.runtimeOnly.label}.
        {mode === "compare" ? <> Blue · {COMPARISON_METRICS.staticOnly.label}. Amber · Candidate static edge. A grouped edge shows green if any original edge is confirmed, then amber if any is a candidate.</> : null}
      </div>}
      {projection && selectedRelationIds.length > 0 && [...(graph?.edges ?? []), ...projection.overlay].filter(e => selectedRelationIds.includes(e.id)).map(e => {
        const metric = selectionMetric(e.id, projection);
        const label = metric === "possiblyObservedStaticRelations" ? "Candidate static edge"
          : metric ? COMPARISON_METRICS[metric].label : "Outside comparison scope";
        return <div key={e.id} data-edge-id={e.id}>
          {nodeById.get(e.source)?.name} → {nodeById.get(e.target)?.name} · <span title={metric ? COMPARISON_METRICS[metric].description : undefined}>{label}</span>{" "}
          <button className="smallBtn" type="button" onClick={() => onOpenNode(e.source)}>Open caller</button>{" "}
          <button className="smallBtn" type="button" onClick={() => onOpenNode(e.target)}>Open callee</button>
        </div>;
      })}
      {projection?.overlay.map(e => <button className="smallBtn" type="button" key={e.id} aria-pressed={selectedRelationIds.includes(e.id)} onClick={() => onSelectRelation([e.id])}>{nodeById.get(e.source)?.name} → {nodeById.get(e.target)?.name} · {COMPARISON_METRICS.runtimeOnly.label}</button>)}
    </section> : null}
    <div className="graphDebuggerStatic">
    <section className="graphDebuggerSection">
      <div className="graphDebuggerSectionTitle">START / END</div>
      <div className="graphDebuggerEndpoint" data-endpoint="start"><span className="graphDebuggerEndpointTag">START</span><span className="graphDebuggerEndpointName" title={nodeById.get(startId ?? "")?.id}>{labelOf(nodeById.get(startId ?? ""))}</span>{startId ? <button className="iconBtn subtle" type="button" aria-label="Remove Start" title="Remove Start" onClick={() => onSetStart(null)}><X size={14} /></button> : null}</div>
      <div className="graphDebuggerEndpoint" data-endpoint="end"><span className="graphDebuggerEndpointTag">END</span><span className="graphDebuggerEndpointName" title={nodeById.get(endId ?? "")?.id}>{labelOf(nodeById.get(endId ?? ""))}</span>{endId ? <button className="iconBtn subtle" type="button" aria-label="Remove End" title="Remove End" onClick={() => onSetEnd(null)}><X size={14} /></button> : null}</div>
      <div className="graphDebuggerEndpointActions">
        <button className="smallBtn" type="button" aria-pressed={pickingEndpoint === "start"} onClick={() => onTogglePicking("start")}>{pickingEndpoint === "start" ? "Cancel Start pick" : "Pick Start"}</button>
        <button className="smallBtn" type="button" aria-pressed={pickingEndpoint === "end"} onClick={() => onTogglePicking("end")}>{pickingEndpoint === "end" ? "Cancel End pick" : "Pick End"}</button>
      </div>
      {pickingEndpoint ? <div className="graphDebuggerHint" role="status">Click a valid graph symbol to set {pickingEndpoint.toUpperCase()}. Press Esc to cancel. {mode !== "static" ? "Choose any callable symbol." : pickingEndpoint === "start" && endId ? "Only symbols that can reach the current End are available." : pickingEndpoint === "end" && startId ? "Only symbols reachable from the current Start are available." : "Choose any supported callable symbol in the current graph."}</div> : null}
      {pickError ? <div className="graphDebuggerStatus graphDebuggerStatus--unknown" role="alert">{pickError}</div> : null}
      {candidateGroups.length ? <div className="graphDebuggerCandidates">
        <div className="graphDebuggerHint">Endpoint candidates use directed calls/constructs from the current GraphPayload (Graph Depth: {graphDepth}); collapsed canvas groups do not remove candidates.</div>
        {candidateGroups.map(({ direction, nodes }) => <div className="graphDebuggerCandidateGroup" data-candidate-direction={direction} key={direction}>
          <div className="graphDebuggerSectionTitle">{direction === "end" ? "REACHABLE END CANDIDATES" : "START CANDIDATES THAT REACH END"}</div>
          {nodes.length ? <>{nodes.slice(0, endpointLimit).map((candidate) => <button className="graphDebuggerCandidate" type="button" key={candidate.id} aria-label={`Set ${candidate.name} as ${direction === "end" ? "End" : "Start"}`} onClick={() => direction === "end" ? onSetEnd(candidate.id) : onSetStart(candidate.id)}><span>{candidate.name}</span><small>{candidate.kind} · {direction === "end" ? "Set End" : "Set Start"}</small></button>)}
            {nodes.length > 8 ? <button className="graphDebuggerMore" type="button" onClick={() => setEndpointLimit((value) => value >= nodes.length ? 8 : Math.min(nodes.length, value + 8))}>{endpointLimit >= nodes.length ? "Show fewer candidates" : `Show more candidates (${Math.min(endpointLimit, nodes.length)} of ${nodes.length})`}</button> : null}</> : <div className="graphDebuggerHint">No callable symbols are reachable in this direction within the current GraphPayload.</div>}
        </div>)}
      </div> : null}
      <div className="graphDebuggerActions">
        <button className="smallBtn" type="button" disabled={!startId || !endId} onClick={onSwap}><ArrowLeftRight size={13} /> Swap</button>
        {mode === "static" && <button className="btnPrimary" type="button" disabled={!startId && !endId} onClick={onRun}><Play size={13} /> {startId && endId ? "Explore paths" : startId ? "Explore forward" : "Explore reverse"}</button>}
        <button className="smallBtn" type="button" onClick={onReset}><RotateCcw size={13} /> Reset</button>
      </div>
      {selectedNode && !supported(selectedNode) ? <div className="graphDebuggerHint">Select a function, method, constructor class, or resolved external symbol.</div> : null}
      {errorMessage ? <div className="graphDebuggerStatus graphDebuggerStatus--unknown" role="status">{errorMessage}</div> : null}
    </section>

    {mode === "static" && <><section className="graphDebuggerSection">
      <div className="graphDebuggerSectionTitle">PATH STATUS</div>
      {startId && endId && startId === endId ? <div className="graphDebuggerStatus graphDebuggerStatus--unknown" role="status">START and END are the same symbol. Static analysis only finds a path from a symbol to itself when it is part of a call cycle (recursion); otherwise the result is empty. In Runtime, observing the same symbol is valid: it is reached in a single stop.</div> : null}
      {!hasRun ? <div className="graphDebuggerHint">{startId && endId ? "Candidate highlighting is a preview. Explore paths to analyze the current static call graph." : startId ? "Candidate highlighting previews symbols reachable from Start. Explore forward to analyze this region." : endId ? "Candidate highlighting previews callers that can reach End. Explore reverse to analyze this region." : "Set Start, End, or both to explore the current static call graph."}</div> : !analysis && !reachability ? null : analysis ? analysis.reachable ? <div className="graphDebuggerStatus graphDebuggerStatus--reachable"><Check size={14} /> Possible call path found in the current graph.</div> : <div className="graphDebuggerStatus graphDebuggerStatus--unknown">No path found in the current graph. This does not establish that no project-wide path exists.</div> : <div className="graphDebuggerStatus graphDebuggerStatus--reachable"><Check size={14} /> {queryMode === "from-start" ? "Forward exploration complete." : "Reverse exploration complete."} Reachability is limited to the current GraphPayload.</div>}
      {pairReady && analysis ? <><div className="graphDebuggerSummary"><span><b>{analysis.nodeIds.length}</b> related symbols</span><span><b>{analysis.edgeIds.length}</b> original call relations</span><span><b>{analysis.branchNodeIds.length}</b> branch points</span><span><b>{analysis.mergeNodeIds.length}</b> merge points</span><span><b>{analysis.cyclicComponents.length}</b> cyclic components</span></div><div className="graphDebuggerHint">Possible static relations only · Graph Depth {analysis.graphDepth} · current graph, not project-wide.</div>{analysis.truncated ? <div className="graphDebuggerHint">Representative path samples are bounded; shown paths are not a complete enumeration.</div> : null}</> : null}
      {resultReady && reachability ? <><div className="graphDebuggerSummary"><span><b>{reachability.nodeIds.length}</b> reachable symbols</span><span><b>{reachability.edgeIds.length}</b> original call relations</span><span><b>{branchCount}</b> branch points</span><span><b>{mergeCount}</b> merge points</span></div><div className="graphDebuggerHint">Possible static {queryMode === "from-start" ? "forward" : "reverse"} relations only · Graph Depth {reachability.graphDepth} · current graph, not project-wide.</div></> : null}
    </section>

    {pairReady && analysis ? <section className="graphDebuggerSection">
      <div className="graphDebuggerSectionTitle">REPRESENTATIVE CALL PATHS</div>
      {paths.length ? <>{(showAllPaths ? paths : paths.slice(0, 5)).map((path, index) => <div className="graphDebuggerPath" key={`${path.edgeIds.join("|")}:${index}`}><button type="button" className="graphDebuggerPathSelect" aria-pressed={selectedPathIndex === index} onClick={() => onSelectPath(selectedPathIndex === index ? null : index)} title="Focus this representative path"><span className="graphDebuggerPathIndex">{index + 1}</span><span className="graphDebuggerPathText">{path.nodeIds.map((id) => labelOf(nodeById.get(id))).join(" → ")}</span></button><div className="graphDebuggerPathActions">{path.nodeIds.map((id, nodeIndex) => <button type="button" key={`${id}:${nodeIndex}`} onClick={() => onSelectNode(id)} title={nodeById.get(id)?.id}>{nodeById.get(id)?.name ?? id}</button>)}</div></div>)}{paths.length > 5 ? <button className="graphDebuggerMore" type="button" onClick={() => setShowAllPaths((value) => !value)}>{showAllPaths ? <><ChevronUp size={13} /> Show fewer</> : <><ChevronDown size={13} /> Show all {paths.length} sampled paths</>}</button> : null}</> : <div className="graphDebuggerHint">No representative call path is available in the current analysis scope.</div>}
    </section> : null}

    {resultReady && reachability ? <section className="graphDebuggerSection">
      <div className="graphDebuggerSectionTitle">{queryMode === "from-start" ? "FORWARD REACHABLE SYMBOLS" : "CALLERS THAT REACH END"} <span>{reachability.nodeIds.length}</span></div>
      {(showAllSymbols ? reachability.nodeIds : reachability.nodeIds.slice(0, 20)).map((id) => {
        const node = nodeById.get(id);
        return node ? <div className="graphDebuggerRelationMember" key={id}><strong>{labelOf(node)}</strong><small>{node.kind} · {node.file ?? ""}</small><div><button type="button" onClick={() => onSelectNode(id)}>Select and focus</button><button type="button" onClick={() => onOpenNode(id)}><ExternalLink size={12} /> Open source</button></div></div> : null;
      })}
      {reachability.nodeIds.length > 20 ? <button className="graphDebuggerMore" type="button" onClick={() => setShowAllSymbols((value) => !value)}>{showAllSymbols ? "Show fewer symbols" : `Show all ${reachability.nodeIds.length} symbols`}</button> : null}
    </section> : null}

    {resultReady ? <>
      <section className="graphDebuggerSection">
        <div className="graphDebuggerSectionTitle">{queryMode === "from-start" ? "FORWARD RELATIONS" : queryMode === "to-end" ? "REVERSE RELATIONS" : "RELATED RELATIONS"} <span>{relations.length}</span></div>
        {queryMode === "between" ? <label className="graphDebuggerDataflow"><input type="checkbox" checked={showDataflow} onChange={(event) => onShowDataflow(event.target.checked)} /> Include available Dataflow as context</label> : null}
        {selectedRelations.length ? <div className="graphDebuggerRelationDetail"><button className="graphDebuggerBack" type="button" onClick={() => onSelectRelation(null)}>Back to {queryMode === "between" ? "path" : "exploration"}</button><div className="graphDebuggerHint">GraphEdge IDs are static analyzer relations. Call-site locations are not present in this payload.</div>{selectedRelations.map((edge) => <div className="graphDebuggerRelationMember" key={edge.id}><strong>{labelOf(nodeById.get(edge.source))} → {labelOf(nodeById.get(edge.target))}</strong><small>{edge.kind}{edge.label ? ` · ${edge.label}` : ""} · {edge.id}</small><div><button type="button" onClick={() => onOpenNode(edge.source)}><ExternalLink size={12} /> Caller declaration</button><button type="button" onClick={() => onOpenNode(edge.target)}><ExternalLink size={12} /> Callee declaration</button></div></div>)}</div> : <>
          {(showAllRelations ? relations : relations.slice(0, 12)).map((edge) => <button className="graphDebuggerRelation" type="button" key={edge.id} onClick={() => onSelectRelation([edge.id])} title={edge.id}><span>{labelOf(nodeById.get(edge.source))} → {labelOf(nodeById.get(edge.target))}</span><small>{edge.kind}{edge.label ? ` · ${edge.label}` : ""}</small><em data-displayed={displayedEdgeIds.has(edge.id)}>{displayedEdgeIds.has(edge.id) ? "Canvas" : "Not drawn"}</em></button>)}
          {relations.length > 12 ? <button className="graphDebuggerMore" type="button" onClick={() => setShowAllRelations((value) => !value)}>{showAllRelations ? "Show fewer" : `Show all ${relations.length} relations`}</button> : null}
          {relations.length === 0 ? <div className="graphDebuggerHint">No call relations participate in this exploration.</div> : null}
        </>}
      </section>
      <section className="graphDebuggerSection graphDebuggerScope"><div className="graphDebuggerSectionTitle">SCOPE &amp; LIMITATIONS</div><p>Static analysis shows possible calls in the current GraphPayload. It does not show runtime execution, call counts, execution order, or call-site positions.</p>{analysis?.truncated ? <p>The representative path search reached a configured limit.</p> : null}{relations.some((edge) => !displayedEdgeIds.has(edge.id)) ? <p>Some analyzed relations are filtered, collapsed, or unavailable in the current projection.</p> : null}</section>
    </> : null}
    </>}
    </div>
  </div>;
}
