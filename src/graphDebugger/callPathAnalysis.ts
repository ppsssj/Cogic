import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import { resolveExternalDuplicates } from "../shared/semanticProjection";

export type RepresentativeCallPath = { nodeIds: string[]; edgeIds: string[] };
export type CallPathAnalysis = {
  startId: string;
  endId: string;
  graphDepth: number;
  reachable: boolean;
  nodeIds: string[];
  edges: GraphEdge[];
  edgeIds: string[];
  branchNodeIds: string[];
  mergeNodeIds: string[];
  cyclicComponents: string[][];
  representativePaths: RepresentativeCallPath[];
  truncated: boolean;
  searchSteps: number;
};

export type CallPathAnalysisResult =
  | { ok: true; analysis: CallPathAnalysis }
  | { ok: false; reason: "missing-start" | "missing-end" | "unsupported-start" | "unsupported-end" };

export type CallPathLimits = { maxRepresentativePaths?: number; maxPathLength?: number; maxSearchSteps?: number };
export type CallPathDirection = "forward" | "reverse";
export type CallReachability = {
  endpointId: string;
  direction: CallPathDirection;
  graphDepth: number;
  nodeIds: string[];
  edges: GraphEdge[];
  edgeIds: string[];
  branchNodeIds: string[];
  mergeNodeIds: string[];
};
export type CallReachabilityResult =
  | { ok: true; reachability: CallReachability }
  | { ok: false; reason: "missing-endpoint" | "unsupported-endpoint" };

/** Keep endpoint IDs only while they still exist in the current payload. */
export function retainCallPathEndpoints(graph: GraphPayload, startId: string | null, endId: string | null) {
  const nodeIds = new Set(graph.nodes.map((node) => node.id));
  return {
    startId: startId && nodeIds.has(startId) ? startId : null,
    endId: endId && nodeIds.has(endId) ? endId : null,
  };
}

const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const isCallableEndpoint = (node: GraphNode) => node.kind !== "file" && node.kind !== "interface";
const isCallPathEdge = (edge: GraphEdge) => edge.kind === "calls" || edge.kind === "constructs";
const isStaticPathEdge = (edge: GraphEdge) => isCallPathEdge(edge) && !(edge.kind === "calls" && (edge.label === "jsx" || edge.jsx));

/** Find all callable symbols reachable from (or able to reach) one endpoint in this GraphPayload. */
export function analyzeCallReachability(
  graph: GraphPayload,
  endpointId: string,
  direction: CallPathDirection,
  graphDepth = 0,
): CallReachabilityResult {
  const resolved = resolveExternalDuplicates(graph);
  const analysisGraph = resolved.graph ?? graph;
  const analysisEndpointId = resolved.resolution.aliases.get(endpointId) ?? endpointId;
  const nodeById = new Map(analysisGraph.nodes.map((node) => [node.id, node]));
  const endpoint = nodeById.get(analysisEndpointId);
  if (!endpoint) return { ok: false, reason: "missing-endpoint" };
  if (!isCallableEndpoint(endpoint)) return { ok: false, reason: "unsupported-endpoint" };

  const eligibleEdges = analysisGraph.edges.filter((edge) =>
    isStaticPathEdge(edge) && nodeById.has(edge.source) && nodeById.has(edge.target));
  const adjacency = new Map<string, GraphEdge[]>();
  for (const edge of eligibleEdges) {
    const key = direction === "forward" ? edge.source : edge.target;
    const list = adjacency.get(key) ?? [];
    list.push(edge);
    adjacency.set(key, list);
  }
  for (const list of adjacency.values()) {
    list.sort((a, b) => compare(direction === "forward" ? a.target : a.source, direction === "forward" ? b.target : b.source) || compare(a.kind, b.kind) || compare(a.id, b.id));
  }

  const nodeIds = new Set([analysisEndpointId]);
  const queue = [analysisEndpointId];
  const edges: GraphEdge[] = [];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    for (const edge of adjacency.get(queue[cursor]) ?? []) {
      const next = direction === "forward" ? edge.target : edge.source;
      edges.push(edge);
      if (!nodeIds.has(next)) { nodeIds.add(next); queue.push(next); }
    }
  }
  edges.sort((a, b) => compare(a.source, b.source) || compare(a.target, b.target) || compare(a.kind, b.kind) || compare(a.id, b.id));
  const outgoingTargets = new Map<string, Set<string>>(), incomingSources = new Map<string, Set<string>>();
  for (const edge of edges) {
    const targets = outgoingTargets.get(edge.source) ?? new Set<string>(); targets.add(edge.target); outgoingTargets.set(edge.source, targets);
    const sources = incomingSources.get(edge.target) ?? new Set<string>(); sources.add(edge.source); incomingSources.set(edge.target, sources);
  }
  return { ok: true, reachability: {
    endpointId: analysisEndpointId,
    direction,
    graphDepth: Math.max(0, Math.floor(graphDepth)),
    nodeIds: [...nodeIds].sort(compare),
    edges,
    edgeIds: edges.map((edge) => edge.id),
    branchNodeIds: [...outgoingTargets].filter(([, targets]) => targets.size > 1).map(([id]) => id).sort(compare),
    mergeNodeIds: [...incomingSources].filter(([, sources]) => sources.size > 1).map(([id]) => id).sort(compare),
  } };
}

