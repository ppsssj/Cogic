/**
 * P18-C3A / C3A2: the renderer-independent route refiner of one displayed layout state. Both renderers (WebGL scene and
 * React Flow edges; the SVG export snapshots React Flow) pass their canonical route of an edge and get the same final
 * commands, so the drawn path stays canonical and shared.
 *
 * Work order (C3A2): a state is first drawn with its canonical routes (first usable view at once). In idle slices the
 * refiner (A) refines every known edge's candidate (cached per edge, carried to the next state while its corridor saw
 * no obstacle change), then (B) selects among candidates with the crossing guard and (C) nudges shared channels, both
 * over every edge known in the state — never over a drawn subset, so Edge Focus / Multi-Focus cannot change lanes or
 * choices. The final routes replace the canonical ones in ONE swap (no route changes in between). An edge first seen
 * after the swap (a newly shown relation) is drawn canonical and triggers one new batch.
 * Non-geometric changes (colour, hover, selection, focus) never reach it. It never runs during a transition (WebGL).
 */
import type { LayoutBox } from "./layoutTransition";
import type { Cmd } from "./pathGeometry";
import { CLASS_ROWS } from "./graphSizeSpec";
import { HYBRID, ObstacleIndex, refineRoute, selectAndNudgeSteps, type BatchOutput, type GuardPolicy, type StepLabel, type NudgeOutcome, type RefinedRoute, type RouteEnds, type RouteMethod, type RouteObstacle, type RoutePolicy, type Selection } from "./obstacleRoute";

export type EdgeRoutingMode = "canonical" | "hybrid" | "refined";
export const EDGE_ROUTING_SETTING = "experimental.edgeRouting";
export function parseEdgeRoutingMode(v: unknown): EdgeRoutingMode { return v === "hybrid" || v === "refined" ? v : "canonical"; }

export type RefinerConfig = {
  policy: RoutePolicy; guard: GuardPolicy; nudge: boolean;
  /** "labels": the only obstacles are the protected regions of D2's centred group labels (a canonical route changes only where it crosses one). Default "all". */
  obstacles?: "all" | "labels";
};
/** The routing modes a refiner can run: the host's setting values and "labels" (D2: keep clear of the centred group labels, nothing else). */
export type RefinerMode = Exclude<EdgeRoutingMode, "canonical"> | "labels";
/** hybrid = P18-C3A (no guard, no nudging); refined = P18-C3A2 (simplification + G2 crossing guard + validated nudging) + P18-C3C R4-A */
export const ROUTING_CONFIG: Record<RefinerMode, RefinerConfig> = {
  labels: { policy: { detour: true, search: false, simplify: true, extraBends: 16, chainDetour: true }, guard: "G0", nudge: false, obstacles: "labels" },
  hybrid: { policy: HYBRID, guard: "G0", nudge: false },
  // P18-C3C: + R4-A detour ring spread (pre-registered selection, holdout datefns-format passed; docs/p18/p18c3c)
  refined: { policy: { ...HYBRID, simplify: true, spread: 4 }, guard: "G2", nudge: true },
};

const ROW_LEFT = 42, ROW_RIGHT = 13;
/**
 * P18-C3B §13: group headers as BOTH renderers draw them (.cgDesign: left 12 px, top 10 px inside the group, max-content
 * up to min(90 %, 520 px), ~47 px high, measured live at x + 15, y + 13). The C1 model (a 220 × 46 pill centred on the
 * top edge) is the old compatibility style; it left the drawn header 93 % uncovered on expanded groups. The text width
 * is not known here, so the header obstacle takes its upper bound (never smaller than the drawn header).
 */
const HEADER_LEFT = 12, HEADER_TOP = 10, HEADER_H = 52, HEADER_MAX_PX = 520, HEADER_MAX_FRAC = 0.9, HEADER_SLACK = 6;
/** where a header obstacle starts (from the group's left edge); renderers report a header's right edge minus this */
export const ROUTE_HEADER_LEFT = HEADER_LEFT;

