/**
 * P18-C2B: guarded relationship-aware container orders (P18-C2A2 Option A, "guarded C5-lite").
 *
 * Pure and deterministic (no randomness, no clock in the result): the same graph, root, profile and policy always give
 * the same orders and the same decision. It never places anything itself: it returns ORDERS (ids and paths) that
 * computeCanvasLayout packs with the product's own sizes, gaps, column rules, member order and hierarchy.
 *
 *   1. relations → weighted unit pairs (uniform kind weights, log multiplicity), at card, folder-item and top level;
 *   2. member-aware card order per file: layered order over all relations of the file's cards (member rows included),
 *      split into the product's own number of columns;
 *   3. folder items and top-level folders: weighted barycenter of the related items (inside and outside the folder),
 *      bounded greedy adjacent swap (≤ 40 items), 4 passes with positional feedback;
 *   4. LOCAL guard: per file and per folder, keep the new order only if the weighted distance of the relations that
 *      touch that container does not grow (else the path order for that container);
 *   5. GLOBAL guard on every checked level (Symbol, File, Folder) with the P18-C1 measure (layoutQuality.ts):
 *      full orders → else card orders only (B) → else the original layout (C0).
 *
 * The algorithm is the one measured in docs/p18/layout-lab (lab.ts candidateOrders "hybrid" + lab2.ts c5lite), moved
 * here; the lab checks that both give the same boxes.
 */
import type { GraphEdge, GraphNode, GraphPayload } from "./protocol";
import {
  CANVAS_LAYOUT, PLAIN_CARD_HEIGHT, canvasLayoutBoxes, chooseRowWidth, computeCanvasLayoutWith, fileTargetAspect, folderTargetAspect, layoutChildrenAdaptive, layoutHooksFor,
  type LayoutHooks, type LayoutOrders, type LayoutProfile,
} from "./canvasLayout";
import { CODE_CARD, classCardHeight } from "./graphSizeSpec";
import { folderKeyForFile, getFolderPathChain, levelGroupState, normalizePath } from "./semanticProjection";
import type { LayoutBox } from "./layoutTransition";
import { measureLayoutQuality, type LayoutQuality } from "./layoutQuality";

export type { LayoutOrders } from "./canvasLayout";

/** What the user compares (hidden setting cogic.experimental.layoutOrder): the product layout is "original". */
export type LayoutOrderMode = "original" | "cards" | "guarded";
export const LAYOUT_ORDER_SETTING = "experimental.layoutOrder";
export function parseLayoutOrderMode(value: unknown): LayoutOrderMode {
  return value === "cards" || value === "guarded" ? value : "original";
}

/**
 * Guard policies, fixed before the P18-C2B holdout measurement.
 *   G0 — the P18-C2A2 guard: hard constraints, relation set, crossings ≤ C0, edges through unrelated boxes ≤ C0.
 *   G1 — G0 and bends ≤ 1.25 × C0 + 10 and bounding-box area ≤ 1.15 × C0.
 */
export type GuardPolicy = "G0" | "G1";
export type OrderDecision = "c5lite" | "cards" | "original";
export type GuardLevel = "symbol" | "file" | "folder";
export const GUARD_LEVELS: readonly GuardLevel[] = ["symbol", "file", "folder"];

/**
 * Computation budget, checked BEFORE any ordering work (P18-C2B): the global guard measures every checked level
 * two or three times, and its cost grows with drawn relations × canvas size. Above the budget the result is the
 * original layout at once (decision "original", reason "budget"), never seconds of work that end in C0.
 */
export const ORDER_BUDGET = { maxRelations: 1200, maxCards: 900 } as const;

export type GateFailure = { level: GuardLevel; candidate: "c5lite" | "cards"; gate: "relations" | "crossings" | "through" | "bends" | "area"; value: number; limit: number };

export type RelationOrderResult = {
  mode: LayoutOrderMode;
  policy: GuardPolicy;
  decision: OrderDecision;
  /** the orders to pack with (null: the original layout) */
  orders: LayoutOrders | null;
  /** full C5-lite and card-only orders after the local guard (for comparison tools) */
  candidates: { c5lite: LayoutOrders; cards: LayoutOrders } | null;
  reason: "accepted" | "fallback" | "no-change" | "budget" | "mode-original" | "no-profile";
  /** candidates that place every box exactly where the original layout does (skipped by the guard) */
  unchanged?: Array<"c5lite" | "cards">;
  failures: GateFailure[];
  rejectedContainers: number;
  quality: Partial<Record<GuardLevel, { c0: LayoutQuality; c5lite?: LayoutQuality; cards?: LayoutQuality }>>;
  /** ms per stage (for the performance report; not part of the decision) */
  timings: Record<string, number>;
  size: { relations: number; cards: number };
};

