/**
 * P17-D.1 Edge Focus: which relations the canvas draws while the user explores. The focus set is presentation state:
 * the analyzed graph, its relations, filters and the Semantic Projection are never changed. An empty focus set draws
 * every relation that passes the filters.
 *
 *   focus set (node IDs, relation IDs)  ->  scope (original relation IDs to draw, nodes to keep bright)
 *   scope + drawn edges of the projection  ->  effective visible edges (an aggregate is visible when one of its
 *   members is in scope; its count stays the number of all members)
 *
 * Node IDs are analyzed node IDs or group IDs (a file group's node ID, `folder:<path>`): a group stands for every
 * analyzed node inside it. Primary selection is separate state; this module never reads or changes it.
 */
import { folderKeyForFile, getFolderPathChain, normalizePath } from "./semanticProjection";
import type { GraphPayload } from "./protocol";

/** The setting cogic.experimental.edgeFocus (P17-E). From 0.1.0 Edge Focus is on unless the setting is explicitly
 * `false`; it is independent of Semantic Zoom. */
export const EDGE_FOCUS_SETTING = "experimental.edgeFocus";

/** The default when the setting is not set (also the webview's state before the host sends the setting). */
export const DEFAULT_EDGE_FOCUS_ENABLED = true;

export function parseEdgeFocusEnabled(value: unknown): boolean {
  return value === false ? false : DEFAULT_EDGE_FOCUS_ENABLED;
}

export type EdgeFocus = {
  /** Focused node or group IDs, in the order they were added. */
  nodes: readonly string[];
  /** Relations focused one by one (original relation IDs), in the order they were added. */
  edges: readonly string[];
};

export const EMPTY_EDGE_FOCUS: EdgeFocus = { nodes: [], edges: [] };

export function isFocusEmpty(focus: EdgeFocus | null | undefined): boolean {
  return !focus || (focus.nodes.length === 0 && focus.edges.length === 0);
}

/** A plain node click: the focus becomes that node (explicit relations are dropped too). */
export function focusOnly(nodeId: string): EdgeFocus {
  return { nodes: [nodeId], edges: [] };
}