/** Routing obstacles of a box set (OBSTACLE-MODEL.md). `rowsOf`: member-row count per class card. */
export function routeObstaclesOf(
  boxes: ReadonlyMap<string, LayoutBox>,
  rowsOf: ReadonlyMap<string, number>,
  headerWidth?: (id: string) => number | undefined,
  /** D2: the protected region of each group's centred label (relative to the group). Such a group has no top-left header and its whole box is no obstacle: only the label is. */
  labels?: ReadonlyMap<string, { x: number; y: number; w: number; h: number }>,
  /** Only the label regions (the "labels" mode). */
  onlyLabels = false,
): RouteObstacle[] {
  const hasChild = new Set<string>();
  for (const b of boxes.values()) {if (b.parent) {hasChild.add(b.parent);}}
  const out: RouteObstacle[] = [];
  for (const [id, b] of boxes) {
    const lab = b.kind !== "code" ? labels?.get(id) : undefined;
    if (lab) {
      out.push({ id: `label:${id}`, owner: id, kind: "label", box: { x: b.x + lab.x, y: b.y + lab.y, w: lab.w, h: lab.h } });
      continue;
    }
    if (onlyLabels) {continue;}
    if (b.kind === "code") {
      out.push({ id, owner: id, kind: "card", box: { x: b.x, y: b.y, w: b.w, h: b.h } });
      for (let i = 0; i < (rowsOf.get(id) ?? 0); i++) {
        out.push({ id: `row:${id}:${i}`, owner: id, kind: "row", box: { x: b.x + ROW_LEFT, y: b.y + CLASS_ROWS.firstTop + i * CLASS_ROWS.pitch, w: b.w - ROW_LEFT - ROW_RIGHT, h: CLASS_ROWS.rowHeight } });
      }
    } else {
      out.push({ id: `header:${id}`, owner: id, kind: "header", box: { x: b.x + HEADER_LEFT, y: b.y + HEADER_TOP, w: Math.min(b.w - HEADER_LEFT, Math.min(HEADER_MAX_FRAC * b.w, HEADER_MAX_PX, headerWidth?.(id) ?? Infinity) + HEADER_SLACK), h: HEADER_H } });
      // a collapsed group is one drawn box (its header inside it): the whole box is the obstacle, no seam
      if (!hasChild.has(id)) {out.push({ id, owner: id, kind: "group", box: { x: b.x, y: b.y, w: b.w, h: b.h } });}
    }
  }
  return out;
}

type Candidate = { key: string; e: RouteEnds; r: RefinedRoute };
export type RefinerStats = Record<RouteMethod, number> & {
  kept: number; known: number; queued: number; batches: number; guardRejected: number; lostHitReduction: number;
  nudgeApplied: number; nudgeFailed: Record<string, number>; refineMs: number; maxEdgeMs: number; maxSliceMs: number; batchMs: number;
  createdAt: number; settledAt: number | null; obstacles: number;
  /** P18-C3B: the select + nudge batch runs in resumable steps across idle slices */
  batchSlices: number; batchWorkMs: number; maxStepMs: number; restarts: number; slicesOver8: number; slicesOver50: number;
};

const cmdKey = (cmds: readonly Cmd[]) => { let s = ""; for (const c of cmds) {s += c.c + c.p.map((v) => Math.round(v * 100) / 100).join(",");} return s; };

export class RouteRefiner {
  readonly index: ObstacleIndex;
  readonly config: RefinerConfig;
  readonly now: () => number;
  /** P18-C3C: drawn header widths per group (else the width's upper bound) */
  readonly headerWidths: ReadonlyMap<string, number> | undefined;
  /** D2: protected regions of the centred group labels (relative to their group) */
  readonly labels: ReadonlyMap<string, { x: number; y: number; w: number; h: number }> | undefined;
  private readonly candidates: Map<string, Candidate>;
  private readonly known = new Map<string, { key: string; e: RouteEnds }>();
  private readonly queue = new Set<string>();
  private final: Map<string, { cmds: Cmd[]; key: string }> | null = null;
  private dirty = false;
  private version = 0;
  private job: { gen: Generator<StepLabel | undefined, void, unknown>; out: BatchOutput; version: number; start: number } | null = null;
  private serial = 0;
  decisions: Selection[] = [];
  outcomes: NudgeOutcome[] = [];
  readonly stats: RefinerStats;
  onProgress: (() => void) | null = null;

