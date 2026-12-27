/**
 * P18-C3A: selective obstacle-aware hybrid edge routing. Pure; world coordinates; node positions are never changed.
 *
 *   R0 the canonical route (edgeRoute.ts, P18-C1) — kept whenever it passes no obstacle;
 *   R1 local detour — only around the obstacles the route passes, along their clearance-inflated boundary;
 *   R2 bounded orthogonal search — a sparse rectilinear visibility grid inside the route's corridor, A* with a bend
 *      penalty and a visited-node cap, only when R1 fails;
 *   R3 the policy: reuse → R1 → R2 → keep R0 with the failure reason.
 *
 * The obstacle model (OBSTACLE-MODEL.md): code cards, member rows (owned by their card), group headers and collapsed
 * group bodies are obstacles; open group containers are not (relations must enter and leave them). An edge's own end
 * boxes are passable only on its end stubs (from the anchor to the first point outside the end box); the interior of
 * the route must not re-enter them ("own re-entry" is reported separately from the P18-C1 metric, which ignores own
 * boxes).
 *
 * Reusable for P18-C3B / C3C (edge-aware local layout): which obstacles (and owners) block which edge
 * (`analyzeRoute`), crossing positions (`evaluateRoutes`), the spatial index, each route's corridor, the routes a box
 * move affects (`affectedRoutes`), local re-routing of one edge (`refineRoute`) and a quality / cost evaluation.
 */
import type { Box } from "./geometryMetrics";
import { segmentHitsBox, segmentsCross } from "./geometryMetrics";
import { flatten, type Cmd, type Pt } from "./pathGeometry";

export type ObstacleKind = "card" | "row" | "header" | "group" | "label";
export type RouteObstacle = { id: string; owner: string; kind: ObstacleKind; box: Box };

export const ROUTE_CLEARANCE = 12;
const FLAT = 8;
const INSET = 2;
const CELL = 128;
const OFF = 1 << 20, SPAN = 1 << 21;

const cellKey = (cx: number, cy: number) => (cx + OFF) * SPAN + (cy + OFF);
function forCells(b: Box, visit: (k: number) => void) {
  const x0 = Math.floor(b.x / CELL), x1 = Math.floor((b.x + b.w) / CELL), y0 = Math.floor(b.y / CELL), y1 = Math.floor((b.y + b.h) / CELL);
  for (let cx = x0; cx <= x1; cx++) {for (let cy = y0; cy <= y1; cy++) {visit(cellKey(cx, cy));}}
}
const inflate = (b: Box, d: number): Box => ({ x: b.x - d, y: b.y - d, w: b.w + 2 * d, h: b.h + 2 * d });
const inset = (b: Box): Box => ({ x: b.x + INSET, y: b.y + INSET, w: Math.max(0, b.w - 2 * INSET), h: Math.max(0, b.h - 2 * INSET) });
const boxesOverlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export function bboxOf(pts: readonly Pt[], pad = 0): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

/** Uniform grid of obstacles (128 px cells, as geometryMetrics.ts) with a content hash per cell (cache epochs). */
export class ObstacleIndex {
  readonly obstacles: readonly RouteObstacle[];
  readonly byId = new Map<string, RouteObstacle>();
  private readonly grid = new Map<number, number[]>();
  private readonly cellHash = new Map<number, number>();
  constructor(obstacles: readonly RouteObstacle[]) {
    this.obstacles = obstacles;
    obstacles.forEach((o, i) => {
      this.byId.set(o.id, o);
      forCells(o.box, (k) => {
        const l = this.grid.get(k);
        if (l) {l.push(i);} else {this.grid.set(k, [i]);}
        let h = this.cellHash.get(k) ?? 2166136261;
        const s = `${o.id}|${o.box.x}|${o.box.y}|${o.box.w}|${o.box.h}`;
        for (let c = 0; c < s.length; c++) {h = Math.imul(h ^ s.charCodeAt(c), 16777619);}
        this.cellHash.set(k, h >>> 0);
      });
    });
  }
  /** Obstacles whose box meets `b`. */
  query(b: Box): RouteObstacle[] {
    const seen = new Set<number>();
    const out: RouteObstacle[] = [];
    forCells(b, (k) => {
      for (const i of this.grid.get(k) ?? []) {
        if (seen.has(i)) {continue;}
        seen.add(i);
        if (boxesOverlap(this.obstacles[i].box, b)) {out.push(this.obstacles[i]);}
      }
    });
    return out;
  }
  /** Obstacle indices registered in the cells a segment's bounding box covers. */
  private candidates(a: Pt, b: Pt, pad: number): number[] {
    const seen = new Set<number>();
    forCells({ x: Math.min(a.x, b.x) - pad, y: Math.min(a.y, b.y) - pad, w: Math.abs(a.x - b.x) + 2 * pad, h: Math.abs(a.y - b.y) + 2 * pad }, (k) => {
      for (const i of this.grid.get(k) ?? []) {seen.add(i);}
    });
    return [...seen];
  }
  /** First obstacle a segment passes through (inset boxes, as the P18-C1 metric), skipping those `skip` accepts. */
  segmentHit(a: Pt, b: Pt, skip: (o: RouteObstacle) => boolean, clearance = 0): RouteObstacle | null {
    for (const i of this.candidates(a, b, clearance)) {
      const o = this.obstacles[i];
      if (skip(o)) {continue;}
      if (segmentHitsBox(a, b, clearance ? inflate(o.box, clearance - INSET) : inset(o.box))) {return o;}
    }
    return null;
  }
  /** The obstacle a segment meets first when walking from `a` (the nearest by box distance to `a`), or null. */
  segmentFirstHit(a: Pt, b: Pt, skip: (o: RouteObstacle) => boolean): RouteObstacle | null {
    let best: RouteObstacle | null = null, bestD = Infinity;
    for (const i of this.candidates(a, b, 0)) {
      const o = this.obstacles[i];
      if (skip(o) || !segmentHitsBox(a, b, inset(o.box))) {continue;}
      const dx = Math.max(o.box.x - a.x, 0, a.x - (o.box.x + o.box.w)), dy = Math.max(o.box.y - a.y, 0, a.y - (o.box.y + o.box.h));
      const d = Math.hypot(dx, dy);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }
  /** A signature of every obstacle in the cells of `b`: equal signatures mean no obstacle there moved, appeared or left. */
  signature(b: Box): number {
    let h = 2166136261;
    forCells(b, (k) => { h = Math.imul(h ^ (this.cellHash.get(k) ?? 7), 16777619); });
    return h >>> 0;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// analysis: which obstacles block which edge (reusable for layout work)
// ---------------------------------------------------------------------------------------------------------------

export type RouteEnds = {
  id: string;
  cmds: readonly Cmd[];
  /** visible box ids of the source / target (a member end's card; a group end's group): obstacles they own are "own" */
  source: string;
  target: string;
  /** same-card brackets are local by design and never re-routed */
  sameCard?: boolean;
};

export type ObstacleHit = { obstacle: string; owner: string; kind: ObstacleKind; own: boolean; at: Pt };

export type RouteAnalysis = {
  pts: Pt[];
  /** last index of the source stub and first index of the target stub (the stubs may pass their own end boxes) */
  head: number;
  tail: number;
  hits: ObstacleHit[];
  /** distinct owners of non-own hits: the nodes / groups that block this edge */
  blockers: string[];
  length: number;
  bends: number;
  corridor: Box;
};

const own = (e: RouteEnds) => (o: RouteObstacle) => o.owner === e.source || o.owner === e.target || o.id === e.source || o.id === e.target;

function lengthOf(pts: readonly Pt[]) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) {l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);}
  return l;
}
export function bendsOf(pts: readonly Pt[]) {
  const cos = Math.cos((30 * Math.PI) / 180);
  let n = 0, prev: Pt | null = null;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y, l = Math.hypot(dx, dy);
    if (l < 1e-6) {continue;}
    const d = { x: dx / l, y: dy / l };
    if (prev && prev.x * d.x + prev.y * d.y < cos) {n++;}
    prev = d;
  }
  return n;
}

