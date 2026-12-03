/**
 * P18-C1: renderer-independent geometry metrics of drawn relations, for P18-C2 (relationship-aware layout) and P18-C3
 * (routing) to compare layouts and routers on the same graph and relation set. Pure; world coordinates.
 *
 * Input: each drawn edge's canonical route (src/shared/edgeRoute.ts commands) and the ids of its end boxes, plus the
 * boxes that count as obstacles (code cards, member rows, group headers). Output per edge and in total:
 *   length        — polyline length of the route
 *   bends         — direction changes > BEND_DEGREES along the route (flattened at FLATTEN_STEP)
 *   intersections — obstacle boxes the route passes through, other than its own end boxes (and their rows)
 *   crossings     — proper crossings with other routes (counted once per pair)
 *   overlap       — length of the route that runs within OVERLAP_TOLERANCE of another route (parallel overlap)
 * Uses a uniform grid (cell CELL px) so it stays near-linear on large graphs.
 */
import { flatten, type Cmd, type Pt } from "./pathGeometry";

export type Box = { x: number; y: number; w: number; h: number };
export type MetricEdge = { id: string; cmds: readonly Cmd[]; ends: readonly string[] };
export type Obstacle = { id: string; box: Box; /** owner card id (rows belong to their card) */ owner?: string };

export const FLATTEN_STEP = 8;
export const BEND_DEGREES = 30;
export const OVERLAP_TOLERANCE = 1;
const CELL = 128;
const INSET = 2;

export type EdgeGeometryMetrics = { id: string; length: number; bends: number; intersections: number; crossings: number; overlap: number };
export type GeometryMetrics = {
  edges: number;
  totalLength: number;
  maxLength: number;
  bends: number;
  intersectingEdges: number;
  intersections: number;
  crossings: number;
  overlapLength: number;
  perEdge: EdgeGeometryMetrics[];
};

const key = (cx: number, cy: number) => `${cx},${cy}`;
function cellsOf(x0: number, y0: number, x1: number, y1: number, visit: (k: string) => void) {
  for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++) {
    for (let cy = Math.floor(Math.min(y0, y1) / CELL); cy <= Math.floor(Math.max(y0, y1) / CELL); cy++) {visit(key(cx, cy));}
  }
}

/** Does segment ab pass through the open box (Liang–Barsky)? */
export function segmentHitsBox(a: Pt, b: Pt, r: Box): boolean {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  const clip = (p: number, q: number) => {
    if (p === 0) {return q > 0;}
    const t = q / p;
    if (p < 0) { if (t > t1) {return false;} if (t > t0) {t0 = t;} }
    else { if (t < t0) {return false;} if (t < t1) {t1 = t;} }
    return true;
  };
  return clip(-dx, a.x - r.x) && clip(dx, r.x + r.w - a.x) && clip(-dy, a.y - r.y) && clip(dy, r.y + r.h - a.y) && t1 - t0 > 1e-9;
}

/** Proper intersection of segments ab and cd (shared end points and touching ends excluded). */
export function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (Math.abs(den) < 1e-12) {return false;}
  const u = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den;
  const v = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den;
  return u > 1e-6 && u < 1 - 1e-6 && v > 1e-6 && v < 1 - 1e-6;
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * `opts.overlap: false` (P18-C2B layout guard) skips only the parallel-overlap pass (overlapLength and per-edge overlap
 * stay 0); every other value is computed by the same code and is identical.
 */
