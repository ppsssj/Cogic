// P18-B: React Flow edges draw the same logical route as WebGL (src/shared/edgeRoute.ts). React Flow gives the handle
// points; the port offsets, member-row stubs and same-card brackets come from the edge data computed once in
// CanvasPane (toReactFlowEdges), and the card borders from React Flow's own node store.
import { useCallback } from "react";
import { getBezierPath, getSmoothStepPath, useStore, type EdgeProps, type ReactFlowState } from "reactflow";
import { exitXFor, routeEdge, sameCardXFor, type PathFn, type RouteEnd, type RouteSpec, type Side } from "../../../src/shared/edgeRoute";

/** Per-edge anchor data shared by both renderers (set in toReactFlowEdges). */
export type EdgePortData = {
  sourceDy?: number;
  targetDy?: number;
  /** The end is a member row: the line runs from the row edge out of the class card first. */
  sourceMember?: boolean;
  targetMember?: boolean;
  /** Same-card relation: its lane beside the card's right border. */
  sameCardLane?: number;
};

export const bezierFn = getBezierPath as unknown as PathFn;
export const smoothStepFn = getSmoothStepPath as unknown as PathFn;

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
  return routeEdge(s, t, spec, bezierFn, smoothStepFn);
}