type Kind = GraphEdge["kind"];
type Pt = { x: number; y: number };
type Centers = Map<string, Pt>;
const UNIFORM: Record<Kind, number> = { calls: 1, constructs: 1, dataflow: 1, updates: 1, references: 1 };
const ROOT = "__root";

// ---------------------------------------------------------------------------------------------------------------
// relation units
// ---------------------------------------------------------------------------------------------------------------

type Ctx = {
  graph: GraphPayload;
  byId: Map<string, GraphNode>;
  fileOf: (id: string) => string | null;
  folderChain: (file: string) => string[];
  pairs: Array<{ a: string; b: string; kind: Kind }>;
};

function makeCtx(graph: GraphPayload, root: string | null | undefined): Ctx {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const cardOf = (id: string) => {
    let n = byId.get(id);
    for (let g = 0; n?.parentId && byId.has(n.parentId) && g < 8; g++) {n = byId.get(n.parentId);}
    return n && n.kind !== "file" ? n.id : null;
  };
  const fileOf = (id: string) => byId.get(id)?.file ?? null;
  const chainCache = new Map<string, string[]>();
  const folderChain = (file: string) => {
    const f = folderKeyForFile(normalizePath(file));
    let c = chainCache.get(f);
    if (!c) { c = getFolderPathChain(f, root); chainCache.set(f, c); }
    return c;
  };
  const pairs: Ctx["pairs"] = [];
  for (const e of graph.edges) {
    const a = cardOf(e.source) ?? (byId.get(e.source)?.kind === "file" ? e.source : null);
    const b = cardOf(e.target) ?? (byId.get(e.target)?.kind === "file" ? e.target : null);
    if (a && b && a !== b) {pairs.push({ a, b, kind: e.kind });}
  }
  return { graph, byId, fileOf, folderChain, pairs };
}

/** Undirected pair weights (log multiplicity of uniform kind weights) and directed sums, at some unit level. */
function unitWeights(ctx: Ctx, unit: (node: string) => string | null) {
  const raw = new Map<string, number>();
  const dir = new Map<string, number>();
  for (const p of ctx.pairs) {
    const ua = unit(p.a), ub = unit(p.b);
    if (!ua || !ub || ua === ub) {continue;}
    const k = ua < ub ? `${ua}|${ub}` : `${ub}|${ua}`;
    raw.set(k, (raw.get(k) ?? 0) + UNIFORM[p.kind]);
    dir.set(`${ua}>${ub}`, (dir.get(`${ua}>${ub}`) ?? 0) + UNIFORM[p.kind]);
  }
  const und = new Map<string, number>();
  for (const [k, v] of raw) {if (v > 0) {und.set(k, Math.log1p(v));}}
  return { und, dir };
}

// ---------------------------------------------------------------------------------------------------------------
// card order (member-aware layered order, the product's column count)
// ---------------------------------------------------------------------------------------------------------------

