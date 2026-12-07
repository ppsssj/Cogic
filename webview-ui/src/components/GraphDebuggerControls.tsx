import { ArrowLeftRight, Check, ChevronDown, ChevronUp, ExternalLink, Play, RotateCcw, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { CallPathAnalysis } from "../../../src/graphDebugger/callPathAnalysis";
import type { GraphEdge, GraphNode, GraphPayload } from "../../../src/shared/protocol";
import "./GraphDebuggerControls.css";

type Props = {
  graph?: GraphPayload;
  selectedNode: GraphNode | null;
  startId: string | null;
  endId: string | null;
  analysis: CallPathAnalysis | null;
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

export function GraphDebuggerControls(props: Props) {
  const { graph, selectedNode, startId, endId, analysis, hasRun, selectedPathIndex, showDataflow, selectedRelationIds, displayedEdgeIds, graphDepth, endCandidateIds, startCandidateIds, onSetStart, onSetEnd, onSwap, onRun, onReset, onShowDataflow, onSelectPath, onSelectRelation, onSelectNode, onOpenNode } = props;
  const [showAllPaths, setShowAllPaths] = useState(false);
  const [showAllRelations, setShowAllRelations] = useState(false);
  const [endpointLimit, setEndpointLimit] = useState(8);
  const nodeById = useMemo(() => new Map((graph?.nodes ?? []).map((node) => [node.id, node])), [graph]);
  const relationById = useMemo(() => new Map((analysis?.edges ?? []).map((edge) => [edge.id, edge])), [analysis]);
  const paths = analysis?.representativePaths ?? [];
  const relations = analysis?.edges ?? [];
  const selectedRelations = selectedRelationIds.map((id) => relationById.get(id)).filter((edge): edge is GraphEdge => Boolean(edge));
  const endpointReady = Boolean(startId && endId && hasRun && analysis);
  const errorMessage = !hasRun ? null : !analysis ? "The current GraphPayload no longer contains these endpoints. Choose Start and End again." : null;
  const candidateGroups = [
    ...(startId ? [{ direction: "end" as const, ids: endCandidateIds }] : []),
    ...(endId ? [{ direction: "start" as const, ids: startCandidateIds }] : []),
  ].map((group) => ({ ...group, nodes: (graph?.nodes ?? []).filter((node) => supported(node) && group.ids.has(node.id)) }));
  const canSetStart = supported(selectedNode) && (!endId || startCandidateIds.has(selectedNode!.id));
  const canSetEnd = supported(selectedNode) && (!startId || endCandidateIds.has(selectedNode!.id));

  return <div className="graphDebuggerControls">
    <section className="graphDebuggerSection">
      <div className="graphDebuggerSectionTitle">START / END</div>
      <div className="graphDebuggerEndpoint" data-endpoint="start">
        <span className="graphDebuggerEndpointTag">START</span>
        <span className="graphDebuggerEndpointName" title={nodeById.get(startId ?? "")?.id}>{labelOf(nodeById.get(startId ?? ""))}</span>
        {startId ? <button className="iconBtn subtle" type="button" aria-label="Remove Start" title="Remove Start" onClick={() => onSetStart(null)}><X size={14} /></button> : null}
      </div>
      <div className="graphDebuggerEndpoint" data-endpoint="end">
        <span className="graphDebuggerEndpointTag">END</span>
        <span className="graphDebuggerEndpointName" title={nodeById.get(endId ?? "")?.id}>{labelOf(nodeById.get(endId ?? ""))}</span>
        {endId ? <button className="iconBtn subtle" type="button" aria-label="Remove End" title="Remove End" onClick={() => onSetEnd(null)}><X size={14} /></button> : null}
      </div>
      <div className="graphDebuggerEndpointActions">
        <button className="smallBtn" type="button" disabled={!canSetStart} title={selectedNode && !canSetStart && supported(selectedNode) ? "This symbol cannot reach the current End in this GraphPayload." : undefined} onClick={() => selectedNode && onSetStart(selectedNode.id)}>Use selected as Start</button>
        <button className="smallBtn" type="button" disabled={!canSetEnd} title={selectedNode && !canSetEnd && supported(selectedNode) ? "This symbol is not reachable from the current Start in this GraphPayload." : undefined} onClick={() => selectedNode && onSetEnd(selectedNode.id)}>Use selected as End</button>
      </div>
      {candidateGroups.length ? <div className="graphDebuggerCandidates">
        <div className="graphDebuggerHint">Endpoint candidates use directed calls/constructs. They are derived from the current GraphPayload (Graph Depth setting: {graphDepth}) and remain selectable when their canvas group is collapsed.</div>
        {candidateGroups.map(({ direction, nodes }) => <div className="graphDebuggerCandidateGroup" data-candidate-direction={direction} key={direction}>
          <div className="graphDebuggerSectionTitle">{direction === "end" ? "REACHABLE END CANDIDATES" : "START CANDIDATES THAT REACH END"}</div>
          {nodes.length ? <>
            {nodes.slice(0, endpointLimit).map((candidate) => <button className="graphDebuggerCandidate" type="button" key={candidate.id} aria-label={`Set ${candidate.name} as ${direction === "end" ? "End" : "Start"}`} onClick={() => direction === "end" ? onSetEnd(candidate.id) : onSetStart(candidate.id)}>
              <span>{candidate.name}</span><small>{candidate.kind} · {direction === "end" ? "Set End" : "Set Start"}</small>
            </button>)}
            {nodes.length > 8 ? <button className="graphDebuggerMore" type="button" onClick={() => setEndpointLimit((value) => value >= nodes.length ? 8 : Math.min(nodes.length, value + 8))}>{endpointLimit >= nodes.length ? "Show fewer candidates" : `Show more candidates (${Math.min(endpointLimit, nodes.length)} of ${nodes.length})`}</button> : null}
          </> : <div className="graphDebuggerHint">No callable symbols are reachable in this direction within the current GraphPayload.</div>}
        </div>)}
      </div> : null}
      <div className="graphDebuggerActions">
        <button className="smallBtn" type="button" disabled={!startId || !endId} onClick={onSwap}><ArrowLeftRight size={13} /> Swap</button>
        <button className="btnPrimary" type="button" disabled={!startId || !endId} onClick={onRun}><Play size={13} /> Explore paths</button>
        <button className="smallBtn" type="button" onClick={onReset}><RotateCcw size={13} /> Reset</button>
      </div>
      {selectedNode && !supported(selectedNode) ? <div className="graphDebuggerHint">Select a function, method, constructor class, or resolved external symbol.</div> : null}
      {errorMessage ? <div className="graphDebuggerStatus graphDebuggerStatus--unknown" role="status">{errorMessage}</div> : null}
    </section>

    <section className="graphDebuggerSection">
      <div className="graphDebuggerSectionTitle">PATH STATUS</div>
      {!hasRun ? <div className="graphDebuggerHint">{startId ? "Choose an End from the reachable candidates, then explore the current static call graph." : endId ? "Choose a Start from the callers that can reach this End, then explore the current static call graph." : "Set Start and End to explore the current static call graph."}</div> : !analysis ? null : analysis.reachable ? <div className="graphDebuggerStatus graphDebuggerStatus--reachable"><Check size={14} /> Possible call path found in the current graph.</div> : <div className="graphDebuggerStatus graphDebuggerStatus--unknown">No path found in the current graph. This does not establish that no project-wide path exists.</div>}
      {endpointReady && analysis ? <>
        <div className="graphDebuggerSummary">
          <span><b>{analysis.nodeIds.length}</b> related symbols</span>
          <span><b>{analysis.edgeIds.length}</b> original call relations</span>
          <span><b>{analysis.branchNodeIds.length}</b> branch points</span>
          <span><b>{analysis.mergeNodeIds.length}</b> merge points</span>
          <span><b>{analysis.cyclicComponents.length}</b> cyclic component{analysis.cyclicComponents.length === 1 ? "" : "s"}</span>
        </div>
        <div className="graphDebuggerHint">Possible static relations only · Graph Depth {analysis.graphDepth} · current graph, not project-wide.</div>
        {analysis.truncated ? <div className="graphDebuggerHint">Representative path samples are bounded; the shown paths are not a complete enumeration.</div> : null}
      </> : null}
    </section>

    {endpointReady && analysis ? <>
      <section className="graphDebuggerSection">
        <div className="graphDebuggerSectionTitle">REPRESENTATIVE CALL PATHS</div>
        {paths.length ? <>
          {(showAllPaths ? paths : paths.slice(0, 5)).map((path, index) => <div className="graphDebuggerPath" key={`${path.edgeIds.join("|")}:${index}`}>
            <button type="button" className="graphDebuggerPathSelect" aria-pressed={selectedPathIndex === index} onClick={() => onSelectPath(selectedPathIndex === index ? null : index)} title="Focus this representative path">
              <span className="graphDebuggerPathIndex">{index + 1}</span>
              <span className="graphDebuggerPathText">{path.nodeIds.map((id) => labelOf(nodeById.get(id))).join(" → ")}</span>
            </button>
            <div className="graphDebuggerPathActions">
              {path.nodeIds.map((id, nodeIndex) => <button type="button" key={`${id}:${nodeIndex}`} onClick={() => onSelectNode(id)} title={nodeById.get(id)?.id}>{nodeById.get(id)?.name ?? id}</button>)}
            </div>
          </div>)}
          {paths.length > 5 ? <button className="graphDebuggerMore" type="button" onClick={() => setShowAllPaths((value) => !value)}>{showAllPaths ? <><ChevronUp size={13} /> Show fewer</> : <><ChevronDown size={13} /> Show all {paths.length} sampled paths</>}</button> : null}
        </> : <div className="graphDebuggerHint">No representative call path is available in the current analysis scope.</div>}
      </section>

      <section className="graphDebuggerSection">
        <div className="graphDebuggerSectionTitle">RELATED RELATIONS <span>{relations.length}</span></div>
        <label className="graphDebuggerDataflow"><input type="checkbox" checked={showDataflow} onChange={(event) => onShowDataflow(event.target.checked)} /> Include available Dataflow as context</label>
        {selectedRelations.length ? <div className="graphDebuggerRelationDetail">
          <button className="graphDebuggerBack" type="button" onClick={() => onSelectRelation(null)}>← Back to path</button>
          <div className="graphDebuggerHint">GraphEdge IDs are static analyzer relations. Call-site locations are not present in this payload.</div>
          {selectedRelations.map((edge) => <div className="graphDebuggerRelationMember" key={edge.id}>
            <strong>{labelOf(nodeById.get(edge.source))} → {labelOf(nodeById.get(edge.target))}</strong>
            <small>{edge.kind}{edge.label ? ` · ${edge.label}` : ""} · {edge.id}</small>
            <div><button type="button" onClick={() => onOpenNode(edge.source)}><ExternalLink size={12} /> Caller declaration</button><button type="button" onClick={() => onOpenNode(edge.target)}><ExternalLink size={12} /> Callee declaration</button></div>
          </div>)}
        </div> : <>
          {(showAllRelations ? relations : relations.slice(0, 12)).map((edge) => <button className="graphDebuggerRelation" type="button" key={edge.id} onClick={() => onSelectRelation([edge.id])} title={edge.id}>
            <span>{labelOf(nodeById.get(edge.source))} → {labelOf(nodeById.get(edge.target))}</span>
            <small>{edge.kind}{edge.label ? ` · ${edge.label}` : ""}</small>
            <em data-displayed={displayedEdgeIds.has(edge.id)}>{displayedEdgeIds.has(edge.id) ? "Canvas" : "Not drawn"}</em>
          </button>)}
          {relations.length > 12 ? <button className="graphDebuggerMore" type="button" onClick={() => setShowAllRelations((value) => !value)}>{showAllRelations ? "Show fewer" : `Show all ${relations.length} relations`}</button> : null}
          {relations.length === 0 ? <div className="graphDebuggerHint">No call relations participate in this path scope.</div> : null}
        </>}
      </section>

      <section className="graphDebuggerSection graphDebuggerScope">
        <div className="graphDebuggerSectionTitle">SCOPE &amp; LIMITATIONS</div>
        <p>Static analysis shows possible calls in the current GraphPayload. It does not show runtime execution, call counts, execution order, or call-site positions.</p>
        {analysis.truncated ? <p>The representative path search reached a configured limit.</p> : null}
        {analysis.edgeIds.some((id) => !displayedEdgeIds.has(id)) ? <p>Some analyzed relations are filtered, collapsed, or unavailable in the current projection.</p> : null}
      </section>
    </> : null}
  </div>;
}
