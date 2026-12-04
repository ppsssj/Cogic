/**
 * P18-C3A: the renderer-independent route refiner of one displayed layout state. Both renderers (WebGL scene and
 * React Flow edges; the SVG export snapshots React Flow) pass their canonical route of an edge and get the same refined
 * commands, so the drawn path stays canonical and shared.
 *
 * - Obstacles come from the state's layout boxes (cards, member rows, group headers, collapsed group bodies).
 * - Cache per edge: valid while the canonical route is the same AND the obstacle signature over the route's corridor
 *   is the same (P18-C1 CACHE-INVALIDATION-SPEC §3). A new state (`next`) keeps the entries whose corridor saw no
 *   obstacle change, so only affected routes are recomputed; a removed obstacle changes the signature too, so a
 *   shorter route can come back.
 * - Budget: refinement work per frame is capped (`frameBudgetMs`). An edge over the budget is drawn with its canonical
 *   route for now and refined later (`drain`, from an idle callback); `onProgress` asks the renderers to redraw.
 * - Non-geometric changes (colour, hover, selection, Edge Focus) never reach it: they do not change the canonical route
 *   or the boxes.
 */
import type { LayoutBox } from "./layoutTransition";
import type { Cmd } from "./pathGeometry";
import { CLASS_ROWS } from "./graphSizeSpec";
import { HYBRID, ObstacleIndex, refineRoute, type RefinedRoute, type RouteMethod, type RouteObstacle, type RoutePolicy } from "./obstacleRoute";

export type EdgeRoutingMode = "canonical" | "hybrid";
export const EDGE_ROUTING_SETTING = "experimental.edgeRouting";
export function parseEdgeRoutingMode(v: unknown): EdgeRoutingMode { return v === "hybrid" ? "hybrid" : "canonical"; }

const ROW_LEFT = 42, ROW_RIGHT = 13, HEADER_W = 220, HEADER_H = 46;

/** Routing obstacles of a box set (OBSTACLE-MODEL.md). `rowsOf`: member-row count per class card. */
export function routeObstaclesOf(boxes: ReadonlyMap<string, LayoutBox>, rowsOf: ReadonlyMap<string, number>): RouteObstacle[] {
  const hasChild = new Set<string>();
  for (const b of boxes.values()) {if (b.parent) {hasChild.add(b.parent);}}
  const out: RouteObstacle[] = [];
  for (const [id, b] of boxes) {
    if (b.kind === "code") {
      out.push({ id, owner: id, kind: "card", box: { x: b.x, y: b.y, w: b.w, h: b.h } });
      for (let i = 0; i < (rowsOf.get(id) ?? 0); i++) {
        out.push({ id: `row:${id}:${i}`, owner: id, kind: "row", box: { x: b.x + ROW_LEFT, y: b.y + CLASS_ROWS.firstTop + i * CLASS_ROWS.pitch, w: b.w - ROW_LEFT - ROW_RIGHT, h: CLASS_ROWS.rowHeight } });
      }
    } else {
      out.push({ id: `header:${id}`, owner: id, kind: "header", box: { x: b.x + b.w / 2 - HEADER_W / 2, y: b.y - HEADER_H * 0.46, w: HEADER_W, h: HEADER_H } });
      if (!hasChild.has(id)) {out.push({ id, owner: id, kind: "group", box: { x: b.x, y: b.y + HEADER_H * 0.54, w: b.w, h: Math.max(0, b.h - HEADER_H * 0.54) } });}
    }
  }
  return out;
}

type Entry = { key: string; result: RefinedRoute; serial: number };
export type RefinerStats = Record<RouteMethod, number> & { cacheHits: number; kept: number; deferred: number; refineMs: number; maxEdgeMs: number; obstacles: number; entries: number };

const cmdKey = (cmds: readonly Cmd[]) => { let s = ""; for (const c of cmds) {s += c.c + c.p.map((v) => Math.round(v * 100) / 100).join(",");} return s; };

export class RouteRefiner {
  readonly index: ObstacleIndex;
  private readonly cache: Map<string, Entry>;
  private serials = 0;
  private spent = 0;
  private readonly queue = new Map<string, { cmds: readonly Cmd[]; source: string; target: string; sameCard: boolean; key: string }>();
  readonly stats: RefinerStats;
  onProgress: (() => void) | null = null;