/** Layered order of units (cycle breaking, longest-path layers, 4 barycenter sweeps); deterministic. */
function layeredOrder(units: string[], und: Map<string, number>, dir: Map<string, number>, tie: (u: string) => number): string[] {
  const out = new Map(units.map((u) => [u, new Set<string>()]));
  for (const [k, v] of dir) {
    if (v <= 0) {continue;}
    const [a, b] = k.split(">");
    if (!out.has(a) || !out.has(b) || a === b) {continue;}
    const back = dir.get(`${b}>${a}`) ?? 0;
    if (v > back || (v === back && a < b)) {out.get(a)!.add(b);}
  }
  const state = new Map<string, number>();
  const dfs = (u: string) => {
    state.set(u, 1);
    for (const v of [...out.get(u)!]) {
      const s = state.get(v) ?? 0;
      if (s === 1) {out.get(u)!.delete(v);} else if (s === 0) {dfs(v);}
    }
    state.set(u, 2);
  };
  for (const u of [...units].sort((a, b) => tie(a) - tie(b))) {if (!state.get(u)) {dfs(u);}}
  const layer = new Map<string, number>();
  const visit = (u: string): number => {
    const k = layer.get(u);
    if (k !== undefined) {return k;}
    let m = 0;
    for (const [p, s] of out) {if (s.has(u)) {m = Math.max(m, visit(p) + 1);}}
    layer.set(u, m);
    return m;
  };
  for (const u of units) {visit(u);}
  const layers: string[][] = [];
  for (const u of [...units].sort((a, b) => tie(a) - tie(b))) {(layers[layer.get(u)!] ??= []).push(u);}
  const pos = new Map<string, number>();
  const reindex = () => layers.forEach((l) => l?.forEach((u, i) => pos.set(u, i)));
  reindex();
  const nbCache = new Map(units.map((u) => [u, [...und].filter(([k]) => k.startsWith(`${u}|`) || k.endsWith(`|${u}`)).map(([k, w]) => ({ v: k.startsWith(`${u}|`) ? k.slice(u.length + 1) : k.slice(0, -(u.length + 1)), w }))]));
  for (let sweep = 0; sweep < 4; sweep++) {
    for (const l of layers) {
      if (!l || l.length < 2) {continue;}
      const key = new Map(l.map((u) => {
        const ns = nbCache.get(u)!.filter((n) => pos.has(n.v) && layer.get(n.v) !== layer.get(u));
        const sw = ns.reduce((s, n) => s + n.w, 0);
        return [u, sw ? ns.reduce((s, n) => s + pos.get(n.v)! * n.w, 0) / sw : pos.get(u)!];
      }));
      l.sort((a, b) => key.get(a)! - key.get(b)! || tie(a) - tie(b));
      reindex();
    }
  }
  return layers.filter(Boolean).flat();
}

function layersOf(order: string[], dir: Map<string, number>, ids: Set<string>) {
  const layer = new Map<string, number>();
  const pos = new Map(order.map((u, i) => [u, i]));
  for (const u of order) {
    let m = 0;
    for (const [k] of dir) {
      const [a, b] = k.split(">");
      if (b === u && ids.has(a) && pos.get(a)! < pos.get(u)! && layer.has(a)) {m = Math.max(m, layer.get(a)! + 1);}
    }
    layer.set(u, m);
  }
  return layer;
}

/** Layers merged or split, in layer order, into the product's column count. */
function splitColumns(ids: string[], layerOf: Map<string, number>, cap: number): string[][] {
  const layers: string[][] = [];
  for (const id of ids) {(layers[layerOf.get(id) ?? 0] ??= []).push(id);}
  const dense = layers.filter(Boolean);
  if (dense.length === cap) {return dense;}
  const flat = dense.flat();
  const per = Math.max(1, Math.ceil(flat.length / Math.max(cap, 1)));
  const cols: string[][] = [];
  for (let i = 0; i < flat.length; i += per) {cols.push(flat.slice(i, i + per));}
  return cols;
}

// ---------------------------------------------------------------------------------------------------------------
// the C5-lite search (orders only; packing is computeCanvasLayout's)
// ---------------------------------------------------------------------------------------------------------------

function bary(partners: Array<Pt & { w: number }>, own: Pt, rowPitch: number) {
  let sw = 0, sx = 0, sy = 0;
  for (const p of partners) { sw += p.w; sx += p.x * p.w; sy += p.y * p.w; }
  const c = sw > 0 ? { x: sx / sw, y: sy / sw } : own;
  return Math.round(c.y / rowPitch) * 1e7 + c.x;
}

type Item = { kind: "file" | "folder"; key: string; width: number; height: number };

function greedySwap(order: string[], items: Item[], und: Map<string, number>, profile: LayoutProfile) {
  const L = CANVAS_LAYOUT;
  const byKey = new Map(items.map((i) => [`${i.kind}:${i.key}`, i]));
  const pack = (ord: string[]) => {
    const its = ord.map((k) => byKey.get(k)!);
    const rowWidth = chooseRowWidth(its, L.local.gapX, L.local.gapY, folderTargetAspect(profile));
    const P = new Map<string, Pt>();
    let cx = 0, cy = 0, rowH = 0;
    for (const it of its) {
      if (cx > 0 && cx + it.width > rowWidth) { cx = 0; cy += rowH + L.local.gapY; rowH = 0; }
      P.set(`${it.kind}:${it.key}`, { x: cx + it.width / 2, y: cy + it.height / 2 });
      cx += it.width + L.local.gapX;
      rowH = Math.max(rowH, it.height);
    }
    return P;
  };
  const cost = (P: Map<string, Pt>) => {
    let c = 0;
    for (const [k, w] of und) {
      const [a, b] = k.split("|");
      const pa = P.get(a), pb = P.get(b);
      if (pa && pb) {c += w * (Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y));}
    }
    return c;
  };
  let ord = [...order];
  let best = cost(pack(ord));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i + 1 < ord.length; i++) {
      const t = [...ord];
      [t[i], t[i + 1]] = [t[i + 1], t[i]];
      const c = cost(pack(t));
      if (c < best - 1e-9) { best = c; ord = t; }
    }
  }
  return ord;
}