  constructor(boxes: ReadonlyMap<string, LayoutBox>, rowsOf: ReadonlyMap<string, number>, config: RefinerConfig = ROUTING_CONFIG.hybrid, now: () => number = () => 0, carried?: Map<string, Candidate>, headerWidths?: ReadonlyMap<string, number>, labels?: ReadonlyMap<string, { x: number; y: number; w: number; h: number }>) {
    this.labels = labels;
    this.headerWidths = headerWidths;
    this.index = new ObstacleIndex(routeObstaclesOf(boxes, rowsOf, headerWidths ? (id) => headerWidths.get(id) : undefined, labels, config.obstacles === "labels"));
    this.config = config;
    this.now = now;
    this.candidates = carried ?? new Map();
    this.stats = { reuse: 0, samecard: 0, detour: 0, search: 0, fallback: 0, kept: this.candidates.size, known: 0, queued: 0, batches: 0, guardRejected: 0, lostHitReduction: 0, nudgeApplied: 0, nudgeFailed: {}, refineMs: 0, maxEdgeMs: 0, maxSliceMs: 0, batchMs: 0, createdAt: now(), settledAt: null, obstacles: this.index.obstacles.length, batchSlices: 0, batchWorkMs: 0, maxStepMs: 0, restarts: 0, slicesOver8: 0, slicesOver50: 0 };
  }

  /** The refiner of the next displayed state: candidates whose corridor saw no obstacle change are kept. */
  next(boxes: ReadonlyMap<string, LayoutBox>, rowsOf: ReadonlyMap<string, number>, config: RefinerConfig = this.config, headerWidths: ReadonlyMap<string, number> | undefined = this.headerWidths, labels: ReadonlyMap<string, { x: number; y: number; w: number; h: number }> | undefined = this.labels): RouteRefiner {
    const probe = new ObstacleIndex(routeObstaclesOf(boxes, rowsOf, headerWidths ? (id) => headerWidths.get(id) : undefined, labels, config.obstacles === "labels"));
    const carried = new Map<string, Candidate>();
    if (config === this.config) {for (const [id, c] of this.candidates) {if (probe.signature(c.r.corridor) === c.r.signature) {carried.set(id, c);}}}
    const r = new RouteRefiner(boxes, rowsOf, config, this.now, carried, headerWidths, labels);
    r.onProgress = this.onProgress;
    return r;
  }

  /** Kept for renderer compatibility: no per-frame work any more (all refinement runs in idle slices). */
  beginFrame() {}

  /** The drawn commands: the final route once the state is settled, else the canonical route (queued for refinement). */
  route(id: string, canonicalKey: string | null, canonical: () => readonly Cmd[], source: string, target: string, sameCard = false): { cmds: readonly Cmd[]; serial: number; method: RouteMethod | "pending" } {
    const k0 = this.known.get(id);
    const quick = canonicalKey !== null ? `${source}|${target}|${sameCard ? 1 : 0}|k:${canonicalKey}` : null;
    let key = k0 && quick && k0.key === quick ? quick : null;
    let cmds: readonly Cmd[] | null = null;
    if (!key) {
      cmds = canonical();
      key = quick ?? `${source}|${target}|${sameCard ? 1 : 0}|${cmdKey(cmds)}`;
      if (!k0 || k0.key !== key) {
        this.known.set(id, { key, e: { id, cmds, source, target, sameCard } });
        this.stats.known = this.known.size;
        const c = this.candidates.get(id);
        if (!c || c.key !== key) {this.queue.add(id);}
        this.dirty = true;
        this.version++;
      }
    }
    const f = this.final?.get(id);
    if (f && f.key === key) {return { cmds: f.cmds, serial: this.serial, method: this.candidates.get(id)?.r.method ?? "reuse" };}
    return { cmds: cmds ?? this.known.get(id)!.e.cmds, serial: -1, method: "pending" };
  }