function stubs(pts: readonly Pt[], e: RouteEnds, index: ObstacleIndex) {
  const sBox = index.byId.get(e.source)?.box, tBox = index.byId.get(e.target)?.box;
  const outside = (p: Pt, b?: Box) => !b || p.x < b.x - INSET || p.x > b.x + b.w + INSET || p.y < b.y - INSET || p.y > b.y + b.h + INSET;
  let head = 0;
  while (head < pts.length - 1 && !outside(pts[head], sBox)) {head++;}
  let tail = pts.length - 1;
  while (tail > head && !outside(pts[tail], tBox)) {tail--;}
  return { head, tail };
}

/** Obstacles the route passes, with own-box re-entries on its interior; deterministic. */
export function analyzeRoute(e: RouteEnds, index: ObstacleIndex, pts = flatten(e.cmds as Cmd[], FLAT)): RouteAnalysis {
  const { head, tail } = stubs(pts, e, index);
  const isOwn = own(e);
  const seen = new Set<string>();
  const hits: ObstacleHit[] = [];
  for (let k = 1; k < pts.length; k++) {
    const interior = k > head && k <= tail;
    const a = pts[k - 1], b = pts[k];
    let o = index.segmentHit(a, b, (x) => seen.has(x.id) || (!interior && isOwn(x)));
    while (o) {
      seen.add(o.id);
      hits.push({ obstacle: o.id, owner: o.owner, kind: o.kind, own: isOwn(o), at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } });
      o = index.segmentHit(a, b, (x) => seen.has(x.id) || (!interior && isOwn(x)));
    }
  }
  return { pts, head, tail, hits, blockers: [...new Set(hits.filter((h) => !h.own).map((h) => h.owner))], length: lengthOf(pts), bends: bendsOf(pts), corridor: bboxOf(pts, ROUTE_CLEARANCE) };
}

// ---------------------------------------------------------------------------------------------------------------
// R1: local detour around the boundary of each obstacle the interior passes
// ---------------------------------------------------------------------------------------------------------------

/** The box to go around: a row's whole card (rows are inside it), otherwise the obstacle itself. */
function blockBox(o: RouteObstacle, index: ObstacleIndex, ring = ROUTE_CLEARANCE): Box {
  return inflate(o.kind === "row" ? index.byId.get(o.owner)?.box ?? o.box : o.box, ring);
}

function polylineFree(pts: readonly Pt[], e: RouteEnds, index: ObstacleIndex, from: number, to: number, clearance = 0) {
  for (let k = from + 1; k <= to; k++) {if (index.segmentHit(pts[k - 1], pts[k], () => false, clearance)) {return false;}}
  void e;
  return true;
}

function aroundBox(a: Pt, b: Pt, B: Box): Pt[][] {
  const TL = { x: B.x, y: B.y }, TR = { x: B.x + B.w, y: B.y }, BR = { x: B.x + B.w, y: B.y + B.h }, BL = { x: B.x, y: B.y + B.h };
  const ring = [TL, TR, BR, BL];
  const core = { x: B.x + 0.5, y: B.y + 0.5, w: Math.max(0, B.w - 1), h: Math.max(0, B.h - 1) };
  const sees = (p: Pt, q: Pt) => !segmentHitsBox(p, q, core);
  const out: Pt[][] = [];
  for (const dir of [1, -1]) {
    for (let s = 0; s < 4; s++) {
      if (!sees(a, ring[s])) {continue;}
      const path = [ring[s]];
      let i = s, ok = sees(ring[s], b);
      for (let n = 0; n < 3 && !ok; n++) { i = (i + dir + 4) % 4; path.push(ring[i]); ok = sees(ring[i], b); }
      if (ok) {out.push(path);}
    }
  }
  return out;
}

const simplify = (pts: Pt[]) => {
  const out: Pt[] = [];
  for (const p of pts) {
    if (out.length && Math.abs(out[out.length - 1].x - p.x) < 0.01 && Math.abs(out[out.length - 1].y - p.y) < 0.01) {continue;}
    if (out.length >= 2) {
      const a = out[out.length - 2], b = out[out.length - 1];
      const cross = (b.x - a.x) * (p.y - b.y) - (b.y - a.y) * (p.x - b.x);
      if (Math.abs(cross) < 0.5) { out[out.length - 1] = p; continue; }
    }
    out.push(p);
  }
  return out;
};

/** R1: replace each blocked stretch of the interior by the shorter clear way around the blocking box. */
export function localDetour(e: RouteEnds, index: ObstacleIndex, an: RouteAnalysis, maxRounds = 6, ring = ROUTE_CLEARANCE, clearance = 0, chain = false): Pt[] | null {
  let pts = an.pts.slice();
  let { head, tail } = an;
  for (let round = 0; round < maxRounds; round++) {
    // first interior segment that passes an obstacle
    let k = -1, o: RouteObstacle | null = null;
    // chain: the obstacle met first along the segment is detoured first (the way round it starts from the route's own point, so it must not cross a nearer one)
    for (let j = head + 1; j <= tail; j++) { o = chain ? index.segmentFirstHit(pts[j - 1], pts[j], () => false) : index.segmentHit(pts[j - 1], pts[j], () => false); if (o) { k = j; break; } }
    if (!o) {return pts;}
    const B = blockBox(o, index, ring);
    const inB = (p: Pt) => p.x > B.x && p.x < B.x + B.w && p.y > B.y && p.y < B.y + B.h;
    let i = k - 1;
    while (i > head && inB(pts[i])) {i--;}
    let j = k;
    while (j < tail && (inB(pts[j]) || segmentHitsBox(pts[j], pts[Math.min(j + 1, tail)], B))) {j++;}
    const a = pts[i], b = pts[j];
    let best: Pt[] | null = null, bestLen = Infinity;
    for (const way of aroundBox(a, b, B)) {
      const cand = [a, ...way, b];
      // chain: the last leg (back to the route) may still meet the next obstacle of the same stretch; the next round detours that one. Every other leg must be free.
      if (!polylineFree(cand, e, index, 0, chain ? cand.length - 2 : cand.length - 1, clearance)) {continue;}
      const l = lengthOf(cand);
      if (l < bestLen) { bestLen = l; best = way; }
    }
    if (!best) {return null;}
    pts = [...pts.slice(0, i + 1), ...best, ...pts.slice(j)];
    tail = tail - (j - i - 1) + best.length;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// R2: bounded orthogonal search in the corridor
// ---------------------------------------------------------------------------------------------------------------

export const SEARCH = { corridorPad: 400, maxCoords: 70, maxVisited: 8000, bendPenalty: 40, sharePenalty: 1.5 } as const;

/**
 * Channel occupancy of routes already accepted in this state: horizontal runs per y and vertical runs per x (rounded
 * to 1 px). The search pays `sharePenalty` × length for running along a channel another route already uses, so
 * orthogonal routes spread instead of stacking on the same obstacle boundary (parallel overlap).
 */
export class ChannelUse {
  private readonly h = new Map<number, Array<[number, number]>>();
  private readonly v = new Map<number, Array<[number, number]>>();
  add(pts: readonly Pt[]) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (Math.abs(a.y - b.y) < 0.5) {this.push(this.h, Math.round(a.y), Math.min(a.x, b.x), Math.max(a.x, b.x));}
      else if (Math.abs(a.x - b.x) < 0.5) {this.push(this.v, Math.round(a.x), Math.min(a.y, b.y), Math.max(a.y, b.y));}
    }
  }
  private push(m: Map<number, Array<[number, number]>>, k: number, lo: number, hi: number) { const l = m.get(k); if (l) {l.push([lo, hi]);} else {m.set(k, [[lo, hi]]);} }
  /** length of the segment p–q that runs along a used channel */
  shared(p: Pt, q: Pt): number {
    const horizontal = Math.abs(p.y - q.y) < 0.5;
    const l = (horizontal ? this.h.get(Math.round(p.y)) : this.v.get(Math.round(p.x))) ?? [];
    const lo = horizontal ? Math.min(p.x, q.x) : Math.min(p.y, q.y), hi = horizontal ? Math.max(p.x, q.x) : Math.max(p.y, q.y);
    let s = 0;
    for (const [a, b] of l) {s += Math.max(0, Math.min(hi, b) - Math.max(lo, a));}
    return s;
  }
}