function sameBoxes(a: ReadonlyMap<string, LayoutBox>, b: ReadonlyMap<string, LayoutBox>) {
  if (a.size !== b.size) {return false;}
  for (const [id, x] of a) {
    const y = b.get(id);
    if (!y || x.x !== y.x || x.y !== y.y || x.w !== y.w || x.h !== y.h) {return false;}
  }
  return true;
}

function centersOf(boxes: ReadonlyMap<string, LayoutBox>): Centers {
  const m: Centers = new Map();
  for (const [id, b] of boxes) {m.set(id, { x: b.x + b.w / 2, y: b.y + b.h / 2 });}
  return m;
}

export function fileNodeIdOf(graph: GraphPayload, file: string) {
  return graph.nodes.find((n) => n.kind === "file" && n.file === file)?.id ?? `file:${file}`;
}

/** The level's canonical group state (all of the level's groups collapsed, nothing else). */
export function levelState(graph: GraphPayload, level: GuardLevel, root: string | null | undefined) {
  const files = [...new Set(graph.nodes.map((n) => normalizePath(n.file)))];
  const s = levelGroupState(level, files, { files: new Set(), folders: new Set() }, { files: new Set(), folders: new Set() }, root);
  return { files: new Set(s.files), folders: new Set(s.folders) };
}

export function boxesFor(graph: GraphPayload, state: { files: ReadonlySet<string>; folders: ReadonlySet<string> }, root: string | null | undefined, profile: LayoutProfile, hooks: LayoutHooks = {}) {
  return canvasLayoutBoxes(graph, computeCanvasLayoutWith(graph, state.files, state.folders, root, profile, hooks));
}