const toggle = (list: readonly string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** Ctrl/Cmd click or an Inspector node button: adds the node, or removes it if it is focused. */
export function toggleFocusNode(focus: EdgeFocus, nodeId: string): EdgeFocus {
  return { nodes: toggle(focus.nodes, nodeId), edges: focus.edges };
}

/** An Inspector relation button: adds the relation, or removes it. Other focus is kept. */
export function toggleFocusEdge(focus: EdgeFocus, edgeId: string): EdgeFocus {
  return { nodes: focus.nodes, edges: toggle(focus.edges, edgeId) };
}

/** True for `folder:<path>` and for file node IDs (a file node stands for its whole file). */
export type GroupMembership = (id: string) => ((nodeFile: string) => boolean) | null;

/**
 * Group IDs the focus can name: a folder group (`folder:<path>`) or a file node (its file group). Returns a test
 * of an analyzed node's file, or null for an ordinary node.
 */
export function groupMembership(graph: GraphPayload | undefined, workspaceRoot?: string | null): GroupMembership {
  const fileNodeFile = new Map<string, string>();
  for (const n of graph?.nodes ?? []) {if (n.kind === "file") {fileNodeFile.set(n.id, normalizePath(n.file));}}
  return (id) => {
    if (id.startsWith("folder:")) {
      const folder = id.slice("folder:".length);
      return (file) => getFolderPathChain(folderKeyForFile(normalizePath(file)), workspaceRoot).includes(folder);
    }
    const file = fileNodeFile.get(id);
    if (file) {return (nodeFile) => normalizePath(nodeFile) === file;}
    return null;
  };
}

export type FocusScope = {
  /** Focused node and group IDs present in the graph (a group: when at least one node lies inside it). */
  focusedNodeIds: Set<string>;
  /** Explicitly focused relations present in the graph. */
  explicitEdgeIds: Set<string>;
  /** Original relation IDs to draw: every relation with an end at (or inside) a focused node, plus explicit ones. */
  edgeIds: Set<string>;
  /** Analyzed nodes kept bright: focused nodes, the members of focused groups, and every end of a drawn relation. */
  nodeIds: Set<string>;
  /** Ends of explicitly focused relations (emphasised on the canvas). */
  explicitEndpointIds: Set<string>;
};

/**
 * The scope of a focus over a (filtered) graph. Only relations of that graph are considered, so a relation hidden
 * by the filters is never brought back. IDs that are not in the graph are ignored (not an error). Null when nothing
 * of the focus is in the graph: the caller then draws everything.
 */
export function computeFocusScope(
  graph: GraphPayload | undefined,
  focus: EdgeFocus | null | undefined,
  workspaceRoot?: string | null,
): FocusScope | null {
  if (!graph || isFocusEmpty(focus)) {return null;}
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const membership = groupMembership(graph, workspaceRoot);
  const focusedNodeIds = new Set<string>();
  const inFocus = new Set<string>(); // analyzed nodes a focused node or group stands for
  for (const id of focus!.nodes) {
    const group = membership(id);
    if (group) {
      let any = false;
      for (const n of graph.nodes) {
        if (group(n.file)) {
          inFocus.add(n.id);
          any = true;
        }
      }
      if (any) {focusedNodeIds.add(id);}
    } else if (nodeById.has(id)) {
      focusedNodeIds.add(id);
      inFocus.add(id);
    }
  }
  const wanted = new Set(focus!.edges);
  const explicitEdgeIds = new Set<string>();
  const edgeIds = new Set<string>();
  const nodeIds = new Set<string>(inFocus);
  const explicitEndpointIds = new Set<string>();
  for (const e of graph.edges) {
    const explicit = wanted.has(e.id);
    if (!explicit && !inFocus.has(e.source) && !inFocus.has(e.target)) {continue;}
    edgeIds.add(e.id);
    if (nodeById.has(e.source)) {nodeIds.add(e.source);}
    if (nodeById.has(e.target)) {nodeIds.add(e.target);}
    if (explicit) {
      explicitEdgeIds.add(e.id);
      explicitEndpointIds.add(e.source);
      explicitEndpointIds.add(e.target);
    }
  }
  if (focusedNodeIds.size === 0 && explicitEdgeIds.size === 0) {return null;}
  return { focusedNodeIds, explicitEdgeIds, edgeIds, nodeIds, explicitEndpointIds };
}

/** How one drawn (possibly aggregated) edge relates to the scope. */
export type EdgeFocusState = {
  visible: boolean;
  /** Members in scope (an aggregate's "focused / total"). */
  focusedMembers: string[];
  /** At least one member was focused one by one. */
  explicit: boolean;
};

export function classifyDrawnEdge(members: ReadonlyArray<{ id: string }>, scope: FocusScope | null): EdgeFocusState {
  if (!scope) {return { visible: true, focusedMembers: [], explicit: false };}
  const focusedMembers = members.filter((m) => scope.edgeIds.has(m.id)).map((m) => m.id);
  return {
    visible: focusedMembers.length > 0,
    focusedMembers,
    explicit: members.some((m) => scope.explicitEdgeIds.has(m.id)),
  };
}

/** The drawn edges the canvas keeps for a scope (all of them without a scope). The projection is not touched. */
export function visibleDrawnEdges<E extends { members: ReadonlyArray<{ id: string }> }>(drawn: readonly E[], scope: FocusScope | null): E[] {
  if (!scope) {return drawn as E[];}
  return drawn.filter((e) => e.members.some((m) => scope.edgeIds.has(m.id)));
}

/**
 * Drops focus IDs that no longer exist after the graph changed (a new analysis), keeping the order. Groups are kept
 * while a node of the graph lies inside them. The same object is returned when nothing was dropped.
 */
export function pruneFocus(focus: EdgeFocus, graph: GraphPayload | undefined, workspaceRoot?: string | null): EdgeFocus {
  if (isFocusEmpty(focus)) {return focus;}
  if (!graph) {return EMPTY_EDGE_FOCUS;}
  const ids = new Set(graph.nodes.map((n) => n.id));
  const edges = new Set(graph.edges.map((e) => e.id));
  const membership = groupMembership(graph, workspaceRoot);
  const keepNode = (id: string) => ids.has(id) || Boolean(id.startsWith("folder:") && graph.nodes.some((n) => membership(id)?.(n.file)));
  const nodes = focus.nodes.filter(keepNode);
  const kept = focus.edges.filter((id) => edges.has(id));
  return nodes.length === focus.nodes.length && kept.length === focus.edges.length ? focus : { nodes, edges: kept };
}

/**
 * For a later transition engine (P17-F): what changed between two visible edge sets. Nothing animates now; the
 * canvas records the last change so the two states are available.
 */
export function diffVisibleEdges(previous: ReadonlySet<string>, next: ReadonlySet<string>) {
  const added: string[] = [];
  const removed: string[] = [];
  for (const id of next) {if (!previous.has(id)) {added.push(id);}}
  for (const id of previous) {if (!next.has(id)) {removed.push(id);}}
  return { added, removed };
}