/** Binary heap on f (the search's open list). */
class Heap<T extends { f: number }> {
  private a: T[] = [];
  get size() { return this.a.length; }
  push(x: T) { const a = this.a; a.push(x); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) {break;} [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop(): T { const a = this.a; const top = a[0]; const last = a.pop()!; if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l].f < a[m].f) {m = l;} if (r < a.length && a[r].f < a[m].f) {m = r;} if (m === i) {break;} [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
}

/** R2: an orthogonal route between the end stubs, inside the corridor, or null (no route within the limits). */
export function orthogonalRoute(_e: RouteEnds, index: ObstacleIndex, an: RouteAnalysis, use?: ChannelUse): { pts: Pt[]; visited: number } | null {
  const start = an.pts[an.head], goal = an.pts[an.tail];
  const area = inflate(bboxOf([start, goal]), SEARCH.corridorPad);
  const obs = index.query(area).map((o) => blockBox(o, index));
  const pick = (vals: number[], centre: number) => [...new Set(vals.map((v) => Math.round(v * 2) / 2))].sort((p, q) => Math.abs(p - centre) - Math.abs(q - centre)).slice(0, SEARCH.maxCoords).sort((p, q) => p - q);
  const xs = pick([start.x, goal.x, ...obs.flatMap((b) => [b.x, b.x + b.w])].filter((x) => x >= area.x && x <= area.x + area.w), (start.x + goal.x) / 2);
  const ys = pick([start.y, goal.y, ...obs.flatMap((b) => [b.y, b.y + b.h])].filter((y) => y >= area.y && y <= area.y + area.h), (start.y + goal.y) / 2);
  const xi = xs.indexOf(Math.round(start.x * 2) / 2), yi = ys.indexOf(Math.round(start.y * 2) / 2);
  const xg = xs.indexOf(Math.round(goal.x * 2) / 2), yg = ys.indexOf(Math.round(goal.y * 2) / 2);
  if (xi < 0 || yi < 0 || xg < 0 || yg < 0) {return null;}
  const W = xs.length;
  const id = (x: number, y: number) => y * W + x;
  const freeCache = new Map<number, boolean>();
  const free = (p: Pt, q: Pt, k: number) => { let v = freeCache.get(k); if (v === undefined) { v = !index.segmentHit(p, q, () => false); freeCache.set(k, v); } return v; };
  type N = { x: number; y: number; d: number; g: number; f: number };
  const best = new Map<number, number>(), prev = new Map<number, number>();
  const open = new Heap<N>();
  open.push({ x: xi, y: yi, d: -1, g: 0, f: 0 });
  best.set(id(xi, yi) * 4 + 0, 0);
  let visited = 0;
  const pt = (x: number, y: number) => ({ x: xs[x], y: ys[y] });
  while (open.size && visited < SEARCH.maxVisited) {
    const n = open.pop();
    visited++;
    if (n.x === xg && n.y === yg) {
      const path: Pt[] = [];
      let key = id(n.x, n.y) * 4 + Math.max(0, n.d);
      path.push(pt(n.x, n.y));
      while (prev.has(key)) { key = prev.get(key)!; const c = Math.floor(key / 4); path.push(pt(c % W, Math.floor(c / W))); }
      return { pts: path.reverse(), visited };
    }
    const moves = [[1, 0, 0], [-1, 0, 1], [0, 1, 2], [0, -1, 3]];
    for (const [dx, dy, d] of moves) {
      const x = n.x + dx, y = n.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= ys.length) {continue;}
      const p = pt(n.x, n.y), q = pt(x, y);
      const ek = Math.min(id(n.x, n.y), id(x, y)) * 2 + (dy === 0 ? 0 : 1);
      if (!free(p, q, ek)) {continue;}
      const g = n.g + Math.abs(q.x - p.x) + Math.abs(q.y - p.y) + (n.d >= 0 && n.d !== d ? SEARCH.bendPenalty : 0) + (use ? SEARCH.sharePenalty * use.shared(p, q) : 0);
      const key = id(x, y) * 4 + d;
      if ((best.get(key) ?? Infinity) <= g) {continue;}
      best.set(key, g);
      prev.set(key, id(n.x, n.y) * 4 + Math.max(0, n.d));
      const gp = pt(xg, yg);
      open.push({ x, y, d, g, f: g + Math.abs(gp.x - q.x) + Math.abs(gp.y - q.y) });
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// commands, smoothing, R3 policy
// ---------------------------------------------------------------------------------------------------------------

/** Polyline → commands with rounded corners (radius ≤ 12, half of the shorter adjacent segment). */
export function roundedCommands(pts: readonly Pt[], radius = 12): Cmd[] {
  const cmds: Cmd[] = [{ c: "M", p: [pts[0].x, pts[0].y] }];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(radius, l1 / 2, l2 / 2);
    if (r < 1) { cmds.push({ c: "L", p: [b.x, b.y] }); continue; }
    const p1 = { x: b.x + ((a.x - b.x) * r) / l1, y: b.y + ((a.y - b.y) * r) / l1 }, p2 = { x: b.x + ((c.x - b.x) * r) / l2, y: b.y + ((c.y - b.y) * r) / l2 };
    cmds.push({ c: "L", p: [p1.x, p1.y] }, { c: "Q", p: [b.x, b.y, p2.x, p2.y] });
  }
  const z = pts[pts.length - 1];
  cmds.push({ c: "L", p: [z.x, z.y] });
  return cmds;
}

export type RouteMethod = "reuse" | "samecard" | "detour" | "search" | "fallback";
export type RefinedRoute = {
  id: string;
  cmds: Cmd[];
  method: RouteMethod;
  reason: string | null;
  /** obstacles the canonical route passes (with owners), and those the result still passes */
  before: ObstacleHit[];
  after: ObstacleHit[];
  blockers: string[];
  /** canonical ∪ result bounding box + clearance: obstacles changing inside it invalidate this route */
  corridor: Box;
  /** the index signature over the corridor when the route was made (cache epoch) */
  signature: number;
  visited: number;
  /** the polyline of a detour / search result (before rounding), for channel nudging */
  pts?: Pt[];
};

export const ACCEPT = { lengthFactor: 1.8, lengthSlack: 300, extraBends: 6 } as const;
export type RoutePolicy = {
  detour: boolean; search: boolean; /** P18-C3A2: limited route simplification of results */ simplify?: boolean;
  /** P18-C3C R4-A (lab): per-edge detour ring spread, 0..spread-1 steps of NUDGE.gap beyond the clearance, chosen by a hash of the edge id (independent of other routes); a wider ring must keep NUDGE_CLEARANCE from every obstacle, else the next narrower ring is tried */
  spread?: number;
  /** Corners a detour may add beyond the canonical route's (default ACCEPT.extraBends). A route that crosses several protected regions (a group's own label at each end and one between) needs more than a card-avoiding detour. */
  extraBends?: number;
  /** A stretch that passes several obstacles in a row is detoured one obstacle after the other (the leg back to the route may meet the next one). Default: the whole way round one obstacle must be free. */
  chainDetour?: boolean;
};
const idHash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) {h = Math.imul(h ^ s.charCodeAt(i), 16777619);} return h >>> 0; };
export const HYBRID: RoutePolicy = { detour: true, search: true };

