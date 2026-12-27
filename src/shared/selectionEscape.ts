import type { EdgeFocus } from "./edgeFocus";

/** Remove only focus nodes introduced by selection; explicit nodes and relations remain. */
export function clearSelectionFocus(focus: EdgeFocus, selectionNodes: ReadonlySet<string>): EdgeFocus {
  return { nodes: focus.nodes.filter((id) => !selectionNodes.has(id)), edges: focus.edges };
}

/**
 * Removing one selected node from the Inspector's list is the same as Ctrl/Cmd+re-clicking it on the canvas: the selection and the
 * focus that the selection added both go (what Focus Detail draws follows the focus, so its card returns to the Symbol form). A
 * focus the user added on its own (the Inspector's node focus toggle) is not owned by the selection and stays.
 */
export function releaseSelectedNodeFocus(focus: EdgeFocus, nodeId: string, selectionNodes: ReadonlySet<string>): EdgeFocus {
  return selectionNodes.has(nodeId) && focus.nodes.includes(nodeId) ? clearSelectionFocus(focus, new Set([nodeId])) : focus;
}

export function escapeAction(lensOpen: boolean, selectionCount: number): "close-lens" | "clear-selection" | "none" {
  return lensOpen ? "close-lens" : selectionCount > 0 ? "clear-selection" : "none";
}

/**
 * D2: hiding a group by hand. The nodes of that group (the group itself, its files, folders and Symbols) that the selection or the focus holds. `inGroup` decides by the node's file:
 * the nodes outside the group, and so a Multi-Focus that reaches beyond it, are not in the result.
 */
export function groupReleaseSet(groupId: string, held: Iterable<string>, fileOf: (id: string) => string | null, memberOfFile: ((file: string) => boolean) | null): Set<string> {
  const out = new Set<string>();
  for (const id of held) {
    if (id === groupId) { out.add(id); continue; }
    if (groupId.startsWith("folder:") && id.startsWith("folder:")) { if (id.startsWith(groupId + "/")) { out.add(id); } continue; }
    if (id.startsWith("folder:")) { continue; }
    const file = fileOf(id);
    if (file !== null && memberOfFile?.(file)) { out.add(id); }
  }
  return out;
}

/** The focus without the released nodes (selection-owned or explicit: the nodes are hidden, so nothing is left to focus); relations stay. */
export function releaseGroupFocus(focus: EdgeFocus, released: ReadonlySet<string>): EdgeFocus {
  return released.size && focus.nodes.some((id) => released.has(id)) ? { nodes: focus.nodes.filter((id) => !released.has(id)), edges: focus.edges } : focus;
}

/** The selection list without the released nodes, and the primary node: kept when it stays, else the last one left. */
export function releaseGroupSelection(ids: readonly string[], primary: string | null, released: ReadonlySet<string>): { ids: string[]; primary: string | null } {
  const next = ids.filter((id) => !released.has(id));
  return { ids: next, primary: primary !== null && !released.has(primary) ? primary : (next[next.length - 1] ?? null) };
}