/** The C5-lite orders of one state (before the local guard), as stored orders. */
function searchOrders(ctx: Ctx, graph: GraphPayload, root: string | null | undefined, profile: LayoutProfile, state: { files: ReadonlySet<string>; folders: ReadonlySet<string> }, timings: Record<string, number>, now: () => number): LayoutOrders {
  const sizeOf = (childCount: Map<string, number>) => (n: GraphNode) => {
    const m = childCount.get(n.id) ?? 0;
    return m ? { w: CODE_CARD.classWidth, h: classCardHeight(m) } : { w: CODE_CARD.classWidth, h: PLAIN_CARD_HEIGHT };
  };
  const ids = new Set(graph.nodes.map((n) => n.id));
  const childCount = new Map<string, number>();
  for (const n of graph.nodes) {if (n.parentId && ids.has(n.parentId)) {childCount.set(n.parentId, (childCount.get(n.parentId) ?? 0) + 1);}}
  const sizeOfCard = sizeOf(childCount);

  // 1. card columns (no positional feedback: fixed by the file's own relations)
  let t = now();
  const cardW = unitWeights(ctx, (n) => n);
  const cardCols = new Map<string, string[][]>();
  const cardColumns: LayoutHooks["cardColumns"] = (file, children) => {
    if (children.length < 2) {return null;}
    const cached = cardCols.get(file);
    if (cached) {return cached;}
    const idsIn = new Set(children.map((n) => n.id));
    const base = layoutChildrenAdaptive(children, graph, sizeOfCard, fileTargetAspect(profile));
    const xs = new Set([...base.positions.values()].map((p) => p.x));
    const src = [...children].sort((a, b) => a.range.start.line - b.range.start.line || a.name.localeCompare(b.name));
    const line = new Map(src.map((n, i) => [n.id, i]));
    const und = new Map([...cardW.und].filter(([k]) => { const [a, b] = k.split("|"); return idsIn.has(a) && idsIn.has(b); }));
    const dir = new Map([...cardW.dir].filter(([k]) => { const [a, b] = k.split(">"); return idsIn.has(a) && idsIn.has(b); }));
    const ord = layeredOrder([...idsIn], und, dir, (u) => line.get(u)!);
    const cols = splitColumns(ord, layersOf(ord, dir, idsIn), Math.max(1, xs.size));
    cardCols.set(file, cols);
    return cols;
  };
  boxesFor(graph, state, root, profile, { cardColumns }); // computes every file's columns once (cached above)
  timings.cardOrder = now() - t;

  // 2. folder items and top-level folders: barycenter + swap, 4 passes with positional feedback
  t = now();
  let centers = centersOf(boxesFor(graph, state, root, profile));
  const itemCenter = (item: string) => centers.get(item.startsWith("file:") ? fileNodeIdOf(graph, item.slice(5)) : item);
  const itemIn = (folder: string, nodeId: string): string | null => {
    const f = ctx.fileOf(nodeId);
    if (!f) {return null;}
    const chain = ctx.folderChain(f);
    const i = chain.indexOf(folder);
    if (i < 0) {return null;}
    return i === chain.length - 1 ? `file:${f}` : `folder:${chain[i + 1]}`;
  };
  const partnersOf = (u: string, und: Map<string, number>, toPoint: (v: string) => Pt | undefined) => {
    const out: Array<Pt & { w: number }> = [];
    for (const [k, w] of und) {
      const [a, b] = k.split("|");
      const v = a === u ? b : b === u ? a : null;
      if (!v) {continue;}
      const p = toPoint(v);
      if (p) {out.push({ ...p, w });}
    }
    return out;
  };
  const folderOrder = new Map<string, string[]>();
  let topOrder: string[] | null = null;
  let hooks: LayoutHooks = { cardColumns };
  // 4 passes with positional feedback, then a freezing pass that evaluates the last pass's orders once more (the lab's
  // freezeOrders): external partners at the 4th pass's start, the items' own centres after it.
  let snap4: Centers = centers;
  for (let it = 1; it <= 4 + 1; it++) {
    const last = it === 5;
    const snap = last ? snap4 : centers;
    if (it === 4) {snap4 = centers;}
    const folderItems = <T extends { kind: "file" | "folder"; key: string }>(folder: string, items: T[]): T[] => {
      if (items.length < 2) {return items;}
      const unitOf = (n: string) => itemIn(folder, n);
      const w = unitWeights(ctx, unitOf);
      const keyOf = (i: T) => `${i.kind}:${i.key}`;
      const units = items.map(keyOf);
      const own = new Map(units.map((u) => [u, itemCenter(u) ?? { x: 0, y: 0 }]));
      const ext = new Map<string, Array<Pt & { w: number }>>();
      for (const p of ctx.pairs) {
        const ua = unitOf(p.a), ub = unitOf(p.b);
        if ((ua && ub) || (!ua && !ub)) {continue;}
        const inside = (ua ?? ub)!, other = ua ? p.b : p.a;
        const c = snap.get(other);
        if (!c) {continue;}
        const list = ext.get(inside) ?? [];
        list.push({ ...c, w: UNIFORM[p.kind] });
        ext.set(inside, list);
      }
      const full = items as unknown as Item[];
      const pitch = Math.max(...full.map((i) => i.height)) + CANVAS_LAYOUT.local.gapY;
      const score = (u: string) => bary([...partnersOf(u, w.und, (v) => own.get(v)), ...(ext.get(u) ?? [])], own.get(u)!, pitch);
      let ord = [...units].sort((a, b) => score(a) - score(b) || units.indexOf(a) - units.indexOf(b));
      if (ord.length <= 40) {ord = greedySwap(ord, full, w.und, profile);}
      if (last) {folderOrder.set(folder, ord);}
      const byKey = new Map(items.map((i) => [keyOf(i), i]));
      return ord.map((u) => byKey.get(u)!);
    };
    const tops = (paths: string[]) => {
      if (paths.length < 2) {return paths;}
      const unitOf = (n: string) => {
        const f = ctx.fileOf(n);
        if (!f) {return null;}
        const top = ctx.folderChain(f).find((p) => paths.includes(p));
        return top ? `folder:${top}` : null;
      };
      const w = unitWeights(ctx, unitOf);
      const units = paths.map((p) => `folder:${p}`);
      const own = new Map(units.map((u) => [u, snap.get(u) ?? { x: 0, y: 0 }]));
      const score = (u: string) => bary(partnersOf(u, w.und, (v) => own.get(v)), own.get(u)!, 600);
      const ord = [...units].sort((a, b) => score(a) - score(b) || units.indexOf(a) - units.indexOf(b)).map((u) => u.slice(7));
      if (last) {topOrder = ord;}
      return ord;
    };
    hooks = { cardColumns, folderItems, tops };
    const boxes = boxesFor(graph, state, root, profile, hooks);
    if (!last) {centers = centersOf(boxes);}
  }
  timings.groupOrder = now() - t;
  const cards: Record<string, string[][]> = {};
  for (const [file, cols] of cardCols) {cards[file] = cols;}
  const folderItems: Record<string, string[]> = {};
  for (const [folder, ord] of folderOrder) {folderItems[folder] = ord;}
  return { version: 1, cards, folderItems, tops: topOrder };
}