const badness = (hits: readonly ObstacleHit[]) => hits.length;

/** R3: reuse a clear canonical route; else try R1, then R2; keep the canonical route (with the reason) otherwise. */
export function refineRoute(e: RouteEnds, index: ObstacleIndex, policy: RoutePolicy = HYBRID, use?: ChannelUse): RefinedRoute {
  const an = analyzeRoute(e, index);
  const base = { id: e.id, before: an.hits, blockers: an.blockers, visited: 0 };
  const finish = (cmds: Cmd[], method: RouteMethod, reason: string | null, after: ObstacleHit[], pts: Pt[], visited = 0): RefinedRoute => {
    const corridor = bboxOf([...an.pts, ...pts], ROUTE_CLEARANCE);
    return { ...base, cmds, method, reason, after, corridor, signature: index.signature(corridor), visited };
  };
  if (e.sameCard) {return finish(e.cmds as Cmd[], "samecard", null, an.hits, an.pts);}
  if (!an.hits.length) {return finish(e.cmds as Cmd[], "reuse", null, [], an.pts);}
  const tryPts = (pts: Pt[] | null, method: RouteMethod, visited: number): RefinedRoute | string => {
    if (!pts) {return "no-route";}
    const full = policy.simplify ? simplifyRoute(simplify(pts), e, index) : simplify(pts);
    for (const cmds of [roundedCommands(full), roundedCommands(full, 0)]) {
      const a2 = analyzeRoute({ ...e, cmds }, index);
      if (badness(a2.hits) >= badness(an.hits)) {continue;}
      if (a2.length > ACCEPT.lengthFactor * an.length + ACCEPT.lengthSlack) {return "too-long";}
      if (a2.bends > an.bends + (policy.extraBends ?? ACCEPT.extraBends)) {return "too-many-bends";}
      if (use && method === "search") {use.add(full);}
      return { ...finish(cmds, method, null, a2.hits, a2.pts, visited), pts: full };
    }
    return "no-improvement";
  };
  let why = "";
  if (policy.detour) {
    for (let k = policy.spread ? idHash(e.id) % policy.spread : 0; k > 0; k--) {
      const r = tryPts(localDetour(e, index, an, 6, ROUTE_CLEARANCE + k * NUDGE.gap, NUDGE_CLEARANCE, policy.chainDetour), "detour", 0);
      if (typeof r !== "string") {return r;}
    }
    const r = tryPts(localDetour(e, index, an, 6, ROUTE_CLEARANCE, 0, policy.chainDetour), "detour", 0);
    if (typeof r !== "string") {return r;}
    why = `detour: ${r}`;
  }
  if (policy.search) {
    const s = orthogonalRoute(e, index, an, use);
    const full = s ? [...an.pts.slice(0, an.head + 1), ...s.pts.slice(1, -1), ...an.pts.slice(an.tail)] : null;
    const r = tryPts(full, "search", s?.visited ?? SEARCH.maxVisited);
    if (typeof r !== "string") {return r;}
    why = why ? `${why}; search: ${r}` : `search: ${r}`;
  }
  return finish(e.cmds as Cmd[], "fallback", why || "disabled", an.hits, an.pts);
}

