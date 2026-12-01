// Edge geometry for the WebGL renderer (P16): React Flow's own path functions, so curves match exactly.
import { Graphics } from "pixi.js";
import { getBezierPath, getSmoothStepPath, Position } from "reactflow";
import type { HandlePos } from "./model";
import { dashSegments, type Cmd, type Pt } from "../../../src/shared/pathGeometry";

export { endAngle, flatten, parseDash, parsePath } from "../../../src/shared/pathGeometry";
export type { Pt } from "../../../src/shared/pathGeometry";

const POS: Record<HandlePos, Position> = {
  left: Position.Left,
  right: Position.Right,
  top: Position.Top,
  bottom: Position.Bottom,
};

export type EdgeGeometry = { d: string; labelX: number; labelY: number };

export function edgePath(
  type: string | undefined,
  s: { x: number; y: number; pos: HandlePos },
  t: { x: number; y: number; pos: HandlePos },
  lane: number,
): EdgeGeometry {
  if (type === "dataflow") {
    // P17-G.1a: parallel lanes are spread ALONG the border each end sits on (x for top/bottom handles, y for
    // left/right), so every end stays on its node's border. A vertical shift at a top/bottom handle moved the end
    // into the node (e.g. into a file header) or away from it.
    const shift = lane * 18;
    const along = (p: { x: number; y: number; pos: HandlePos }) => (p.pos === "top" || p.pos === "bottom" ? { x: p.x + shift, y: p.y } : { x: p.x, y: p.y + shift });
    const sa = along(s), ta = along(t);
    const [d, labelX, labelY] = getSmoothStepPath({
      sourceX: sa.x,
      sourceY: sa.y,
      targetX: ta.x,
      targetY: ta.y,
      sourcePosition: POS[s.pos],
      targetPosition: POS[t.pos],
      borderRadius: 18,
      offset: 30 + Math.abs(lane) * 22,
    });
    return { d, labelX, labelY };
  }
  const [d, labelX, labelY] = getBezierPath({
    sourceX: s.x,
    sourceY: s.y,
    sourcePosition: POS[s.pos],
    targetX: t.x,
    targetY: t.y,
    targetPosition: POS[t.pos],
  });
  return { d, labelX, labelY };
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
