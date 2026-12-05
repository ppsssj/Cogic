import type { GraphPayload } from "./protocol";

export function mergeGraphPayload(
  prev: GraphPayload | undefined,
  next: GraphPayload | undefined,
) {
  if (!next) {return prev;}
  if (!prev) {return next;}

  const nodeById = new Map(
    prev.nodes.map((node) => [String((node as { id: string }).id), node]),
  );
  for (const node of next.nodes) {
    nodeById.set(String((node as { id: string }).id), node);
  }

  const edgeById = new Map(
    prev.edges.map((edge) => [String((edge as { id: string }).id), edge]),
  );
  for (const edge of next.edges) {
    const previous = edgeById.get(edge.id);
    const contexts = new Set([...(previous?.referenceContexts ?? []), ...(edge.referenceContexts ?? [])]);
    edgeById.set(edge.id, contexts.size ? { ...edge, referenceContexts: [...contexts].sort() } : edge);
  }

  const uses = new Map([...(prev.fileValueUses ?? []), ...(next.fileValueUses ?? [])].map((use) => [JSON.stringify([use.source, use.target]), use]));
  return {
    nodes: [...nodeById.values()],
    edges: [...edgeById.values()],
    ...(uses.size ? { fileValueUses: [...uses.values()] } : {}),
  };
}