/** Routes whose corridor meets the old or the new box of a moved / added / removed obstacle (spatial invalidation). */
export function affectedRoutes(routes: Iterable<{ id: string; corridor: Box }>, oldBox: Box | null, newBox: Box | null): string[] {
  const out: string[] = [];
  for (const r of routes) {if ((oldBox && boxesOverlap(r.corridor, oldBox)) || (newBox && boxesOverlap(r.corridor, newBox))) {out.push(r.id);}}
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// evaluation (quality and cost), crossing positions
// ---------------------------------------------------------------------------------------------------------------

export type RouteQuality = {
  edges: number;
  hitEdges: number;
  hits: Record<ObstacleKind | "own", number>;
  crossings: number;
  crossingPoints: Array<{ a: string; b: string; at: Pt }>;
  length: { total: number; median: number; p95: number };
  bends: number;
};

/** Quality of a set of routes on one index: obstacle hits by kind (own re-entry apart), crossings with positions. */
export function evaluateRoutes(routes: readonly RouteEnds[], index: ObstacleIndex): RouteQuality {
  const hits: RouteQuality["hits"] = { card: 0, row: 0, header: 0, group: 0, label: 0, own: 0 };
  let hitEdges = 0, bends = 0;
  const lens: number[] = [];
  const lines = routes.map((r) => flatten(r.cmds as Cmd[], FLAT));
  routes.forEach((r, i) => {
    const an = analyzeRoute(r, index, lines[i]);
    if (an.hits.some((h) => !h.own)) {hitEdges++;}
    for (const h of an.hits) {if (h.own) {hits.own++;} else {hits[h.kind]++;}}
    bends += an.bends;
    lens.push(an.length);
  });
  const grid = new Map<number, Array<[number, number]>>();
  lines.forEach((pts, e) => { for (let k = 1; k < pts.length; k++) {forCells(bboxOf([pts[k - 1], pts[k]]), (c) => { const l = grid.get(c); if (l) {l.push([e, k]);} else {grid.set(c, [[e, k]]);} });} });
  const pairs = new Map<string, Pt>();
  for (const l of grid.values()) {
    for (let i = 0; i < l.length; i++) {
      for (let j = i + 1; j < l.length; j++) {
        const [ea, ka] = l[i], [eb, kb] = l[j];
        if (ea === eb) {continue;}
        const key = ea < eb ? `${ea}:${eb}` : `${eb}:${ea}`;
        if (pairs.has(key)) {continue;}
        const a = lines[ea], b = lines[eb];
        if (segmentsCross(a[ka - 1], a[ka], b[kb - 1], b[kb])) {pairs.set(key, { x: (a[ka - 1].x + a[ka].x) / 2, y: (a[ka - 1].y + a[ka].y) / 2 });}
      }
    }
  }
  lens.sort((x, y) => x - y);
  const q = (f: number) => (lens.length ? lens[Math.min(lens.length - 1, Math.floor(f * lens.length))] : 0);
  return {
    edges: routes.length, hitEdges, hits, crossings: pairs.size,
    crossingPoints: [...pairs].map(([k, at]) => { const [a, b] = k.split(":").map(Number); return { a: routes[a].id, b: routes[b].id, at }; }),
    length: { total: lens.reduce((s, x) => s + x, 0), median: q(0.5), p95: q(0.95) }, bends,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// channel nudging: orthogonal runs that share a channel are spread into lanes
// ---------------------------------------------------------------------------------------------------------------

export const NUDGE = { gap: 6, maxLanes: 4 } as const;
/** P18-C3C R4-B (lab): "fixed" = C3A2 lanes; "width" = only lanes that fit the free width beside the run */
export type LaneMode = "fixed" | "width";
/** free distance from a run's line to the nearest obstacle on its + and − side, along the run's extent (≤ 64 px looked at) */
function freeRoom(index: ObstacleIndex, r: { horizontal: boolean; at: number; lo: number; hi: number }) {
  const reach = 64;
  const area = r.horizontal ? { x: r.lo, y: r.at - reach, w: r.hi - r.lo, h: 2 * reach } : { x: r.at - reach, y: r.lo, w: 2 * reach, h: r.hi - r.lo };
  let plus = reach, minus = reach;
  for (const o of index.query(area)) {
    const b = o.box;
    const near = r.horizontal ? b.x < r.hi && r.lo < b.x + b.w : b.y < r.hi && r.lo < b.y + b.h;
    if (!near) {continue;}
    const lo = r.horizontal ? b.y : b.x, hi = r.horizontal ? b.y + b.h : b.x + b.w;
    if (lo >= r.at) {plus = Math.min(plus, lo - r.at);}
    else if (hi <= r.at) {minus = Math.min(minus, r.at - hi);}
    else { plus = 0; minus = 0; }
  }
  return { plus, minus };
}

/**
 * Orthogonal runs of different routes on the same channel (same y for horizontal, same x for vertical, overlapping
 * extents) are offset into lanes (±gap, ±2·gap, … up to maxLanes), keeping their order. The first and last segments of a
 * route (its end stubs) are never moved, so anchors stay exact. A route whose nudged version passes more obstacles
 * than before keeps its un-nudged polyline. Returns the nudged commands per route id.
 */
export function nudgeChannels(routes: ReadonlyArray<{ e: RouteEnds; r: RefinedRoute }>, index: ObstacleIndex): Map<string, Cmd[]> {
  const out = new Map<string, Cmd[]>();
  drive(nudgeChannelsSteps(routes, index, out));
  return out;
}

/** P18-C3B: runs a resumable step generator to completion (the synchronous form; identical results). */
/** P18-C3C: each yield names its unit (profiling; the refiner ignores it). */
export type StepLabel = "scan" | "place" | "round" | "grid" | "decide" | "ngrid" | "validate" | "cross" | "border";
export function drive(g: Generator<StepLabel | undefined, void, unknown>) { while (!g.next().done) { /* every step */ } }

/** nudgeChannels as resumable steps: one yield per route scanned, per run placed, per route rounded and checked. */
export function* nudgeChannelsSteps(routes: ReadonlyArray<{ e: RouteEnds; r: RefinedRoute }>, index: ObstacleIndex, out: Map<string, Cmd[]>, lanes: LaneMode = "fixed"): Generator<StepLabel | undefined, void, unknown> {
  type Run = { route: number; seg: number; horizontal: boolean; at: number; lo: number; hi: number };
  const lines = routes.map(({ r }) => (r.pts ? r.pts.map((p) => ({ ...p })) : null));
  const runs: Run[] = [];
  for (let route = 0; route < lines.length; route++) {
    const pts = lines[route];
    yield "scan";
    if (!pts) {continue;}
    for (let seg = 2; seg < pts.length - 1; seg++) {
      const a = pts[seg - 1], b = pts[seg];
      if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 1) {runs.push({ route, seg, horizontal: true, at: Math.round(a.y), lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) });}
      else if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 1) {runs.push({ route, seg, horizontal: false, at: Math.round(a.x), lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y) });}
    }
  }
  const groups = new Map<string, Run[]>();
  for (const r of runs) { const k = `${r.horizontal ? "h" : "v"}${r.at}`; const l = groups.get(k); if (l) {l.push(r);} else {groups.set(k, [r]);} }
  for (const list of groups.values()) {
    if (new Set(list.map((r) => r.route)).size < 2) {continue;}
    list.sort((a, b) => a.lo - b.lo || (routes[a.route].e.id < routes[b.route].e.id ? -1 : routes[a.route].e.id > routes[b.route].e.id ? 1 : 0));
    // greedy lanes: a run takes the lowest lane not used by an overlapping run of another route
    const placed: Array<Run & { lane: number }> = [];
    for (const r of list) {
      yield "place";
      const used = new Set(placed.filter((p) => p.route !== r.route && p.lo < r.hi && r.lo < p.hi).map((p) => p.lane));
      let lane = 0;
      if (lanes === "width") {
        // P18-C3C R4-B: only lanes that fit the free width beside this run (NUDGE_CLEARANCE kept); a full channel shares lane 0
        const room = freeRoom(index, r);
        const fits = (l: number) => { const k = Math.ceil(l / 2); return (l % 2 ? room.plus : room.minus) >= k * NUDGE.gap + NUDGE_CLEARANCE + INSET; };
        while (lane < NUDGE.maxLanes * 2 && (used.has(lane) || (lane > 0 && !fits(lane)))) {lane++;}
        if (lane >= NUDGE.maxLanes * 2) {lane = 0;}
      } else {
        while (used.has(lane) && lane < NUDGE.maxLanes * 2) {lane++;}
      }
      placed.push({ ...r, lane });
    }
    for (const r of placed) {
      if (!r.lane) {continue;}
      const off = (r.lane % 2 ? 1 : -1) * Math.ceil(r.lane / 2) * NUDGE.gap;
      const pts = lines[r.route]!;
      const a = pts[r.seg - 1], b = pts[r.seg];
      if (r.horizontal) { a.y += off; b.y += off; } else { a.x += off; b.x += off; }
    }
  }
  for (let i = 0; i < routes.length; i++) {
    const { e, r } = routes[i];
    const pts = lines[i];
    yield "round";
    if (!pts || !r.pts) { out.set(e.id, r.cmds); continue; }
    const cmds = roundedCommands(pts);
    const before = analyzeRoute({ ...e, cmds: r.cmds }, index).hits.length;
    out.set(e.id, analyzeRoute({ ...e, cmds }, index).hits.length <= before ? cmds : r.cmds);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// P18-C3A2: limited route simplification, corner metrics, crossing-aware selection, validated product nudging
// ---------------------------------------------------------------------------------------------------------------

/** A polyline segment is clear when it passes no obstacle (inset boxes, own boxes included: interior only). */
const clear = (a: Pt, b: Pt, index: ObstacleIndex) => !index.segmentHit(a, b, () => false);

/**
 * Limited simplification of a detour / search polyline (no new routing): short segments (< 2 px) merged away, and
 * greedy orthogonal shortcuts — from each interior point, the farthest later interior point reachable by one straight
 * axis-aligned segment or one L (two segments) that passes nothing. The end stubs (anchor to the first point outside
 * the end box) are never touched. Callers re-check the rounded curve.
 */
export function simplifyRoute(pts: Pt[], e: RouteEnds, index: ObstacleIndex): Pt[] {
  const { head, tail } = stubs(pts, e, index);
  if (tail - head < 3) {return pts;}
  const mid = pts.slice(head, tail + 1).filter((p, i, a) => i === 0 || i === a.length - 1 || Math.hypot(p.x - a[i - 1].x, p.y - a[i - 1].y) >= 2);
  const out: Pt[] = [mid[0]];
  let i = 0;
  while (i < mid.length - 1) {
    let next = i + 1, via: Pt | null = null;
    for (let j = mid.length - 1; j > i + 1; j--) {
      const a = mid[i], b = mid[j];
      if ((Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5) && clear(a, b, index)) { next = j; via = null; break; }
      const c1 = { x: b.x, y: a.y }, c2 = { x: a.x, y: b.y };
      if (clear(a, c1, index) && clear(c1, b, index)) { next = j; via = c1; break; }
      if (clear(a, c2, index) && clear(c2, b, index)) { next = j; via = c2; break; }
    }
    if (via) {out.push(via);}
    out.push(mid[next]);
    i = next;
  }
  return simplify([...pts.slice(0, head), ...out, ...pts.slice(tail + 1)]);
}

/** Corner metrics on top of the P18-C1 bend count (which flattens curves): direction changes at polyline vertices. */
export function cornerMetrics(cmds: readonly Cmd[]) {
  const pts: Pt[] = [];
  let rounded = 0;
  for (const c of cmds) {
    if (c.c === "Q") {rounded++; pts.push({ x: c.p[0], y: c.p[1] });}
    pts.push({ x: c.p[c.p.length - 2], y: c.p[c.p.length - 1] });
  }
  const directional = bendsOf(pts);
  return { directional, rounded, waypoints: Math.max(0, cmds.length - 2) };
}

/** Segments of a set of routes in a grid, for crossing counts of one route against all others (one per pair). */
export class CrossingGrid {
  /**
   * P18-C3C: allocation-light layout (the C3A2 grid of [id, j] tuples caused long GC pauses on vite). Each route has a
   * numeric slot and a version; a cell is a packed number array of (slot, j, version, stamp) quadruples. Entries of an
   * older version are stale and skipped (remove is O(1)); the stamp makes a segment pair met in several shared cells
   * count once per segment. Results equal the C3A2 grid's.
   */
  private readonly slotOf = new Map<string, number>();
  private readonly ids: string[] = [];
  private readonly pts: Array<Pt[] | null> = [];
  private readonly ver: number[] = [];
  private readonly grid = new Map<number, number[]>();
  private stamp = 0;
  private version = 0;
  private slot(id: string) { let k = this.slotOf.get(id); if (k === undefined) { k = this.ids.length; this.slotOf.set(id, k); this.ids.push(id); this.pts.push(null); this.ver.push(0); } return k; }
  set(id: string, pts: Pt[]) { const st = { k: 1 }; const r = this.begin(id, pts); while (!this.addChunk(r, pts, st, Infinity)) { /* all */ } }
  /** set() as resumable steps: entering a route's segments, at most WORK_CHUNK cell visits per step */
  *setSteps(id: string, pts: Pt[]): Generator<StepLabel | undefined, void, unknown> {
    const r = this.begin(id, pts);
    const st = { k: 1 };
    while (!this.addChunk(r, pts, st, WORK_CHUNK)) {yield "grid";}
  }
  private begin(id: string, pts: Pt[]) { const r = this.slot(id); this.pts[r] = pts; this.ver[r] = ++this.version; return r; }
  /** enters segments from st.k until `budget` cell visits are used (a segment is never split); true when done */
  private addChunk(r: number, pts: Pt[], st: { k: number }, budget: number): boolean {
    let work = 0;
    const v = this.ver[r];
    for (; st.k < pts.length; st.k++) {
      if (work >= budget) {return false;}
      const a = pts[st.k - 1], b = pts[st.k];
      const x0 = Math.floor(Math.min(a.x, b.x) / CELL), x1 = Math.floor(Math.max(a.x, b.x) / CELL), y0 = Math.floor(Math.min(a.y, b.y) / CELL), y1 = Math.floor(Math.max(a.y, b.y) / CELL);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          work++;
          const c = cellKey(cx, cy);
          let l = this.grid.get(c);
          if (!l) { l = []; this.grid.set(c, l); }
          l.push(r, st.k, v, 0);
        }
      }
    }
    return true;
  }
  /** O(1): the route's grid entries become stale (skipped by version) */
  remove(id: string) { const r = this.slotOf.get(id); if (r !== undefined) { this.pts[r] = null; this.ver[r] = -1; } }
  /** routes (other than `self`) that `pts` properly crosses */
  crossed(pts: readonly Pt[], self: string): number { const st = { k: 1, hit: new Set<number>() }; while (!this.crossChunk(pts, self, st, Infinity)) { /* all */ } return st.hit.size; }
  /** crossed() as resumable steps (at most WORK_CHUNK cell visits + entries per step); `out.n` is complete when it ends */
  *crossedSteps(pts: readonly Pt[], self: string, out: { n: number }): Generator<StepLabel | undefined, void, unknown> {
    const st = { k: 1, hit: new Set<number>() };
    while (!this.crossChunk(pts, self, st, WORK_CHUNK)) {yield "cross";}
    out.n = st.hit.size;
  }
  /** tests segments from st.k until `budget` work is used (a segment is never split); true when done */
  private crossChunk(pts: readonly Pt[], self: string, st: { k: number; hit: Set<number> }, budget: number): boolean {
    let work = 0;
    const hit = st.hit;
    const me = this.slotOf.get(self) ?? -1;
    for (; st.k < pts.length; st.k++) {
      if (work >= budget) {return false;}
      const a = pts[st.k - 1], b = pts[st.k];
      const token = ++this.stamp;
      const x0 = Math.floor(Math.min(a.x, b.x) / CELL), x1 = Math.floor(Math.max(a.x, b.x) / CELL), y0 = Math.floor(Math.min(a.y, b.y) / CELL), y1 = Math.floor(Math.max(a.y, b.y) / CELL);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          const l = this.grid.get(cellKey(cx, cy));
          work++;
          if (!l) {continue;}
          for (let i = 0; i < l.length; i += 4) {
            work++;
            if (l[i + 3] === token) {continue;}
            l[i + 3] = token;
            const r = l[i];
            if (r === me || hit.has(r) || this.ver[r] !== l[i + 2]) {continue;}
            const q = this.pts[r]!, j = l[i + 1];
            if (segmentsCross(a, b, q[j - 1], q[j])) {hit.add(r);}
          }
        }
      }
    }
    return true;
  }
}
/** P18-C3C: work units (cell visits + pair tests) per resumable step inside one crossing count or grid entry */
const WORK_CHUNK = 6000;

