import type { EdgeFocus } from "./edgeFocus";

/** Remove only focus nodes introduced by selection; explicit nodes and relations remain. */
export function clearSelectionFocus(focus: EdgeFocus, selectionNodes: ReadonlySet<string>): EdgeFocus {
  return { nodes: focus.nodes.filter((id) => !selectionNodes.has(id)), edges: focus.edges };
}

export function escapeAction(lensOpen: boolean, selectionCount: number): "close-lens" | "clear-selection" | "none" {
  return lensOpen ? "close-lens" : selectionCount > 0 ? "clear-selection" : "none";
}
