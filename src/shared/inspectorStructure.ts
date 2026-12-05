import type { GraphNode, GraphPayload } from "./protocol";

/** Only symbols recorded by the analyzer; file children may be top-level or explicitly parented. */
export function inspectorChildren(graph: GraphPayload | undefined, parent: GraphNode): GraphNode[] {
  return (graph?.nodes ?? []).filter((node) => node.parentId === parent.id ||
    (parent.kind === "file" && node.kind !== "file" && !node.parentId && node.file === parent.file));
}

/** Counts graph edges, not unique neighbors or source-code occurrences. */
export function inspectorRelationCounts(graph: GraphPayload | undefined): Map<string, number> {
  const counts = new Map<string, number>();
  for (const edge of graph?.edges ?? []) {
    counts.set(edge.source, (counts.get(edge.source) ?? 0) + 1);
    if (edge.target !== edge.source) {counts.set(edge.target, (counts.get(edge.target) ?? 0) + 1);}
  }
  return counts;
}
