// P18-B: React Flow edges draw the same logical route as WebGL (src/shared/edgeRoute.ts). React Flow gives the handle
// points; the port offsets, member-row stubs and same-card brackets come from the edge data computed once in
// CanvasPane (toReactFlowEdges), and the card borders from React Flow's own node store.
import { useCallback, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { useStore, type EdgeProps, type ReactFlowState } from "reactflow";
import { commandsToPath, exitXFor, routeEdgeCommands, sameCardXFor, type RouteEnd, type RouteSpec, type Side } from "../../../src/shared/edgeRoute";
import { getRouteRefiner, routeRefinerVersion, scheduleRouteDrain, subscribeRouteRefiner } from "../routeRefinerStore";
import { labelPlacementFor, labelPlacementVersion, registerLabel, subscribeLabelPlacement, unregisterLabel } from "../labelPlacementStore";
import { badgeSize } from "../../../src/shared/edgeLabel";
import { parsePath, type Cmd } from "../../../src/shared/pathGeometry";

/** Per-edge anchor data shared by both renderers (set in toReactFlowEdges). */
export type EdgePortData = {
  sourceDy?: number;
  targetDy?: number;
  /** The end is a member row: the line runs from the row edge out of the class card first. */
  sourceMember?: boolean;
  targetMember?: boolean;
  /** Same-card relation: its lane beside the card's right border. */
  sameCardLane?: number;
  /** P18-D: the labelled edge's rank among labelled siblings between the same node pair (label placement). */
  labelSlot?: number;
};


const spanOf = (id: string) => (s: ReactFlowState) => {
  const n = s.nodeInternals.get(id);
  const p = n?.positionAbsolute;
  return p && n?.width ? `${p.x}|${n.width}` : "";
};

export function useRoutedPath(p: EdgeProps<EdgePortData & { lane?: number }>, kind: RouteSpec["kind"]) {
  const { source, target } = p;
  const src = useStore(useCallback((st: ReactFlowState) => spanOf(source)(st), [source]));
  const tgt = useStore(useCallback((st: ReactFlowState) => spanOf(target)(st), [target]));
  const d = p.data;
  // Cheap (two path functions); computed on every render of the edge, like React Flow's own edges.
  const [sx, sw] = src ? src.split("|").map(Number) : [NaN, NaN];
  const [tx, tw] = tgt ? tgt.split("|").map(Number) : [NaN, NaN];
  const sPos = p.sourcePosition as Side, tPos = p.targetPosition as Side;
  const s: RouteEnd = { x: p.sourceX, y: p.sourceY, pos: sPos, dy: d?.sourceDy, exitX: d?.sourceMember && Number.isFinite(sx) ? exitXFor(sx, sw, sPos) : undefined };
  const t: RouteEnd = { x: p.targetX, y: p.targetY, pos: tPos, dy: d?.targetDy, exitX: d?.targetMember && Number.isFinite(tx) ? exitXFor(tx, tw, tPos) : undefined };
  const spec: RouteSpec = { kind, lane: d?.lane ?? 0, sameCardX: d?.sameCardLane !== undefined && Number.isFinite(sx) ? sameCardXFor(sx, sw, d.sameCardLane) : undefined };
  // P18-C3A: with hybrid routing on, the shared refiner (the same instance and cache as WebGL) gives the drawn route.
  useSyncExternalStore(subscribeRouteRefiner, routeRefinerVersion);
  const canonical = routeEdgeCommands(s, t, spec);
  const refiner = getRouteRefiner();
  if (refiner && Number.isFinite(s.x) && Number.isFinite(t.x)) {
    refiner.beginFrame();
    const r = refiner.route(p.id, null, () => canonical.cmds, source, target, spec.sameCardX !== undefined);
    if (refiner.pending) scheduleRouteDrain();
    return { d: commandsToPath(r.cmds), cmds: r.cmds as Cmd[], labelX: canonical.labelX, labelY: canonical.labelY };
  }
  return { d: commandsToPath(canonical.cmds), cmds: canonical.cmds, labelX: canonical.labelX, labelY: canonical.labelY };
}

/**
 * P18-D: where this edge's label or badge sits, on the route actually drawn (src/shared/edgeLabel.ts). `text` sizes the
 * label (an aggregate's "<kind> ×<count>", or the dataflow label); `priority` is its member count. Null `text`: no label.
 * `size` (optional): the measured box of a multi-row label (the props label); without it the size comes from `text`.
 * `repair` (optional): the label alone on its node pair also gets the repair pass (a place next to the route with a leader when the route has none clear).
 */
export function useLabelPoint(id: string, d: string, text: string | null, slot: number | undefined, priority: number, group?: string, size?: { w: number; h: number }, repair = false) {
  useSyncExternalStore(subscribeLabelPlacement, labelPlacementVersion);
  const sizeW = size?.w, sizeH = size?.h;
  const key = `${d}|${text ?? ""}|${slot ?? 0}|${priority}|${sizeW ?? ""}x${sizeH ?? ""}`;
  // The drawn route is rebuilt from its path string (2-decimal rounding: ≤ 0.01 px from the commands WebGL places on).
  const item = useMemo(() => (text === null ? null : { id, cmds: parsePath(d), size: sizeW !== undefined && sizeH !== undefined ? { w: sizeW, h: sizeH } : badgeSize(text), slot, priority, group }), [id, d, text, slot, priority, group, sizeW, sizeH]);
  useLayoutEffect(() => {
    if (!item) {return;}
    registerLabel(item, key);
    return () => unregisterLabel(id);
  }, [id, item, key]);
  return item ? labelPlacementFor(item, key, repair) : null;
}
