import type { GraphPayload } from "../shared/protocol";
import type { CallPathAnalysis, RepresentativeCallPath } from "./callPathAnalysis";

export type CallPathVisualState = {
  startId: string;
  endId: string;
  nodeIds: string[];
  edgeIds: string[];
  dataflowEdgeIds: string[];
  selectedPath: RepresentativeCallPath | null;
};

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
  const nodeIds = relationEdges.length
    ? [...new Set(relationEdges.flatMap((edge) => [edge.source, edge.target]))].sort()
    : selectedPath ? [...new Set(selectedPath.nodeIds)] : analysis.reachable ? analysis.nodeIds : [...new Set([analysis.startId, analysis.endId])];
  const edgeIds = relationEdges.length ? relationEdges.map((edge) => edge.id) : selectedPath ? [...new Set(selectedPath.edgeIds)] : analysis.edgeIds;
  const nodeSet = new Set(nodeIds);
  const dataflowEdgeIds = showDataflow
    ? graph.edges.filter((edge) => edge.kind === "dataflow" && nodeSet.has(edge.source) && nodeSet.has(edge.target)).map((edge) => edge.id).sort()
    : [];
  return { startId: analysis.startId, endId: analysis.endId, nodeIds, edgeIds, dataflowEdgeIds, selectedPath };
}