  readonly opts: { frameBudgetMs: number; policy: RoutePolicy; now: () => number };
  constructor(boxes: ReadonlyMap<string, LayoutBox>, rowsOf: ReadonlyMap<string, number>, opts: { frameBudgetMs: number; policy: RoutePolicy; now: () => number } = { frameBudgetMs: 6, policy: HYBRID, now: () => 0 }, carried?: Map<string, Entry>, kept = 0) {
    this.opts = opts;
    this.index = new ObstacleIndex(routeObstaclesOf(boxes, rowsOf));
    this.cache = carried ?? new Map();
    this.stats = { reuse: 0, samecard: 0, detour: 0, search: 0, fallback: 0, cacheHits: 0, kept, deferred: 0, refineMs: 0, maxEdgeMs: 0, obstacles: this.index.obstacles.length, entries: this.cache.size };
  }

  /** The refiner of the next displayed state: entries whose corridor saw no obstacle change are kept. */
  next(boxes: ReadonlyMap<string, LayoutBox>, rowsOf: ReadonlyMap<string, number>): RouteRefiner {
    const probe = new ObstacleIndex(routeObstaclesOf(boxes, rowsOf));
    const carried = new Map<string, Entry>();
    for (const [id, e] of this.cache) {if (probe.signature(e.result.corridor) === e.result.signature) {carried.set(id, e);}}
    const r = new RouteRefiner(boxes, rowsOf, this.opts, carried, carried.size);
    r.onProgress = this.onProgress;
    return r;
  }

  /** Start of a renderer frame: the refinement budget is per frame. */
  beginFrame() { this.spent = 0; }

  /**
   * The drawn commands of an edge: the cached refined route, a fresh one within the frame budget, or the canonical
   * route (queued for later) when the budget is spent. `serial` changes whenever the drawn commands change.
   */
  route(id: string, canonicalKey: string | null, canonical: () => readonly Cmd[], source: string, target: string, sameCard = false): { cmds: readonly Cmd[]; serial: number; method: RouteMethod | "pending" } {
    const hit0 = this.cache.get(id);
    const quickKey = canonicalKey !== null ? `${source}|${target}|${sameCard ? 1 : 0}|k:${canonicalKey}` : null;
    if (hit0 && quickKey && hit0.key === quickKey) { this.stats.cacheHits++; return { cmds: hit0.result.cmds, serial: hit0.serial, method: hit0.result.method }; }
    const cmds = canonical();
    const key = quickKey ?? `${source}|${target}|${sameCard ? 1 : 0}|${cmdKey(cmds)}`;
    const hit = hit0;
    if (hit && hit.key === key) { this.stats.cacheHits++; return { cmds: hit.result.cmds, serial: hit.serial, method: hit.result.method }; }
    if (this.spent >= this.opts.frameBudgetMs) {
      this.queue.set(id, { cmds, source, target, sameCard, key });
      this.stats.deferred++;
      return { cmds, serial: -1, method: "pending" };
    }
    const e = this.compute(id, key, cmds, source, target, sameCard);
    return { cmds: e.result.cmds, serial: e.serial, method: e.result.method };
  }

  private compute(id: string, key: string, cmds: readonly Cmd[], source: string, target: string, sameCard: boolean): Entry {
    const t0 = this.opts.now();
    const result = refineRoute({ id, cmds, source, target, sameCard }, this.index, this.opts.policy);
    const ms = this.opts.now() - t0;
    this.spent += ms;
    this.stats.refineMs += ms;
    this.stats.maxEdgeMs = Math.max(this.stats.maxEdgeMs, ms);
    this.stats[result.method]++;
    const entry = { key, result, serial: ++this.serials };
    this.cache.set(id, entry);
    this.stats.entries = this.cache.size;
    this.queue.delete(id);
    return entry;
  }

  get pending() { return this.queue.size; }

  /** Refine queued edges for up to `budgetMs` (an idle slice); true when something changed (redraw). */
  drain(budgetMs: number): boolean {
    const end = this.opts.now() + budgetMs;
    let changed = false;
    for (const [id, q] of [...this.queue]) {
      if (this.opts.now() >= end) {break;}
      this.compute(id, q.key, q.cmds, q.source, q.target, q.sameCard);
      changed = true;
    }
    return changed;
  }

  /** Entries no longer drawn are dropped (the cache is exactly the drawn set, as the P18-C1 route cache). */
  retain(ids: ReadonlySet<string>) { for (const id of [...this.cache.keys()]) {if (!ids.has(id)) {this.cache.delete(id);}} this.stats.entries = this.cache.size; }

  /** Refined result of an edge (hits before / after, blockers, corridor) for diagnostics and later layout work. */
  result(id: string): RefinedRoute | null { return this.cache.get(id)?.result ?? null; }
}
