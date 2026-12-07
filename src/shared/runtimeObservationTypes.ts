export type RuntimeFrameMapping = {
  stackIndex: number;
  frameId: number;
  status: "mapped" | "ambiguous" | "unmapped";
  nodeId?: string;
  candidateNodeIds: string[];
  reason?: "missing-source" | "no-containing-symbol" | "multiple-containing-symbols";
};

export type RuntimeObservedRelation = {
  id: string;
  sourceFrameId: number;
  targetFrameId: number;
  sourceNodeId?: string;
  targetNodeId?: string;
  status: "mapped" | "ambiguous" | "unmapped";
  classification: "matches-static" | "runtime-only" | "unresolved";
  staticEdgeIds: string[];
  evidence: "observed-stack-adjacency";
  observedAt: string;
};

export type RuntimeObservation = {
  sessionId: string;
  threadId: number;
  observedAt: string;
  mappings: RuntimeFrameMapping[];
  relations: RuntimeObservedRelation[];
};