// ---------------------------------------------------------------------------------------------------------------
// local guard (per container, weighted Manhattan distance of the relations touching it)
// ---------------------------------------------------------------------------------------------------------------

/** The visible box a graph node is drawn in (member → card, hidden card → file group, hidden file → folder). */
function visibleOf(graph: GraphPayload, boxes: ReadonlyMap<string, LayoutBox>) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const fileId = new Map<string, string>();
  for (const n of graph.nodes) {if (n.kind === "file" && !fileId.has(n.file)) {fileId.set(n.file, n.id);}}
  const folderBoxes = [...boxes].filter(([, b]) => b.kind === "folderGroup").map(([id]) => id);
  const cache = new Map<string, string | null>();
  return (id: string): string | null => {
    if (cache.has(id)) {return cache.get(id)!;}
    let r: string | null = null;
    let n = byId.get(id);
    for (let g = 0; n && g < 10 && !r; g++) {if (boxes.has(n.id)) {r = n.id;} else {n = n.parentId ? byId.get(n.parentId) : undefined;}}
    const node = byId.get(id);
    if (!r && node) {
      const fid = fileId.get(node.file) ?? `file:${node.file}`;
      if (boxes.has(fid)) {r = fid;}
      else {
        let best: string | null = null, bestDepth = -1;
        for (const bid of folderBoxes) {
          const p = bid.slice(7);
          if (normalizePath(node.file).startsWith(p.endsWith("/") ? p : `${p}/`) && p.length > bestDepth) { best = bid; bestDepth = p.length; }
        }
        r = best;
      }
    }
    cache.set(id, r);
    return r;
  };
}

function localGuard(ctx: Ctx, graph: GraphPayload, boxes0: ReadonlyMap<string, LayoutBox>, candBoxes: ReadonlyMap<string, LayoutBox>, candidate: LayoutOrders) {
  const vis = visibleOf(graph, boxes0);
  const visPairs = ctx.pairs.map((p) => ({ a: vis(p.a), b: vis(p.b), w: UNIFORM[p.kind] })).filter((p) => p.a && p.b && p.a !== p.b) as Array<{ a: string; b: string; w: number }>;
  const c0 = centersOf(boxes0), c1 = centersOf(candBoxes);
  const children = new Map<string, string[]>();
  const parent = new Map<string, string>();
  for (const [id, b] of boxes0) {
    const p = b.parent ?? ROOT;
    parent.set(id, p);
    const l = children.get(p) ?? [];
    l.push(id);
    children.set(p, l);
  }
  const cost = (c: Centers, scope: Set<string>) => {
    let s = 0;
    for (const p of visPairs) {
      if (!scope.has(p.a) && !scope.has(p.b)) {continue;}
      const pa = c.get(p.a), pb = c.get(p.b);
      if (pa && pb) {s += p.w * (Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y));}
    }
    return s;
  };
  const keepCard = new Set<string>(), keepItems = new Set<string>();
  let rejected = 0;
  for (const [c, kids] of children) {
    if (kids.length < 2) {continue;}
    const kind = c === ROOT ? "root" : boxes0.get(c)?.kind;
    if (kind === "fileGroup") {
      const scope = new Set(kids);
      if (cost(c1, scope) <= cost(c0, scope) + 1e-6) {keepCard.add(c);} else {rejected++;}
    } else if (kind === "folderGroup" || kind === "root") {
      const kidSet = new Set(kids);
      const scope = new Set<string>();
      for (const id of boxes0.keys()) {
        let p: string | undefined = id;
        for (let g = 0; p && g < 64; g++) {
          if (kidSet.has(p)) { scope.add(id); break; }
          p = parent.get(p);
        }
      }
      if (cost(c1, scope) <= cost(c0, scope) + 1e-6) {keepItems.add(c);} else {rejected++;}
    }
  }
  const cards: Record<string, string[][]> = {};
  for (const [file, cols] of Object.entries(candidate.cards)) {if (keepCard.has(fileNodeIdOf(graph, file))) {cards[file] = cols;}}
  const folderItems: Record<string, string[]> = {};
  for (const [folder, ord] of Object.entries(candidate.folderItems)) {if (keepItems.has(`folder:${folder}`)) {folderItems[folder] = ord;}}
  const full: LayoutOrders = { version: 1, cards, folderItems, tops: keepItems.has(ROOT) ? candidate.tops : null };
  return { full, cardsOnly: { version: 1, cards, folderItems: {}, tops: null } as LayoutOrders, rejected };
}

