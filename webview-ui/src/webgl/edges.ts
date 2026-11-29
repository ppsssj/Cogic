// Edge geometry for the WebGL renderer (P16): React Flow's own path functions, so curves match exactly.
import { Graphics } from "pixi.js";
import { getBezierPath, getSmoothStepPath, Position } from "reactflow";
import type { HandlePos } from "./model";

const POS: Record<HandlePos, Position> = {
  left: Position.Left,
  right: Position.Right,
  top: Position.Top,
  bottom: Position.Bottom,
};

export type Pt = { x: number; y: number };
export type EdgeGeometry = { d: string; labelX: number; labelY: number };

export function edgePath(
  type: string | undefined,
  s: { x: number; y: number; pos: HandlePos },
  t: { x: number; y: number; pos: HandlePos },
  lane: number,
): EdgeGeometry {
  if (type === "dataflow") {
    const laneShiftY = lane * 18;
    const [d, labelX, labelY] = getSmoothStepPath({
      sourceX: s.x,
      sourceY: s.y + laneShiftY,
      targetX: t.x,
      targetY: t.y + laneShiftY,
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

type Cmd = { c: "M" | "L" | "Q" | "C"; p: number[] };

/** Parses the M/L/Q/C absolute commands React Flow emits. */
export function parsePath(d: string): Cmd[] {
  const out: Cmd[] = [];
  const re = /([MLQC])([^MLQC]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    const p = (m[2].match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    out.push({ c: m[1] as Cmd["c"], p });
  }
  return out;
}

/** Flattens a path to a polyline (about one point per `step` px of curve). */
export function flatten(cmds: Cmd[], step = 6): Pt[] {
  const pts: Pt[] = [];
  let cur: Pt = { x: 0, y: 0 };
  for (const { c, p } of cmds) {
    if (c === "M") {
      cur = { x: p[0], y: p[1] };
      pts.push(cur);
    } else if (c === "L") {
      cur = { x: p[0], y: p[1] };
      pts.push(cur);
    } else if (c === "Q") {
      const [cx, cy, x, y] = p;
      const n = Math.max(2, Math.ceil((Math.hypot(cx - cur.x, cy - cur.y) + Math.hypot(x - cx, y - cy)) / step));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        const e = t * t;
        pts.push({ x: a * cur.x + b * cx + e * x, y: a * cur.y + b * cy + e * y });
      }
      cur = { x, y };
    } else {
      const [x1, y1, x2, y2, x, y] = p;
      const len = Math.hypot(x1 - cur.x, y1 - cur.y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x - x2, y - y2);
      const n = Math.max(4, Math.ceil(len / step));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const u = 1 - t;
        pts.push({
          x: u * u * u * cur.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
          y: u * u * u * cur.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y,
        });
      }
      cur = { x, y };
    }
  }
  return pts;
}

/** The direction at the end of the path (the SVG marker's `orient=auto`). */
export function endAngle(cmds: Cmd[]): number {
  const last = cmds[cmds.length - 1];
  if (!last) return 0;
  const end = { x: last.p[last.p.length - 2], y: last.p[last.p.length - 1] };
  let prev: Pt | null = null;
  if (last.c === "C") prev = { x: last.p[2], y: last.p[3] };
  else if (last.c === "Q") prev = { x: last.p[0], y: last.p[1] };
  else {
    const before = cmds[cmds.length - 2];
    if (before) prev = { x: before.p[before.p.length - 2], y: before.p[before.p.length - 1] };
  }
  if (!prev || (prev.x === end.x && prev.y === end.y)) {
    const pts = flatten(cmds, 2);
    prev = pts[pts.length - 2] ?? end;
  }
  return Math.atan2(end.y - prev.y, end.x - prev.x);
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

/** Traces dash segments of a polyline (SVG stroke-dasharray with offset 0). */
export function traceDashes(g: Graphics, pts: Pt[], pattern: number[]) {
  if (pts.length < 2 || !pattern.length || pattern.every((v) => v <= 0)) return;
  let pi = 0;
  let left = pattern[0];
  let on = true;
  let pen = false;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let segLen = Math.hypot(b.x - a.x, b.y - a.y);
    while (segLen > 0) {
      const take = Math.min(left, segLen);
      const t = take / segLen;
      const m = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (on) {
        if (!pen) {
          g.moveTo(a.x, a.y);
          pen = true;
        }
        g.lineTo(m.x, m.y);
      }
      segLen -= take;
      left -= take;
      a = m;
      if (left <= 1e-6) {
        pi = (pi + 1) % pattern.length;
        left = pattern[pi];
        on = !on;
        pen = false;
      }
    }
  }
}

export function parseDash(v: string | undefined): number[] | null {
  if (!v || v === "none") return null;
  const parts = v.split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n));
  if (!parts.length || parts.every((n) => n === 0)) return null;
  return parts.length % 2 ? [...parts, ...parts] : parts;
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