export type GuardPolicy = "G0" | "G1" | "G2";
/** G2's trade-off, fixed on the tuning graphs before the holdout (CROSSING-GUARD-VALIDATION.md). */
export const G2 = { rate: 2, cap: 6 } as const;

export type Selection = { id: string; accepted: boolean; deltaCross: number; deltaHits: number; reason: string | null };

/**
 * Crossing-aware acceptance over a whole state, in edge-id order (deterministic; `reverse` only for the order test):
 * every edge starts on its canonical route; an edge with a candidate takes it when the policy allows, given the
 * routes already decided. deltaCross = crossings of the candidate − crossings of the canonical route against the
 * current choice of every other edge; deltaHits = obstacles avoided.
 *   G0 accept (P18-C3A); G1 deltaCross ≤ 0; G2 deltaCross ≤ min(cap, rate × deltaHits).
 */
export function selectRoutes(items: ReadonlyArray<{ e: RouteEnds; r: RefinedRoute }>, policy: GuardPolicy, opts: { reverse?: boolean; rate?: number; cap?: number } = {}): { chosen: Map<string, Cmd[]>; decisions: Selection[] } {
  const out = { chosen: new Map<string, Cmd[]>(), decisions: [] as Selection[] };
  drive(selectRoutesSteps(items, policy, opts, out));
  return out;
}