  get pending() { return this.queue.size + (this.dirty ? 1 : 0); }

  /** One idle slice: refine queued candidates for up to `budgetMs`; once all are refined, one select + nudge batch. True when the drawn routes changed. */
  drain(budgetMs: number): boolean {
    const t0 = this.now();
    const end = t0 + budgetMs;
    for (const id of [...this.queue]) {
      if (this.now() >= end) {break;}
      const k = this.known.get(id)!;
      const t = this.now();
      const r = refineRoute(k.e, this.index, this.config.policy);
      const ms = this.now() - t;
      this.stats.refineMs += ms;
      this.stats.maxEdgeMs = Math.max(this.stats.maxEdgeMs, ms);
      this.stats[r.method]++;
      this.candidates.set(id, { key: k.key, e: k.e, r });
      this.queue.delete(id);
    }
    this.stats.queued = this.queue.size;
    let changed = false;
    if (!this.queue.size && this.dirty) {
      // P18-C3B: selection + nudging as resumable steps within the slice budget; one swap when the job completes.
      if (!this.job) {
        const items = [...this.known.keys()].map((id) => this.candidates.get(id)).filter((c): c is Candidate => Boolean(c)).map(({ e, r }) => ({ e, r }));
        const out: BatchOutput = { decisions: [], outcomes: [], final: new Map() };
        this.job = { gen: selectAndNudgeSteps(items, this.index, this.config, out), out, version: this.version, start: this.now() };
      }
      const job = this.job;
      let done = false;
      while (!done && this.now() < end) {
        const ts = this.now();
        done = Boolean(job.gen.next().done);
        const ms = this.now() - ts;
        this.stats.batchWorkMs += ms;
        this.stats.maxStepMs = Math.max(this.stats.maxStepMs, ms);
      }
      this.stats.batchSlices++;
      if (done) {
        this.job = null;
        if (job.version !== this.version) {
          // an edge became known while the job ran: its result is stale; start again (canonical stays drawn)
          this.stats.restarts++;
        } else {
          const n = job.out;
          this.decisions = n.decisions;
          this.outcomes = n.outcomes;
          this.final = new Map([...n.final].map(([id, cmds]) => [id, { cmds, key: this.known.get(id)!.key }]));
          this.serial++;
          this.dirty = false;
          this.stats.batches++;
          this.stats.batchMs = this.now() - job.start;
          const rej = n.decisions.filter((d) => !d.accepted);
          this.stats.guardRejected = rej.length;
          this.stats.lostHitReduction = rej.reduce((s, d) => s + d.deltaHits, 0);
          this.stats.nudgeApplied = n.outcomes.filter((o) => o.applied).length;
          this.stats.nudgeFailed = {};
          for (const o of n.outcomes) {if (!o.applied && o.reason) {this.stats.nudgeFailed[o.reason] = (this.stats.nudgeFailed[o.reason] ?? 0) + 1;}}
          this.stats.settledAt = this.now();
          changed = true;
        }
      }
    }
    const slice = this.now() - t0;
    this.stats.maxSliceMs = Math.max(this.stats.maxSliceMs, slice);
    if (slice > 8) {this.stats.slicesOver8++;}
    if (slice > 50) {this.stats.slicesOver50++;}
    return changed;
  }

  /** Refined candidate of an edge (hits before / after, blockers, corridor) for diagnostics and later layout work. */
  result(id: string): RefinedRoute | null { return this.candidates.get(id)?.r ?? null; }
}