export function measureGeometry(edges: readonly MetricEdge[], obstacles: readonly Obstacle[], opts: { overlap?: boolean } = {}): GeometryMetrics {
  const lines = edges.map((e) => flatten(e.cmds as Cmd[], FLATTEN_STEP));
  const per: EdgeGeometryMetrics[] = edges.map((e, i) => {
    const pts = lines[i];
    let length = 0, bends = 0;
    for (let k = 1; k < pts.length; k++) {length += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);}
    const cosLimit = Math.cos((BEND_DEGREES * Math.PI) / 180);
    let prev: Pt | null = null;
    for (let k = 1; k < pts.length; k++) {
      const dx = pts[k].x - pts[k - 1].x, dy = pts[k].y - pts[k - 1].y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) {continue;}
      const dir = { x: dx / len, y: dy / len };
      if (prev && prev.x * dir.x + prev.y * dir.y < cosLimit) {bends++;}
      prev = dir;
    }
    return { id: e.id, length, bends, intersections: 0, crossings: 0, overlap: 0 };
  });
  // obstacles in a grid
  const obstacleGrid = new Map<string, number[]>();
  obstacles.forEach((o, i) => cellsOf(o.box.x, o.box.y, o.box.x + o.box.w, o.box.y + o.box.h, (k) => {
    const l = obstacleGrid.get(k); if (l) {l.push(i);} else {obstacleGrid.set(k, [i]);}
  }));
  edges.forEach((e, i) => {
    const own = new Set(e.ends);
    const hit = new Set<number>();
    const pts = lines[i];
    for (let k = 1; k < pts.length; k++) {
      cellsOf(pts[k - 1].x, pts[k - 1].y, pts[k].x, pts[k].y, (c) => {
        for (const oi of obstacleGrid.get(c) ?? []) {
          if (hit.has(oi)) {continue;}
          const o = obstacles[oi];
          if (own.has(o.id) || (o.owner && own.has(o.owner))) {continue;}
          const b = { x: o.box.x + INSET, y: o.box.y + INSET, w: Math.max(0, o.box.w - 2 * INSET), h: Math.max(0, o.box.h - 2 * INSET) };
          if (segmentHitsBox(pts[k - 1], pts[k], b)) {hit.add(oi);}
        }
      });
    }
    per[i].intersections = hit.size;
  });
  // segments in a grid, for crossings and overlap
  type Seg = { e: number; a: Pt; b: Pt };
  const segGrid = new Map<string, Seg[]>();
  lines.forEach((pts, e) => {
    for (let k = 1; k < pts.length; k++) {
      const seg = { e, a: pts[k - 1], b: pts[k] };
      cellsOf(seg.a.x, seg.a.y, seg.b.x, seg.b.y, (c) => { const l = segGrid.get(c); if (l) {l.push(seg);} else {segGrid.set(c, [seg]);} });
    }
  });
  const crossedPairs = new Set<string>();
  for (const list of segGrid.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const s = list[i], t = list[j];
        if (s.e === t.e) {continue;}
        const pair = s.e < t.e ? `${s.e}:${t.e}` : `${t.e}:${s.e}`;
        if (crossedPairs.has(pair)) {continue;}
        if (segmentsCross(s.a, s.b, t.a, t.b)) {crossedPairs.add(pair);}
      }
    }
  }
  for (const pair of crossedPairs) { const [a, b] = pair.split(":").map(Number); per[a].crossings++; per[b].crossings++; }
  // overlap: sampled points of a route within tolerance of another route's segment
  if (opts.overlap !== false) {lines.forEach((pts, e) => {
    let overlap = 0;
    for (let k = 1; k < pts.length; k++) {
      const mid = { x: (pts[k - 1].x + pts[k].x) / 2, y: (pts[k - 1].y + pts[k].y) / 2 };
      const near = segGrid.get(key(Math.floor(mid.x / CELL), Math.floor(mid.y / CELL))) ?? [];
      if (near.some((s) => s.e !== e && distToSegment(mid, s.a, s.b) <= OVERLAP_TOLERANCE)) {overlap += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);}
    }
    per[e].overlap = overlap;
  });}
  return {
    edges: edges.length,
    totalLength: per.reduce((s, x) => s + x.length, 0),
    maxLength: per.reduce((m, x) => Math.max(m, x.length), 0),
    bends: per.reduce((s, x) => s + x.bends, 0),
    intersectingEdges: per.filter((x) => x.intersections > 0).length,
    intersections: per.reduce((s, x) => s + x.intersections, 0),
    crossings: crossedPairs.size,
    overlapLength: per.reduce((s, x) => s + x.overlap, 0),
    perEdge: per,
  };
}