/** selectRoutes as resumable steps (one yield per edge entered in the grid, one per decision); same order, same state. */
export function* selectRoutesSteps(items: ReadonlyArray<{ e: RouteEnds; r: RefinedRoute }>, policy: GuardPolicy, opts: { reverse?: boolean; rate?: number; cap?: number }, out: { chosen: Map<string, Cmd[]>; decisions: Selection[] }): Generator<StepLabel | undefined, void, unknown> {
  const rate = opts.rate ?? G2.rate, cap = opts.cap ?? G2.cap;
  const chosen = out.chosen;
  const grid = new CrossingGrid();
  const canon = new Map<string, Pt[]>();
  for (const { e } of items) { canon.set(e.id, flatten(e.cmds as Cmd[], FLAT)); yield* grid.setSteps(e.id, canon.get(e.id)!); chosen.set(e.id, e.cmds as Cmd[]); yield "grid"; }
  const order = [...items].sort((a, b) => (a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0));
  if (opts.reverse) {order.reverse();}
  const decisions = out.decisions;
  for (const { e, r } of order) {
    if (r.method !== "detour" && r.method !== "search") {continue;}
    yield "decide";
    const candPts = flatten(r.cmds, FLAT);
    const cA = { n: 0 }, cB = { n: 0 };
    yield* grid.crossedSteps(candPts, e.id, cA);
    yield "decide";
    yield* grid.crossedSteps(canon.get(e.id)!, e.id, cB);
    const dc = cA.n - cB.n;
    const dh = r.before.length - r.after.length;
    const ok = policy === "G0" || (policy === "G1" ? dc <= 0 : dc <= Math.min(cap, rate * dh));
    decisions.push({ id: e.id, accepted: ok, deltaCross: dc, deltaHits: dh, reason: ok ? null : `crossings +${dc} for ${dh} fewer hits` });
    if (ok) { chosen.set(e.id, r.cmds); yield* grid.setSteps(e.id, candPts); }
  }
}

export type NudgeOutcome = { id: string; applied: boolean; reason: string | null };
export const NUDGE_CLEARANCE = 4;

/**
 * Validated nudging of the selected routes (product): nudgeChannels on the routes whose selected commands are their
 * refined result, then per route on the final, rounded curve: no more obstacle hits (own re-entry included), no
 * segment within NUDGE_CLEARANCE of an obstacle that the un-nudged route kept clear, no more crossings against the
 * final routes, length ≤ +5 %, no more directional corners. A route failing any check keeps its un-nudged route.
 */
export function nudgeSelected(items: ReadonlyArray<{ e: RouteEnds; r: RefinedRoute }>, chosen: Map<string, Cmd[]>, index: ObstacleIndex): { final: Map<string, Cmd[]>; outcomes: NudgeOutcome[] } {
  const out = { final: new Map<string, Cmd[]>(), outcomes: [] as NudgeOutcome[] };
  drive(nudgeSelectedSteps(items, chosen, index, out));
  return out;
}

/** nudgeSelected as resumable steps (channel nudging steps, then one yield per grid entry and per validated route). */
export function* nudgeSelectedSteps(items: ReadonlyArray<{ e: RouteEnds; r: RefinedRoute }>, chosen: Map<string, Cmd[]>, index: ObstacleIndex, out: { final: Map<string, Cmd[]>; outcomes: NudgeOutcome[] }, lanes: LaneMode = "fixed"): Generator<StepLabel | undefined, void, unknown> {
  const eligible = items.filter(({ e, r }) => r.pts && chosen.get(e.id) === r.cmds);
  const nudged = new Map<string, Cmd[]>();
  yield* nudgeChannelsSteps(eligible, index, nudged, lanes);
  const final = out.final;
  for (const [id, cmds] of chosen) {final.set(id, cmds);}
  const grid = new CrossingGrid();
  for (const [id, cmds] of chosen) { yield* grid.setSteps(id, flatten(cmds, FLAT)); yield "ngrid"; }
  const near = (cmds: Cmd[], e: RouteEnds) => {
    const pts = flatten(cmds, FLAT); const { head, tail } = stubs(pts, e, index);
    let n = 0; for (let k = head + 1; k <= tail; k++) {if (index.segmentHit(pts[k - 1], pts[k], () => false, NUDGE_CLEARANCE)) {n++;}}
    return n;
  };
  const outcomes = out.outcomes;
  for (const { e, r } of [...eligible].sort((a, b) => (a.e.id < b.e.id ? -1 : 1))) {
    yield "validate";
    const before = r.cmds, after = nudged.get(e.id)!;
    if (after === before) { outcomes.push({ id: e.id, applied: false, reason: "no shared channel" }); continue; }
    const pa = flatten(after, FLAT), pb = flatten(before, FLAT);
    // P18-C3C: the same checks in the same order, with yields between them (and inside the crossing counts)
    const a2 = analyzeRoute({ ...e, cmds: after }, index, pa);
    yield "validate";
    const b2 = analyzeRoute({ ...e, cmds: before }, index, pb);
    let reason: string | null = null;
    if (a2.hits.length > b2.hits.length) {reason = "more obstacle hits";}
    else {
      yield "validate";
      if (near(after, e) > near(before, e)) {reason = "clearance";}
      else {
        const xa = { n: 0 }, xb = { n: 0 };
        yield* grid.crossedSteps(pa, e.id, xa);
        yield* grid.crossedSteps(pb, e.id, xb);
        if (xa.n > xb.n) {reason = "more crossings";}
        else if (a2.length > b2.length * 1.05) {reason = "longer";}
        else if (cornerMetrics(after).directional > cornerMetrics(before).directional) {reason = "more corners";}
      }
    }
    if (!reason) { final.set(e.id, after); yield* grid.setSteps(e.id, pa); }
    outcomes.push({ id: e.id, applied: !reason, reason });
  }
}

