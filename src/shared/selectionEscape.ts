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