// ---------------------------------------------------------------------------------------------------------------
// global guard
// ---------------------------------------------------------------------------------------------------------------

export function gateFailures(level: GuardLevel, candidate: "c5lite" | "cards", q: LayoutQuality, c0: LayoutQuality, policy: GuardPolicy): GateFailure[] {
  const f: GateFailure[] = [];
  const sameSet = q.relationIds.length === c0.relationIds.length && q.relationIds.every((id, i) => id === c0.relationIds[i]);
  if (!sameSet) {f.push({ level, candidate, gate: "relations", value: q.relationIds.length, limit: c0.relationIds.length });}
  if (q.crossings > c0.crossings) {f.push({ level, candidate, gate: "crossings", value: q.crossings, limit: c0.crossings });}
  if (q.throughEdges > c0.throughEdges) {f.push({ level, candidate, gate: "through", value: q.throughEdges, limit: c0.throughEdges });}
  if (policy === "G1") {
    const bendLimit = 1.25 * c0.bends + 10, areaLimit = 1.15 * c0.bboxArea;
    if (q.bends > bendLimit) {f.push({ level, candidate, gate: "bends", value: q.bends, limit: bendLimit });}
    if (q.bboxArea > areaLimit) {f.push({ level, candidate, gate: "area", value: q.bboxArea, limit: areaLimit });}
  }
  return f;
}

export type RelationOrderInput = {
  graph: GraphPayload;
  root: string | null | undefined;
  profile: LayoutProfile | null | undefined;
  mode: LayoutOrderMode;
  policy?: GuardPolicy;
  levels?: readonly GuardLevel[];
  /** a clock for the stage timings only (performance.now in the worker); never affects the result */
  now?: () => number;
  /** ignore the budget (lab measurements of the cost above it) */
  ignoreBudget?: boolean;
  /**
   * Sticky orders from an earlier state of the session (root / depth / filter change): no new search and no local
   * guard; the global guard checks them on this state (full → card orders only → original). Items they do not know
   * keep the product order after the known ones (layoutHooksFor).
   */
  inherit?: LayoutOrders | null;
  /** lab reports: measure every level and both candidates even after a failure (the decision is the same) */
  exhaustive?: boolean;
};

