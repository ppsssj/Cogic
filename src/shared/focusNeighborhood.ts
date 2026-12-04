import type { GraphEdge, GraphPayload } from "./protocol";

/**
 * The relations one graph edge away from a node, in either direction. Only the graph that is
 * passed in is read: no transitive or inferred relations, and nothing is modified.
 */
export type FocusNeighborhood = {
  centerId: string;
  /** The center and every node at the other end of one of its relations. */
  nodeIds: Set<string>;
  /** Original relation IDs with the center at one end, of any kind. */
  edgeIds: Set<string>;
};

/**
 * Returns null when the center is not in the graph (filtered out, or gone after a
 * regeneration) or is a file node, so the caller falls back to the normal view.
 */
export function computeFocusNeighborhood(
  graph: GraphPayload | undefined,
  centerId: string | null | undefined,
): FocusNeighborhood | null {
  if (!graph || !centerId) {
    return null;
  }
  const center = graph.nodes.find((node) => node.id === centerId);
  if (!center || center.kind === "file") {
    return null;
  }

  const nodeIds = new Set<string>([centerId]);
  const edgeIds = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.source !== centerId && edge.target !== centerId) {
      continue;
    }
    edgeIds.add(edge.id);
    nodeIds.add(edge.source);
    nodeIds.add(edge.target);
  }
  return { centerId, nodeIds, edgeIds };
}

/** How a drawn edge relates to the focus. `undefined` means the focus is off. */
export type FocusEdgeState = {
  /** At least one original relation behind the edge touches the center. */
  related: boolean;
  /** Those relations, in member order. The member list itself is never changed. */
  relatedIds: string[];
};

export function classifyFocusEdge(
  members: ReadonlyArray<Pick<GraphEdge, "id">>,
  focus: FocusNeighborhood | null,
): FocusEdgeState | undefined {
  if (!focus) {
    return undefined;
  }
  const relatedIds = members.filter((member) => focus.edgeIds.has(member.id)).map((m) => m.id);
  return { related: relatedIds.length > 0, relatedIds };
}

export type FocusPrecedenceInput = {
  traceVisible?: boolean;
  /** A debug session is running, whether or not its frame matches a graph node. */
  runtimeSessionActive?: boolean;
  runtimeActiveNodeId?: string | null;
  /** An explicit Param Flow (or trace flow) highlight. */
  flowHighlightId?: string | null;
  exporting?: boolean;
};

/**
 * A trace, a runtime session, an explicit flow highlight and export take precedence over Focus.
 * Pausing never turns Focus off, so it comes back when they end.
 */
export function isFocusPaused(input: FocusPrecedenceInput): boolean {
  return Boolean(
    input.traceVisible ||
      input.runtimeSessionActive ||
      input.runtimeActiveNodeId ||
      input.flowHighlightId ||
      input.exporting,
  );
}

export type FocusUiState = "off" | "idle" | "paused" | "active";

export function getFocusUiState(
  focusMode: boolean,
  hasCenter: boolean,
  paused: boolean,
): FocusUiState {
  if (!focusMode) {
    return "off";
  }
  if (!hasCenter) {
    return "idle";
  }
  return paused ? "paused" : "active";
}

/**
 * P18-E follow-up (P18D-VISUAL-FOLLOWUP.md §1 B): whether a dataflow edge is drawn muted. An explicit flow highlight
 * decides first. While a Focus (Focus mode or Edge Focus) is active, Focus decides: a relation it counts as related is
 * never muted, so its badge and line are as readable as the Focus says. Without a Focus the older selection rule holds
 * (a node is selected and no member starts or ends at a selected node).
 */
export function isDataflowMuted(input: {
  isDataflow: boolean;
  highlighted: boolean;
  isHighlightedFlow: boolean;
  /** the Focus state of the edge (classifyFocusEdge), undefined without an active Focus */
  focus?: FocusEdgeState;
  anySelected: boolean;
  isSelectedFlow: boolean;
}): boolean {
  if (!input.isDataflow) {return false;}
  if (input.highlighted) {return !input.isHighlightedFlow;}
  if (input.focus) {return !input.focus.related;}
  return input.anySelected && !input.isSelectedFlow;
}
