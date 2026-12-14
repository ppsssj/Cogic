import { useCallback, useEffect, useMemo, useState } from "react";
import type { Node, NodeChange } from "reactflow";

type Sizes = ReadonlyMap<string, { width: number; height: number }>;

/**
 * PIT-02C: React Flow keeps a node's measured size only if the controlled nodes carry it. Without that, a node
 * update landing between a measurement and the next render erases the size, nothing re-measures (the DOM size did
 * not change) and the node stays `visibility: hidden` for good.
 *
 * Contract: a size is kept while its node is in `nodes`, follows every new measurement, and is dropped with the node
 * (collapse, root switch), so a node that returns is measured afresh.
 */
export function useMeasuredNodes(nodes: Node[], enabled: boolean) {
  const [sizes, setSizes] = useState<Sizes>(() => new Map());
  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setSizes((current) => {
      let next: Map<string, { width: number; height: number }> | null = null;
      for (const change of changes) {
        if (change.type !== "dimensions" || !change.dimensions) continue;
        const { width, height } = change.dimensions;
        const known = current.get(change.id);
        if (known?.width === width && known.height === height) continue;
        (next ??= new Map(current)).set(change.id, { width, height });
      }
      return next ?? current;
    });
  }, []);
  useEffect(() => {
    setSizes((current) => {
      const ids = new Set(nodes.map((node) => node.id));
      const kept = [...current].filter(([id]) => ids.has(id));
      return kept.length === current.size ? current : new Map(kept);
    });
  }, [nodes]);
  const sized = useMemo(() => {
    if (!enabled) return nodes;
    return nodes.map((node) => {
      const size = sizes.get(node.id);
      return size ? { ...node, width: size.width, height: size.height } : node;
    });
  }, [enabled, nodes, sizes]);
  return { nodes: sized, onNodesChange, sizes };
}
