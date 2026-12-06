import type { GraphPayload } from "../shared/protocol";
import { resolveExternalDuplicates } from "../shared/semanticProjection";
import type { CallPathAnalysis, RepresentativeCallPath } from "./callPathAnalysis";

export type CallPathVisualState = {
  startId: string;
  endId: string;
  nodeIds: string[];
  edgeIds: string[];
  dataflowEdgeIds: string[];
  selectedPath: RepresentativeCallPath | null;
};

export type CallPathDisplayEdge = { id: string; members?: readonly { id: string }[] };

/** Match projected edges to original call-path IDs for both standalone and aggregated displays. */
export function createCallPathDisplayEdgeRoleResolver(
  visual: Pick<CallPathVisualState, "edgeIds" | "dataflowEdgeIds">,
) {
  const callIds = new Set(visual.edgeIds);
  const dataflowIds = new Set(visual.dataflowEdgeIds);
  return (edge: CallPathDisplayEdge): "call" | "dataflow" | "dim" => {
    if (callIds.has(edge.id) || edge.members?.some((member) => callIds.has(member.id))) return "call";
    if (dataflowIds.has(edge.id) || edge.members?.some((member) => dataflowIds.has(member.id))) return "dataflow";
    return "dim";
  };
}

/** One shared renderer-neutral emphasis model; it only names IDs present in the analysis or GraphPayload. */
export function buildCallPathVisualState(
  analysis: CallPathAnalysis,
  graph: GraphPayload,
  selectedPathIndex: number | null,
  showDataflow: boolean,
  selectedRelationIds: readonly string[] = [],
): CallPathVisualState {
  const selectedPath = selectedPathIndex === null ? null : analysis.representativePaths[selectedPathIndex] ?? null;
  const relationEdges = selectedRelationIds.length ? graph.edges.filter((edge) => selectedRelationIds.includes(edge.id)) : [];
  const aliases = resolveExternalDuplicates(graph).resolution.aliases;
  const displayEndpoint = (id: string) => aliases.get(id) ?? id;
  const nodeIds = relationEdges.length
    ? [...new Set(relationEdges.flatMap((edge) => [displayEndpoint(edge.source), displayEndpoint(edge.target)]))].sort()
    : selectedPath ? [...new Set(selectedPath.nodeIds)] : analysis.reachable ? analysis.nodeIds : [...new Set([analysis.startId, analysis.endId])];
  const edgeIds = relationEdges.length ? relationEdges.map((edge) => edge.id) : selectedPath ? [...new Set(selectedPath.edgeIds)] : analysis.edgeIds;
  const nodeSet = new Set(nodeIds);
  const dataflowEdgeIds = showDataflow
    ? graph.edges.filter((edge) => edge.kind === "dataflow" && nodeSet.has(displayEndpoint(edge.source)) && nodeSet.has(displayEndpoint(edge.target))).map((edge) => edge.id).sort()
    : [];
  return { startId: analysis.startId, endId: analysis.endId, nodeIds, edgeIds, dataflowEdgeIds, selectedPath };
}