export type BatchConfig = { policy: RoutePolicy; guard: GuardPolicy; nudge: boolean; reverse?: boolean; rate?: number; cap?: number; /** P18-C3C R4-B */ lanes?: LaneMode; /** P18-C3C R4-C */ border?: boolean };

export type BatchOutput = { decisions: Selection[]; outcomes: NudgeOutcome[]; final: Map<string, Cmd[]>; border?: NudgeOutcome[] };
/** Selection then nudging of refined items, as resumable steps (P18-C3B); `out` is complete when the generator ends. */
export function* selectAndNudgeSteps(items: ReadonlyArray<{ e: RouteEnds; r: RefinedRoute }>, index: ObstacleIndex, cfg: Omit<BatchConfig, "policy">, out: BatchOutput): Generator<StepLabel | undefined, void, unknown> {
  const sel = { chosen: new Map<string, Cmd[]>(), decisions: out.decisions };
  yield* selectRoutesSteps(items, cfg.guard, cfg, sel);
  if (cfg.nudge) {yield* nudgeSelectedSteps(items, sel.chosen, index, { final: out.final, outcomes: out.outcomes }, cfg.lanes ?? "fixed");}
  else {for (const [id, cmds] of sel.chosen) {out.final.set(id, cmds);}}
  if (cfg.border) { out.border = []; yield* borderSteps(items, out.final, index, out.border); }
}

/** The whole state's routing as the product refiner runs it (refine → select → nudge); the lab calls the same. */
export function routeBatch(ends: readonly RouteEnds[], index: ObstacleIndex, cfg: BatchConfig) {
  const items = ends.map((e) => ({ e, r: refineRoute(e, index, cfg.policy) }));
  const out: BatchOutput = { decisions: [], outcomes: [], final: new Map() };
  drive(selectAndNudgeSteps(items, index, cfg, out));
  return { items, decisions: out.decisions, outcomes: out.outcomes, final: out.final, border: out.border ?? [] };
}

/**
 * P18-C3C R4-C (lab): bus-on-border correction. An interior axis-aligned run (≥ 24 px) of a final route that lies
 * within BORDER.band px of the parallel border of an obstacle it does not own (and overlaps it by ≥ 16 px) is moved to
 * that border's outside at ROUTE_CLEARANCE: every command point on the run's line within its extent (corners included)
 * shifts. Kept only if foreign obstacle hits fall, no hit is added, crossings against the final routes do not rise and
 * the length grows ≤ 5 %. Routes in edge-id order; the card is never moved.
 */
export const BORDER = { band: 6, minRun: 24, minOverlap: 16 } as const;
export function* borderSteps(items: ReadonlyArray<{ e: RouteEnds; r: RefinedRoute }>, final: Map<string, Cmd[]>, index: ObstacleIndex, outcomes: NudgeOutcome[]): Generator<StepLabel | undefined, void, unknown> {
  const grid = new CrossingGrid();
  for (const [id, cmds] of final) { yield* grid.setSteps(id, flatten(cmds, FLAT)); }
  const foreign = (a: RouteAnalysis) => a.hits.filter((h) => !h.own).length;
  for (const { e } of [...items].sort((a, b) => (a.e.id < b.e.id ? -1 : 1))) {
    yield "border";
    const cmds = final.get(e.id);
    if (!cmds || e.sameCard) {continue;}
    const pts = flatten(cmds, FLAT);
    const an = analyzeRoute({ ...e, cmds }, index, pts);
    if (!foreign(an)) {continue;}
    const own = (o: RouteObstacle) => o.owner === e.source || o.owner === e.target || o.id === e.source || o.id === e.target;
    let best: { cmds: Cmd[]; pts: Pt[]; an: RouteAnalysis } | null = null;
    // maximal axis-aligned runs of the interior
    for (let i = an.head + 1; i <= an.tail; ) {
      const vertical = Math.abs(pts[i].x - pts[i - 1].x) < 0.5, horizontal = Math.abs(pts[i].y - pts[i - 1].y) < 0.5;
      if (!vertical && !horizontal) { i++; continue; }
      let j = i;
      while (j + 1 <= an.tail && (vertical ? Math.abs(pts[j + 1].x - pts[i - 1].x) < 0.5 : Math.abs(pts[j + 1].y - pts[i - 1].y) < 0.5)) {j++;}
      const at = vertical ? pts[i - 1].x : pts[i - 1].y;
      const lo = Math.min(...pts.slice(i - 1, j + 1).map((p) => (vertical ? p.y : p.x))), hi = Math.max(...pts.slice(i - 1, j + 1).map((p) => (vertical ? p.y : p.x)));
      i = j + 1;
      if (hi - lo < BORDER.minRun) {continue;}
      const area = vertical ? { x: at - BORDER.band - 1, y: lo, w: 2 * BORDER.band + 2, h: hi - lo } : { x: lo, y: at - BORDER.band - 1, w: hi - lo, h: 2 * BORDER.band + 2 };
      for (const o of index.query(area)) {
        if (own(o) || o.kind === "row") {continue;}
        const b = o.box;
        const oLo = vertical ? b.y : b.x, oHi = vertical ? b.y + b.h : b.x + b.w;
        if (Math.min(hi, oHi) - Math.max(lo, oLo) < BORDER.minOverlap) {continue;}
        const e0 = vertical ? b.x : b.y, e1 = vertical ? b.x + b.w : b.y + b.h;
        const to = Math.abs(at - e0) <= BORDER.band ? e0 - ROUTE_CLEARANCE : Math.abs(at - e1) <= BORDER.band ? e1 + ROUTE_CLEARANCE : null;
        if (to === null) {continue;}
        const d = to - at;
        const moved = cmds.map((c) => { const p = c.p.slice(); for (let k = 0; k + 1 < p.length; k += 2) { const x = p[k], y = p[k + 1]; if (vertical ? Math.abs(x - at) < 0.75 && y >= lo - 13 && y <= hi + 13 : Math.abs(y - at) < 0.75 && x >= lo - 13 && x <= hi + 13) { if (vertical) {p[k] = x + d;} else {p[k + 1] = y + d;} } } return { c: c.c, p }; }) as Cmd[];
        const mp = flatten(moved, FLAT);
        const a2 = analyzeRoute({ ...e, cmds: moved }, index, mp);
        const cur = best ?? { cmds, pts, an };
        if (foreign(a2) < foreign(cur.an) && a2.hits.length <= cur.an.hits.length && a2.length <= an.length * 1.05) {best = { cmds: moved, pts: mp, an: a2 };}
      }
    }
    if (!best) {continue;}
    yield "border";
    const xa = { n: 0 }, xb = { n: 0 };
    yield* grid.crossedSteps(best.pts, e.id, xa);
    yield* grid.crossedSteps(pts, e.id, xb);
    const ok = xa.n <= xb.n;
    if (ok) { final.set(e.id, best.cmds); yield* grid.setSteps(e.id, best.pts); }
    outcomes.push({ id: e.id, applied: ok, reason: ok ? null : "more crossings" });
  }
}