export function computeRelationOrders(input: RelationOrderInput): RelationOrderResult {
  const { graph, root, profile, mode } = input;
  const policy = input.policy ?? "G0";
  const levels = input.levels ?? GUARD_LEVELS;
  const now = input.now ?? (() => 0);
  const timings: Record<string, number> = {};
  const cards = graph.nodes.filter((n) => n.kind !== "file" && !(n.parentId && graph.nodes.some((p) => p.id === n.parentId))).length;
  const base: Omit<RelationOrderResult, "decision" | "orders" | "reason"> = {
    mode, policy, candidates: null, failures: [], rejectedContainers: 0, quality: {}, timings, size: { relations: graph.edges.length, cards },
  };
  if (mode === "original") {return { ...base, decision: "original", orders: null, reason: "mode-original" };}
  if (!profile) {return { ...base, decision: "original", orders: null, reason: "no-profile" };}
  if (!input.ignoreBudget && (graph.edges.length > ORDER_BUDGET.maxRelations || cards > ORDER_BUDGET.maxCards)) {
    return { ...base, decision: "original", orders: null, reason: "budget" };
  }
  let t = now();
  const ctx = makeCtx(graph, root);
  timings.aggregate = now() - t;
  const symbol = levelState(graph, "symbol", root);
  const boxes0 = boxesFor(graph, symbol, root, profile);
  let local: { full: LayoutOrders; cardsOnly: LayoutOrders; rejected: number };
  if (input.inherit) {
    local = { full: input.inherit, cardsOnly: { version: 1, cards: input.inherit.cards, folderItems: {}, tops: null }, rejected: 0 };
  } else {
    const candidate = searchOrders(ctx, graph, root, profile, symbol, timings, now);
    t = now();
    local = localGuard(ctx, graph, boxes0, boxesFor(graph, symbol, root, profile, layoutHooksFor(candidate)), candidate);
    timings.localGuard = now() - t;
  }
  const tried: Array<"c5lite" | "cards"> = mode === "cards" ? ["cards"] : ["c5lite", "cards"];
  const ordersOf = (c: "c5lite" | "cards") => (c === "c5lite" ? local.full : local.cardsOnly);
  const quality: RelationOrderResult["quality"] = {};
  const failures: GateFailure[] = [];
  let decision: OrderDecision = "original";
  t = now();
  for (const level of levels) {
    const st = level === "symbol" ? symbol : levelState(graph, level, root);
    const b0 = level === "symbol" ? boxes0 : boxesFor(graph, st, root, profile);
    quality[level] = { c0: measureLayoutQuality(graph, b0, st.files, st.folders, root) };
  }
  timings.guardBaseline = now() - t;
  const levelBoxes0 = new Map<GuardLevel, ReturnType<typeof boxesFor>>();
  const unchanged: Array<"c5lite" | "cards"> = [];
  for (const c of tried) {
    t = now();
    let ok = true;
    // A candidate that places every box where the original layout does on every checked level is no change: it is
    // not reported as an accepted order (decision "original", reason "no-change").
    const candBoxes = new Map<GuardLevel, ReturnType<typeof boxesFor>>();
    let same = true;
    for (const level of levels) {
      const st = level === "symbol" ? symbol : levelState(graph, level, root);
      if (!levelBoxes0.has(level)) {levelBoxes0.set(level, level === "symbol" ? boxes0 : boxesFor(graph, st, root, profile));}
      const b = boxesFor(graph, st, root, profile, layoutHooksFor(ordersOf(c)));
      candBoxes.set(level, b);
      if (same && !sameBoxes(b, levelBoxes0.get(level)!)) {same = false;}
    }
    if (same) {
      unchanged.push(c);
      timings[c === "c5lite" ? "globalGuard" : "fallbackGuard"] = now() - t;
      continue;
    }
    for (const level of levels) {
      const st = level === "symbol" ? symbol : levelState(graph, level, root);
      // B (card orders only) cannot change a level where every file is collapsed: it is the original layout there
      const q = c === "cards" && level !== "symbol" ? quality[level]!.c0 : measureLayoutQuality(graph, candBoxes.get(level)!, st.files, st.folders, root);
      (quality[level] as Record<string, LayoutQuality>)[c] = q;
      const f = gateFailures(level, c, q, quality[level]!.c0, policy);
      failures.push(...f);
      if (f.length) {
        ok = false;
        if (!input.exhaustive) {break;}
      }
    }
    timings[c === "c5lite" ? "globalGuard" : "fallbackGuard"] = now() - t;
    if (ok && decision === "original") {
      decision = c;
      if (!input.exhaustive) {break;}
    }
  }
  return {
    ...base,
    candidates: { c5lite: local.full, cards: local.cardsOnly },
    rejectedContainers: local.rejected,
    quality,
    failures,
    decision,
    orders: decision === "original" ? null : ordersOf(decision),
    reason: decision !== "original" ? "accepted" : unchanged.length === tried.length ? "no-change" : "fallback",
    unchanged,
  };
}

/** What the worker sends back to the webview: the result without relation id lists and candidates. */
export type LayoutOrdersReply = Omit<RelationOrderResult, "quality" | "candidates"> & {
  quality: Partial<Record<GuardLevel, Record<string, Omit<LayoutQuality, "relationIds"> & { relations: number }>>>;
};
export function toLayoutOrdersReply(r: RelationOrderResult): LayoutOrdersReply {
  const quality: LayoutOrdersReply["quality"] = {};
  for (const [level, v] of Object.entries(r.quality) as Array<[GuardLevel, Record<string, LayoutQuality>]>) {
    quality[level] = Object.fromEntries(Object.entries(v).map(([k, q]) => {
      const { relationIds, ...rest } = q;
      return [k, { ...rest, relations: relationIds.length }];
    }));
  }
  const { candidates: _c, quality: _q, ...rest } = r;
  void _c; void _q;
  return { ...rest, quality };
}
