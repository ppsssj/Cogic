import type { GraphEdge, GraphPayload } from "../shared/protocol";
import type { RuntimeObservation } from "../shared/runtimeObservationTypes";

export type RuntimeObservationView = {
  requestId?: string; sessionId?: string; status?: string; reason?: string; captureMode?: string; graphRevision?: string; graphDepth?: number; startNodeId?: string; endNodeId?: string;
  start?: { nodeId: string }; end?: { nodeId: string };
  snapshots?: Array<{ snapshot?: { observedAt?: string; frames?: Array<{ name?: string }> }; observation?: RuntimeObservation }>;
};

export function observationForRequest(state: RuntimeObservationView | null, requestId: string | null, sessionId: string | undefined) {
  if (!state || !requestId || state.requestId !== requestId) { return null; }
  return state.sessionId === sessionId ? state : null;
}

export function compatibleObservation(state: RuntimeObservationView | null, revision: string, depth: number, start: string | null, end: string | null) {
  return start && end && state?.graphRevision === revision && state.graphDepth === depth &&
    state.start?.nodeId === start && state.end?.nodeId === end && state.status !== "Cancelled" ? state : null;
}

export function projectObservation(graph: GraphPayload, scopedEdges: readonly GraphEdge[], state: RuntimeObservationView) {
  const valid = new Set(graph.nodes.map(n => n.id));
  const nodes = new Set<string>();
  const observed = new Set<string>();
  const uncertain = new Set<string>();
  const overlay = new Map<string, GraphEdge>();
  const scopedByCaller = new Map<string, GraphEdge[]>();
  const scopedIds = new Set(scopedEdges.map(edge => edge.id));
  for (const edge of scopedEdges) {
    const outgoing = scopedByCaller.get(edge.source);
    if (outgoing) {
      outgoing.push(edge);
    } else {
      scopedByCaller.set(edge.source, [edge]);
    }
  }
  let unresolved = 0;
  for (const { observation } of state.snapshots ?? []) {
    if (!observation) {continue;}
    const candidates = new Map(observation.mappings.map(m => [m.frameId, m.candidateNodeIds]));
    for (const mapping of observation.mappings) {
      if (mapping.status === "mapped" && mapping.nodeId && valid.has(mapping.nodeId)) {
        nodes.add(mapping.nodeId);
      }
    }
    for (const r of observation.relations) {
      if (r.status !== "mapped") {
        unresolved++;
        const targets = new Set(candidates.get(r.targetFrameId));
        for (const source of candidates.get(r.sourceFrameId) ?? []) {
          for (const edge of scopedByCaller.get(source) ?? []) {
            if (targets.has(edge.target)) {
              uncertain.add(edge.id);
            }
          }
        }
        continue;
      }
      const source = r.sourceNodeId, target = r.targetNodeId;
      if (!source || !target || !valid.has(source) || !valid.has(target)) {continue;}
      if (r.classification === "runtime-only") {
        const id = "runtime:" + JSON.stringify([source, target]);
        overlay.set(id, { id, source, target, kind: "calls" });
      } else {
        for (const id of r.staticEdgeIds) { if (scopedIds.has(id)) { observed.add(id); } }
      }
    }
  }
  for (const id of observed) { uncertain.delete(id); }
  const staticOnly = scopedEdges.filter(edge => !observed.has(edge.id) && !uncertain.has(edge.id)).map(edge => edge.id);
  return { nodes: [...nodes], observed, staticOnly, uncertain, overlay: [...overlay.values()], unresolved };
}