/** True when `candidateId` is in the endpoint's directed static reachability set. */
export function isCallPathEndpointReachable(
  graph: GraphPayload,
  endpointId: string,
  candidateId: string,
  direction: CallPathDirection,
) {
  const result = analyzeCallReachability(graph, endpointId, direction);
  if (!result.ok) return false;
  const resolved = resolveExternalDuplicates(graph);
  const candidate = resolved.resolution.aliases.get(candidateId) ?? candidateId;
  const candidateNode = resolved.graph?.nodes.find((node) => node.id === candidate) ?? graph.nodes.find((node) => node.id === candidate);
  return Boolean(candidateNode && isCallableEndpoint(candidateNode) && result.reachability.nodeIds.includes(candidate));
}

/**
 * Find the directed subgraph that can participate in a path from start to end in the current graph.
 * This is a static possibility model, not a runtime execution trace or a complete simple-path listing.
 */
export function analyzeCallPaths(
  graph: GraphPayload,
  startId: string,
  endId: string,
  graphDepth: number,
  limits: CallPathLimits = {},
): CallPathAnalysisResult {
  // Match Canvas' proven external-symbol projection so calls from one analyzed file
  // connect to the corresponding declaration node from another analyzed file.
  // Relation IDs and original GraphPayload remain intact for Inspector details.
  const resolved = resolveExternalDuplicates(graph);
  const analysisGraph = resolved.graph ?? graph;
  const analysisStartId = resolved.resolution.aliases.get(startId) ?? startId;
  const analysisEndId = resolved.resolution.aliases.get(endId) ?? endId;
  const nodeById = new Map(analysisGraph.nodes.map((node) => [node.id, node]));
  const start = nodeById.get(analysisStartId), end = nodeById.get(analysisEndId);
  if (!start) return { ok: false, reason: "missing-start" };
  if (!end) return { ok: false, reason: "missing-end" };
  if (!isCallableEndpoint(start)) return { ok: false, reason: "unsupported-start" };
  if (!isCallableEndpoint(end)) return { ok: false, reason: "unsupported-end" };

  const edges = analysisGraph.edges.filter((edge) =>
    isStaticPathEdge(edge) &&
    nodeById.has(edge.source) && nodeById.has(edge.target));
  const edgeOrder = (a: GraphEdge, b: GraphEdge) => compare(a.target, b.target) || compare(a.kind, b.kind) || compare(a.id, b.id);
  const outgoing = new Map<string, GraphEdge[]>(), incoming = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    const out = outgoing.get(edge.source) ?? []; out.push(edge); outgoing.set(edge.source, out);
    const inc = incoming.get(edge.target) ?? []; inc.push(edge); incoming.set(edge.target, inc);
  }
  for (const list of outgoing.values()) list.sort(edgeOrder);
  for (const list of incoming.values()) list.sort((a, b) => compare(a.source, b.source) || compare(a.kind, b.kind) || compare(a.id, b.id));

  const reachableFrom = (origin: string, adjacency: Map<string, GraphEdge[]>, next: (edge: GraphEdge) => string) => {
    const reached = new Set<string>([origin]), queue = [origin];
    for (let cursor = 0; cursor < queue.length; cursor++) {
      for (const edge of adjacency.get(queue[cursor]) ?? []) {
        const id = next(edge);
        if (!reached.has(id)) { reached.add(id); queue.push(id); }
      }
    }
    return reached;
  };
  const forward = reachableFrom(analysisStartId, outgoing, (edge) => edge.target);
  const backward = reachableFrom(analysisEndId, incoming, (edge) => edge.source);
  const relevantNodeSet = new Set([...forward].filter((id) => backward.has(id)));
  const reachable = relevantNodeSet.has(analysisStartId);
  const relevantNodes = [...relevantNodeSet].sort(compare);
  const relevantEdges = reachable ? edges.filter((edge) => relevantNodeSet.has(edge.source) && relevantNodeSet.has(edge.target)).sort((a, b) => compare(a.source, b.source) || edgeOrder(a, b)) : [];
  const relevantOutgoing = new Map<string, GraphEdge[]>(), relevantIncoming = new Map<string, GraphEdge[]>();
  for (const edge of relevantEdges) {
    const out = relevantOutgoing.get(edge.source) ?? []; out.push(edge); relevantOutgoing.set(edge.source, out);
    const inc = relevantIncoming.get(edge.target) ?? []; inc.push(edge); relevantIncoming.set(edge.target, inc);
  }
  const branchNodeIds = relevantNodes.filter((id) => new Set((relevantOutgoing.get(id) ?? []).map((edge) => edge.target)).size > 1);
  const mergeNodeIds = relevantNodes.filter((id) => new Set((relevantIncoming.get(id) ?? []).map((edge) => edge.source)).size > 1);
  // Parallel original relations between the same symbols are one topology step for representative paths.
  // All original IDs remain in `edgeIds` and are available to the relation details.
  const pathOutgoing = new Map<string, GraphEdge[]>();
  for (const [source, list] of relevantOutgoing) {
    const byTarget = new Map<string, GraphEdge[]>();
    for (const edge of list) byTarget.set(edge.target, [...(byTarget.get(edge.target) ?? []), edge]);
    pathOutgoing.set(source, [...byTarget.values()].map((members) => members[0]));
  }

  // Iterative Kosaraju avoids recursion depth limits on large project graphs.
  const visited = new Set<string>(), finish: string[] = [];
  for (const root of relevantNodes) {
    if (visited.has(root)) continue;
    visited.add(root);
    const stack: Array<{ id: string; index: number; next: string[] }> = [{ id: root, index: 0, next: (relevantOutgoing.get(root) ?? []).map((edge) => edge.target) }];
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (top.index < top.next.length) {
        const next = top.next[top.index++];
        if (!visited.has(next)) { visited.add(next); stack.push({ id: next, index: 0, next: (relevantOutgoing.get(next) ?? []).map((edge) => edge.target) }); }
      } else { finish.push(top.id); stack.pop(); }
    }
  }
  const componentSeen = new Set<string>(), cyclicComponents: string[][] = [];
  for (let index = finish.length - 1; index >= 0; index--) {
    const root = finish[index];
    if (componentSeen.has(root)) continue;
    const component: string[] = [], stack = [root]; componentSeen.add(root);
    while (stack.length) {
      const id = stack.pop()!; component.push(id);
      for (const edge of relevantIncoming.get(id) ?? []) if (!componentSeen.has(edge.source)) { componentSeen.add(edge.source); stack.push(edge.source); }
    }
    component.sort(compare);
    if (component.length > 1 || (relevantOutgoing.get(root) ?? []).some((edge) => edge.target === root)) cyclicComponents.push(component);
  }
  cyclicComponents.sort((a, b) => compare(a[0] ?? "", b[0] ?? ""));

  const maxPaths = Math.max(1, Math.floor(limits.maxRepresentativePaths ?? 5));
  const maxPathLength = Math.max(1, Math.floor(limits.maxPathLength ?? 64));
  const maxSearchSteps = Math.max(1, Math.floor(limits.maxSearchSteps ?? 10000));
  const representativePaths: RepresentativeCallPath[] = [];
  let searchSteps = 0, truncated = false;
  if (reachable) {
    if (analysisStartId === analysisEndId) representativePaths.push({ nodeIds: [analysisStartId], edgeIds: [] });
    else {
      const pathNodes = [analysisStartId], pathEdges: string[] = [], onPath = new Set(pathNodes);
      const stack: Array<{ id: string; index: number; next: GraphEdge[] }> = [{ id: analysisStartId, index: 0, next: pathOutgoing.get(analysisStartId) ?? [] }];
      while (stack.length) {
        const top = stack[stack.length - 1];
        if (top.index >= top.next.length) { stack.pop(); if (stack.length) { onPath.delete(pathNodes.pop()!); pathEdges.pop(); } continue; }
        const edge = top.next[top.index++]; searchSteps++;
        if (searchSteps > maxSearchSteps) { truncated = true; break; }
        if (edge.target === analysisEndId) {
          representativePaths.push({ nodeIds: [...pathNodes, analysisEndId], edgeIds: [...pathEdges, edge.id] });
          if (representativePaths.length >= maxPaths) { truncated = stack.length > 1 || top.index < top.next.length; break; }
          continue;
        }
        if (onPath.has(edge.target)) continue;
        if (pathNodes.length >= maxPathLength) { truncated = true; continue; }
        pathNodes.push(edge.target); pathEdges.push(edge.id); onPath.add(edge.target);
        stack.push({ id: edge.target, index: 0, next: pathOutgoing.get(edge.target) ?? [] });
      }
    }
  }

  return { ok: true, analysis: {
    startId: analysisStartId, endId: analysisEndId, graphDepth: Math.max(0, Math.floor(graphDepth)), reachable,
    nodeIds: relevantNodes, edges: relevantEdges, edgeIds: relevantEdges.map((edge) => edge.id),
    branchNodeIds, mergeNodeIds, cyclicComponents, representativePaths, truncated, searchSteps,
  } };
}
