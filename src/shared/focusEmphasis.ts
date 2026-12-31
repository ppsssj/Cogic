/**
 * Focus emphasis (Adaptive Zoom, Visual Ducking and Foveated Focus), pure and shared by both renderers. What Focus / Edge Focus does is unchanged: which nodes are the centres,
 * which are kept bright (a focused node, the members of a focused group, every end of a drawn relation) and which relations are drawn (edgeFocus.ts). This module only holds
 *  - the visual importance of each part as ONE table both renderers read (until now the numbers were literals in the React Flow stylesheet and in the WebGL painters), and
 *  - the relation text a directly connected card can carry in its caption.
 * `legacy` is what the product draws today (fixed and density policies keep it as it is; React Flow has no rule for "dim", WebGL draws it at 0.5). `adaptive` softens the
 * context so the structure stays readable while something is focused, and draws "dim" in both renderers.
 */
import type { GraphEdge, GraphEdgeKind } from "./protocol";

export type FocusEmphasis = {
  /** A node outside the Focus neighbourhood (Focus mode). */
  nodeContext: number;
  /** A node outside the scope of an Edge Focus: its text stays readable. */
  nodeDim: number;
  /** A relation outside the neighbourhood (drawn, not selectable differently). */
  edgeContext: number;
  /** A member row of a class card that is not in the focus. */
  rowContext: number;
  /** The aggregated badge of a relation outside the focus. */
  badgeContext: number;
};

export const FOCUS_EMPHASIS_LEGACY: FocusEmphasis = { nodeContext: 0.25, nodeDim: 0.5, edgeContext: 0.12, rowContext: 0.35, badgeContext: 0.3 };
export const FOCUS_EMPHASIS_ADAPTIVE: FocusEmphasis = { nodeContext: 0.4, nodeDim: 0.65, edgeContext: 0.2, rowContext: 0.5, badgeContext: 0.4 };

/** The numbers each stylesheet variable of the React Flow renderer reads (set on the canvas root by the adaptive policy only). */
export function focusEmphasisVars(e: FocusEmphasis): Record<string, string> {
  return {
    "--cg-fe-node-ctx": String(e.nodeContext),
    "--cg-fe-node-dim": String(e.nodeDim),
    "--cg-fe-edge-ctx": String(e.edgeContext),
    "--cg-fe-row-ctx": String(e.rowContext),
    "--cg-fe-badge-ctx": String(e.badgeContext),
  };
}

/** A node's opacity from the class the canvas gives it (cgFocus--context / cgFocus--dim). */
export function focusNodeAlpha(className: string | undefined, e: FocusEmphasis): number {
  return className?.includes("cgFocus--context") ? e.nodeContext : className?.includes("cgFocus--dim") ? e.nodeDim : 1;
}

const OUT: Record<GraphEdgeKind, string> = { calls: "calls", constructs: "creates", references: "references", updates: "writes to", dataflow: "passes to" };
const IN: Record<GraphEdgeKind, string> = { calls: "called by", constructs: "created by", references: "referenced by", updates: "written by", dataflow: "receives from" };

/**
 * What a directly connected node says about its relation to the focus, e.g. `calls save` or `called by process +1`. Only analysed relations with the node at one end and a focused node
 * at the other; the focused nodes are the union of every Focus (Multi-Focus), so a node connected to two of them names the first and counts the rest. Null when there is none.
 * `nameOf` gives a node's display name; `order` keeps the result stable (the graph's edge order).
 */
export function connectedRelationText(
  nodeId: string,
  focusedIds: ReadonlySet<string>,
  edges: readonly Pick<GraphEdge, "source" | "target" | "kind">[],
  nameOf: (id: string) => string | undefined,
): string | null {
  if (focusedIds.has(nodeId)) {return null;}
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const e of edges) {
    const outgoing = e.source === nodeId && focusedIds.has(e.target);
    const incoming = e.target === nodeId && focusedIds.has(e.source);
    if (!outgoing && !incoming) {continue;}
    const other = nameOf(outgoing ? e.target : e.source);
    if (!other) {continue;}
    const text = `${outgoing ? OUT[e.kind] : IN[e.kind]} ${other}`;
    if (seen.has(text)) {continue;}
    seen.add(text);
    parts.push(text);
  }
  if (!parts.length) {return null;}
  return parts.length === 1 ? parts[0] : `${parts[0]} +${parts.length - 1}`;
}
