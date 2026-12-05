import type { GraphEdge, GraphPayload } from "./protocol";

/** Classify original payload edges once against the union of selected containers and symbols. */
export function classifySelectionRelations(graph: GraphPayload | undefined, selectedIds: readonly string[]) {
  const nodes = graph?.nodes ?? [];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const selected = new Set(selectedIds);
  const normalize = (path: string) => {
    const slashes = path.replace(/\\/g, "/");
    const trimmed = slashes.replace(/\/+$/, "") || (slashes.startsWith("/") ? "/" : "");
    return /^[a-z]:\//i.test(slashes) || slashes.startsWith("//") ? trimmed.toLowerCase() : trimmed;
  };
  const folders = selectedIds.filter((id) => id.startsWith("folder:")).map((id) => normalize(id.slice(7)));
  const files = new Set(selectedIds.flatMap((id) => {
    const node = byId.get(id);
    return node?.kind === "file" ? [normalize(node.file)] : !node && id.startsWith("file:") ? [normalize(id.slice(5))] : [];
  }));
  const contains = (id: string) => {
    if (selected.has(id)) {return true;}
    const node = byId.get(id);
    if (!node) {return false;}
    const file = normalize(node.file);
    if (files.has(file) || folders.some((folder) => file.startsWith(folder === "/" ? "/" : `${folder}/`))) {return true;}
    const visited = new Set<string>();
    let parent = node.parentId;
    while (parent && !visited.has(parent)) {
      if (selected.has(parent)) {return true;}
      visited.add(parent);
      parent = byId.get(parent)?.parentId;
    }
    return false;
  };
  const result: { internal: GraphEdge[]; incoming: GraphEdge[]; outgoing: GraphEdge[] } = { internal: [], incoming: [], outgoing: [] };
  const seen = new Set<string>();
  for (const edge of graph?.edges ?? []) {
    if (seen.has(edge.id)) {continue;}
    seen.add(edge.id);
    const source = contains(edge.source), target = contains(edge.target);
    if (source && target) {result.internal.push(edge);}
    else if (source) {result.outgoing.push(edge);}
    else if (target) {result.incoming.push(edge);}
  }
  return result;
}

/** Initial direction only; subsequent changes belong to the user. */
export function initialRelationDirection(grouped: { internal: readonly unknown[]; incoming: readonly unknown[]; outgoing: readonly unknown[] }): "internal" | "incoming" | "outgoing" {
  return grouped.internal.length ? "internal" : grouped.incoming.length ? "incoming" : grouped.outgoing.length ? "outgoing" : "internal";
}
