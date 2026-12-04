// Edge geometry for the WebGL renderer (P16): React Flow's own path functions, so curves match exactly.
import { Graphics } from "pixi.js";
import { getBezierPath, getSmoothStepPath } from "reactflow";
import { dashSegments, type Cmd, type Pt } from "../../../src/shared/pathGeometry";
import { routeEdge, type PathFn, type RouteEnd } from "../../../src/shared/edgeRoute";

export { endAngle, flatten, parseDash, parsePath } from "../../../src/shared/pathGeometry";
export type { Pt } from "../../../src/shared/pathGeometry";

export type EdgeGeometry = { d: string; labelX: number; labelY: number };

/** P18-B: the shared route (src/shared/edgeRoute.ts) with React Flow's path functions — the same as React Flow draws. */
export function routedEdgePath(type: string | undefined, s: RouteEnd, t: RouteEnd, lane: number, sameCardX?: number): EdgeGeometry {
  return routeEdge(s, t, { kind: type === "dataflow" ? "smoothstep" : "bezier", lane, sameCardX }, getBezierPath as unknown as PathFn, getSmoothStepPath as unknown as PathFn);
}

/** Traces the path as is (curves kept for Pixi to tessellate). */
export function tracePath(g: Graphics, cmds: Cmd[]) {
  for (const { c, p } of cmds) {
    if (c === "M") g.moveTo(p[0], p[1]);
    else if (c === "L") g.lineTo(p[0], p[1]);
    else if (c === "Q") g.quadraticCurveTo(p[0], p[1], p[2], p[3]);
    else g.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
  }
}

/** Traces dash runs of a polyline (SVG stroke-dasharray with offset 0). */
export function traceDashes(g: Graphics, pts: Pt[], pattern: number[]) {
  let segments = 0;
  for (const run of dashSegments(pts, pattern)) {
    segments += run.length - 1;
    g.moveTo(run[0].x, run[0].y);
    for (let i = 1; i < run.length; i++) g.lineTo(run[i].x, run[i].y);
  }
  return segments;
}

/** React Flow ArrowClosed: polyline -5,-4 0,0 -5,4 closed, viewBox 20, markerUnits=strokeWidth, round joins. */
export function traceArrow(g: Graphics, end: Pt, angle: number, markerSize: number, strokeWidth: number) {
  const s = (markerSize * strokeWidth) / 20;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const tp = (x: number, y: number) => ({ x: end.x + (x * cos - y * sin) * s, y: end.y + (x * sin + y * cos) * s });
  const a = tp(-5, -4);
  const b = tp(0, 0);
  const c = tp(-5, 4);
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).lineTo(c.x, c.y).closePath();
  return s;
}
