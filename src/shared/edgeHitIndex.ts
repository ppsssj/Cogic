/**
 * P18-E: hit testing of drawn edges (docs/p18/p18e/HIT-TESTING-DESIGN.md).
 *
 * The index holds, per edge, the polyline the renderer actually strokes (WebGL: the tessellated centreline of the
 * canonical or refined route, the same vertices the mesh is built from). Segments are bucketed in a uniform grid
 * (broad phase); a query looks only at the cells within the tolerance and measures the exact point-segment distance
 * (narrow phase). Edges are added, replaced and removed one by one, keyed by the route key, so a route swap, a
 * collapse / expand or a refined route only touches the edges whose geometry changed.
 *
 * Deterministic: hits are ordered by distance, then by edge id. Ambiguity is reported, never hidden: every edge within
 * `AMBIGUOUS_PX` (screen) of the nearest one is returned with it.
 */

export const EDGE_HIT_TOLERANCE_PX = 6;
export const AMBIGUOUS_PX = 1;
const CELL = 64;

/** A polyline as a flat float array: x at `offset + i * stride`, y right after it. */
export type Polyline = { data: ArrayLike<number>; stride: number; offset?: number; count: number };
export type EdgeHit = { id: string; d: number };
export type EdgeQuery = { hits: EdgeHit[]; candidates: number; segments: number };

type Entry = { id: string; key: string; line: Polyline; cells: number[]; segs: number; x0: number; y0: number; x1: number; y1: number };

const cellKey = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);

export class EdgeHitIndex {
  private readonly edges = new Map<string, Entry>();
  /** per cell: [entry, segment index] pairs */
  private readonly grid = new Map<number, Array<[Entry, number]>>();
  segmentCount = 0;

  get size() { return this.edges.size; }
  keyOf(id: string) { return this.edges.get(id)?.key; }
  ids() { return this.edges.keys(); }

  /** Adds or replaces an edge's polyline. A same-key call is a no-op (the drawn geometry is unchanged). */
  set(id: string, key: string, line: Polyline): boolean {
    const old = this.edges.get(id);
    if (old && old.key === key) {return false;}
    if (old) {this.delete(id);}
    const e: Entry = { id, key, line, cells: [], segs: Math.max(0, line.count - 1), x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const { data, stride } = line, o = line.offset ?? 0;
    const seen = new Set<number>();
    for (let i = 0; i + 1 < line.count; i++) {
      const ax = data[o + i * stride], ay = data[o + i * stride + 1], bx = data[o + (i + 1) * stride], by = data[o + (i + 1) * stride + 1];
      const lx = Math.min(ax, bx), hx = Math.max(ax, bx), ly = Math.min(ay, by), hy = Math.max(ay, by);
      e.x0 = Math.min(e.x0, lx); e.y0 = Math.min(e.y0, ly); e.x1 = Math.max(e.x1, hx); e.y1 = Math.max(e.y1, hy);
      for (let cx = Math.floor(lx / CELL); cx <= Math.floor(hx / CELL); cx++) {
        for (let cy = Math.floor(ly / CELL); cy <= Math.floor(hy / CELL); cy++) {
          const k = cellKey(cx, cy);
          let list = this.grid.get(k);
          if (!list) { list = []; this.grid.set(k, list); }
          list.push([e, i]);
          if (!seen.has(k)) { seen.add(k); e.cells.push(k); }
        }
      }
    }
    this.segmentCount += e.segs;
    if (line.count === 1) { // a single point (degenerate): still hittable
      const x = data[o], y = data[o + 1];
      e.x0 = e.x1 = x; e.y0 = e.y1 = y;
      const k = cellKey(Math.floor(x / CELL), Math.floor(y / CELL));
      (this.grid.get(k) ?? this.grid.set(k, []).get(k)!).push([e, -1]);
      e.cells.push(k);
    }
    this.edges.set(id, e);
    return true;
  }

  delete(id: string): boolean {
    const e = this.edges.get(id);
    if (!e) {return false;}
    for (const k of e.cells) {
      const list = this.grid.get(k);
      if (!list) {continue;}
      const kept = list.filter(([x]) => x !== e);
      if (kept.length) {this.grid.set(k, kept);} else {this.grid.delete(k);}
    }
    this.segmentCount -= e.segs;
    this.edges.delete(id);
    return true;
  }

  clear() { this.edges.clear(); this.grid.clear(); this.segmentCount = 0; }

  /**
   * Edges within `tol` (world units) of (x, y), nearest first, cut to the nearest plus every edge within `ambiguous`
   * (world units) of it. `accept` filters edges (e.g. hidden ones).
   */
  query(x: number, y: number, tol: number, ambiguous: number, accept?: (id: string) => boolean): EdgeQuery {
    const best = new Map<string, number>();
    let segments = 0;
    const checked = new Set<Entry>(), rejected = new Set<Entry>();
    for (let cx = Math.floor((x - tol) / CELL); cx <= Math.floor((x + tol) / CELL); cx++) {
      for (let cy = Math.floor((y - tol) / CELL); cy <= Math.floor((y + tol) / CELL); cy++) {
        const list = this.grid.get(cellKey(cx, cy));
        if (!list) {continue;}
        for (const [e, i] of list) {
          if (rejected.has(e)) {continue;}
          if (!checked.has(e)) {
            checked.add(e);
            if ((x < e.x0 - tol || x > e.x1 + tol || y < e.y0 - tol || y > e.y1 + tol) || (accept && !accept(e.id))) { rejected.add(e); continue; }
          }
          segments++;
          const d = segmentDistance(e.line, i, x, y);
          if (d <= tol) { const prev = best.get(e.id); if (prev === undefined || d < prev) {best.set(e.id, d);} }
        }
      }
    }
    const hits = [...best].map(([id, d]) => ({ id, d })).sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const cut = hits.length ? hits.filter((h) => h.d <= hits[0].d + ambiguous) : hits;
    return { hits: cut, candidates: checked.size - rejected.size, segments };
  }
}

/** Distance from (x, y) to segment i of a polyline (i = -1: the single point). */
export function segmentDistance(line: Polyline, i: number, x: number, y: number): number {
  const { data, stride } = line, o = line.offset ?? 0;
  if (i < 0) {return Math.hypot(data[o] - x, data[o + 1] - y);}
  const ax = data[o + i * stride], ay = data[o + i * stride + 1], bx = data[o + (i + 1) * stride], by = data[o + (i + 1) * stride + 1];
  const vx = bx - ax, vy = by - ay;
  const L = vx * vx + vy * vy;
  const t = L > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L)) : 0;
  return Math.hypot(ax + t * vx - x, ay + t * vy - y);
}

/** Screen tolerance for a stroke: at least EDGE_HIT_TOLERANCE_PX, or the half-width plus 3 px for wide strokes. */
export function edgeHitTolerancePx(strokeWidthPx: number): number {
  return Math.max(EDGE_HIT_TOLERANCE_PX, strokeWidthPx / 2 + 3);
}
