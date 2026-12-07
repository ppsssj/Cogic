import type { GraphEdge, GraphPayload } from "../shared/protocol";
import type { RuntimeObservation } from "../shared/runtimeObservationTypes";

export type RuntimeObservationView = {
  status?: string; reason?: string; captureMode?: string; graphRevision?: string; graphDepth?: number;
  start?: { nodeId: string }; end?: { nodeId: string };
  snapshots?: Array<{ snapshot?: { observedAt?: string; frames?: Array<{ name?: string }> }; observation?: RuntimeObservation }>;
};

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
  const uncertainPairs = new Set<string>();
  let unresolved = 0;
  for (const { observation } of state.snapshots ?? []) {
    if (!observation) continue;
    const candidates = new Map(observation.mappings.map(m => [m.frameId, m.candidateNodeIds]));
    for (const m of observation.mappings) if (m.nodeId && valid.has(m.nodeId)) nodes.add(m.nodeId);
    for (const r of observation.relations) {
      if (r.status !== "mapped") {
        unresolved++;
        for (const s of candidates.get(r.sourceFrameId) ?? []) for (const t of candidates.get(r.targetFrameId) ?? []) uncertainPairs.add(JSON.stringify([s,t]));
        continue;
      }
      const source = r.sourceNodeId, target = r.targetNodeId;
      if (!source || !target || !valid.has(source) || !valid.has(target)) continue;
      if (r.classification === "runtime-only") {
        const id = "runtime:" + JSON.stringify([source, target]);
        overlay.set(id, { id, source, target, kind: "calls" });
      } else for (const id of r.staticEdgeIds) observed.add(id);
    }
  }
  for (const e of scopedEdges) if (!observed.has(e.id) && uncertainPairs.has(JSON.stringify([e.source,e.target]))) uncertain.add(e.id);
  return { nodes: [...nodes], observed, uncertain, overlay: [...overlay.values()], unresolved };
}
