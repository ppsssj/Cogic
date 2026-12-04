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
/**
 * P18-F C3: the largest distance between the indexed strip and the true curve at rest (the exact tessellation's
 * flattening bound, edgeMeshes.ts sampleCurve: control points within 0.2 world units of the chord). Two measured
 * distances can each be off by it, so an ambiguity band on the true geometry needs 2 x this added in world units.
 */
export const STRIP_TOLERANCE_WORLD = 0.2;
const CELL = 128;

/** A polyline as a flat float array: x at `offset + i * stride`, y right after it. */
export type Polyline = { data: ArrayLike<number>; stride: number; offset?: number; count: number };
export type EdgeHit = { id: string; d: number };
export type EdgeQuery = { hits: EdgeHit[]; candidates: number; segments: number };

type Entry = { id: string; key: string; line: Polyline; cells: number[]; segs: number; x0: number; y0: number; x1: number; y1: number };

const cellKey = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);

export class EdgeHitIndex {
  private readonly edges = new Map<string, number>();
  /** entries by slot (a removed edge leaves a null slot, reused later) */
  private readonly entries: Array<Entry | null> = [];
  private readonly free: number[] = [];
  /** per cell: packed pairs [slot, segment index] in one flat number array (few allocations per build) */
  private readonly grid = new Map<number, number[]>();
  segmentCount = 0;

  get size() { return this.edges.size; }
  keyOf(id: string) { const k = this.edges.get(id); return k === undefined ? undefined : this.entries[k]?.key; }
  ids() { return this.edges.keys(); }

  /** Adds or replaces an edge's polyline. A same-key call is a no-op (the drawn geometry is unchanged). */
  set(id: string, key: string, line: Polyline): boolean {
    const oldSlot = this.edges.get(id);
    if (oldSlot !== undefined && this.entries[oldSlot]!.key === key) {return false;}
    if (oldSlot !== undefined) {this.delete(id);}
    const slot = this.free.length ? this.free.pop()! : this.entries.length;
    const e: Entry = { id, key, line, cells: [], segs: Math.max(0, line.count - 1), x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const { data, stride } = line, o = line.offset ?? 0;
    const push = (k: number, i: number) => {
      let list = this.grid.get(k);
      if (!list) { list = []; this.grid.set(k, list); e.cells.push(k); }
      else if (e.cells[e.cells.length - 1] !== k) {e.cells.push(k);} // may repeat a cell; deduplicated on delete
      list.push(slot, i);
    };
    for (let i = 0; i + 1 < line.count; i++) {
      const ax = data[o + i * stride], ay = data[o + i * stride + 1], bx = data[o + (i + 1) * stride], by = data[o + (i + 1) * stride + 1];
      const lx = ax < bx ? ax : bx, hx = ax < bx ? bx : ax, ly = ay < by ? ay : by, hy = ay < by ? by : ay;
      if (lx < e.x0) {e.x0 = lx;} if (ly < e.y0) {e.y0 = ly;} if (hx > e.x1) {e.x1 = hx;} if (hy > e.y1) {e.y1 = hy;}
      const cx0 = Math.floor(lx / CELL), cx1 = Math.floor(hx / CELL), cy0 = Math.floor(ly / CELL), cy1 = Math.floor(hy / CELL);
      for (let cx = cx0; cx <= cx1; cx++) {for (let cy = cy0; cy <= cy1; cy++) {push(cellKey(cx, cy), i);}}
    }
    if (line.count === 1) { // a single point (degenerate): still hittable
      const x = data[o], y = data[o + 1];
      e.x0 = e.x1 = x; e.y0 = e.y1 = y;
      push(cellKey(Math.floor(x / CELL), Math.floor(y / CELL)), -1);
    }
    this.segmentCount += e.segs;
    this.entries[slot] = e;
    this.edges.set(id, slot);
    return true;
  }

  delete(id: string): boolean {
    const slot = this.edges.get(id);
    if (slot === undefined) {return false;}
    const e = this.entries[slot]!;
    for (const k of new Set(e.cells)) {
      const list = this.grid.get(k);
      if (!list) {continue;}
      let w = 0;
      for (let r = 0; r < list.length; r += 2) { if (list[r] !== slot) { list[w++] = list[r]; list[w++] = list[r + 1]; } }
      if (w) {list.length = w;} else {this.grid.delete(k);}
    }
    this.segmentCount -= e.segs;
    this.entries[slot] = null;
    this.free.push(slot);
    this.edges.delete(id);
    return true;
  }

  clear() { this.edges.clear(); this.grid.clear(); this.entries.length = 0; this.free.length = 0; this.segmentCount = 0; }

  /**
   * Edges within `tol` (world units) of (x, y), nearest first, cut to the nearest plus every edge within `ambiguous`
   * (world units) of it. `accept` filters edges (e.g. hidden ones).
   */
  query(x: number, y: number, tol: number, ambiguous: number, accept?: (id: string) => boolean): EdgeQuery {
    const best = new Map<string, number>();
    let segments = 0;
    const checked = new Set<number>(), rejected = new Set<number>();
    for (let cx = Math.floor((x - tol) / CELL); cx <= Math.floor((x + tol) / CELL); cx++) {
      for (let cy = Math.floor((y - tol) / CELL); cy <= Math.floor((y + tol) / CELL); cy++) {
        const list = this.grid.get(cellKey(cx, cy));
        if (!list) {continue;}
        for (let r = 0; r < list.length; r += 2) {
          const slot = list[r];
          if (rejected.has(slot)) {continue;}
          const e = this.entries[slot]!;
          if (!checked.has(slot)) {
            checked.add(slot);
            if ((x < e.x0 - tol || x > e.x1 + tol || y < e.y0 - tol || y > e.y1 + tol) || (accept && !accept(e.id))) { rejected.add(slot); continue; }
          }
          segments++;
          const d = segmentDistance(e.line, list[r + 1], x, y);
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
