/**
 * P18-C2A layout lab: one deterministic pipeline, the same for every layout candidate.
 *
 *   analyzer graph → display graph (resolveExternalDuplicates, as the product) → LAYOUT CANDIDATE (orders only) →
 *   product packing (copy of computeCanvasLayout with ordering hooks) → canvasLayoutBoxes → projection (projectEdges,
 *   level group state) → anchors and ports (the P18-B rules, headless) → canonical routes (routeEdgeCommands, P18-C1,
 *   unchanged) → metrics (measureGeometry + layout metrics).
 *
 * Fairness: candidates change ONLY the order in which the product packs cards (inside a file), file groups and
 * sub-folders (inside a folder) and top-level folders. Sizes, spacing, aspect rules, hierarchy, member order,
 * relations, projection, anchors, routing and metrics are the product's / P18's own code. The identity order
 * reproduces computeCanvasLayout exactly (checked by `baselineIdentity`).
 */
import type { GraphEdge, GraphNode, GraphPayload } from "../../../../src/shared/protocol";
import {
  CANVAS_LAYOUT, PLAIN_CARD_HEIGHT, canvasLayoutBoxes, chooseRowWidth, computeCanvasLayout, fileTargetAspect, folderTargetAspect, layoutChildrenAdaptive,
  type CanvasLayout, type FileGroupLayout, type FolderLayout, type LayoutProfile, type Positioned,
} from "../../../../src/shared/canvasLayout";
import { CLASS_HEADER_ANCHOR_Y, CLASS_ROWS, CODE_CARD, classCardHeight, codeRowHeight } from "../../../../src/shared/graphSizeSpec";
import { folderKeyForFile, getFolderPathChain, levelGroupState, normalizePath, projectEdges, resolveExternalDuplicates } from "../../../../src/shared/semanticProjection";
import { exitXFor, portOffset, routeEdgeCommands, sameCardXFor, type RouteEnd, type Side } from "../../../../src/shared/edgeRoute";
import { measureGeometry, type Box, type MetricEdge, type Obstacle } from "../../../../src/shared/geometryMetrics";
import type { Cmd } from "../../../../src/shared/pathGeometry";
import type { LayoutBox } from "../../../../src/shared/layoutTransition";

export type Level = "symbol" | "file" | "folder";
export type Kind = GraphEdge["kind"];
export type Weights = Record<Kind, number>;
export const UNIFORM: Weights = { calls: 1, constructs: 1, dataflow: 1, updates: 1, references: 1 };

// ---------------------------------------------------------------------------------------------------------------
// 1. Packing with ordering hooks (a copy of computeCanvasLayout; only the three marked orders are injectable)
// ---------------------------------------------------------------------------------------------------------------

export type FolderItem = { kind: "file" | "folder"; key: string; width: number; height: number };
export type Orders = {
  /** Cards of one file: positions (default: the product's layoutChildrenAdaptive). */
  cards?: (file: string, children: GraphNode[], sizeOf: (n: GraphNode) => { w: number; h: number }, target: number) => { positions: Map<string, Positioned>; width: number; height: number } | null;
  /** File groups and sub-folders of one folder, in packing order (default: files then folders, each by path). */
  folderItems?: (folderPath: string, items: FolderItem[]) => FolderItem[];
  /** Top-level folders in packing order (default: by path). */
  tops?: (paths: string[]) => string[];
};

export function layoutWith(graph: GraphPayload, collapsedFiles: ReadonlySet<string>, collapsedFolders: ReadonlySet<string>, root: string, profile: LayoutProfile, orders: Orders = {}): CanvasLayout {
  const L = CANVAS_LAYOUT;
  const chainCache = new Map<string, string[]>();
  const chainOf = (p: string) => { let c = chainCache.get(p); if (!c) { c = getFolderPathChain(p, root); chainCache.set(p, c); } return c; };
  const ids = new Set(graph.nodes.map((n) => n.id));
  const childItems = new Map<string, GraphNode[]>();
  for (const n of graph.nodes) { if (!n.parentId || !ids.has(n.parentId)) continue; (childItems.get(n.parentId) ?? childItems.set(n.parentId, []).get(n.parentId)!).push(n); }
  const byFile = new Map<string, GraphNode[]>();
  for (const n of graph.nodes) { if (n.kind === "file" || (n.parentId && ids.has(n.parentId))) continue; (byFile.get(n.file) ?? byFile.set(n.file, []).get(n.file)!).push(n); }
  const fileSources = new Set(graph.edges.map((e) => e.source));
  for (const n of graph.nodes) if (n.kind === "file" && !byFile.has(n.file) && fileSources.has(n.id)) byFile.set(n.file, []);
  const groups: FileGroupLayout[] = [...byFile.entries()].map(([file, children]) => {
    const collapsed = collapsedFiles.has(normalizePath(file));
    const childRowH = Math.max(CODE_CARD.minRowHeight, ...children.map((n) => codeRowHeight((childItems.get(n.id) ?? []).length)));
    const sizeOf = (n: GraphNode) => { const m = (childItems.get(n.id) ?? []).length; return m ? { w: CODE_CARD.classWidth, h: classCardHeight(m) } : { w: CODE_CARD.classWidth, h: PLAIN_CARD_HEIGHT }; };
    const target = fileTargetAspect(profile);
    const layout = collapsed
      ? { positions: new Map<string, Positioned>(), width: L.collapsedFile.width, height: L.headerH + L.pad * 2 + L.collapsedFile.extraH }
      : (orders.cards?.(file, children, sizeOf, target) ?? layoutChildrenAdaptive(children, graph, sizeOf, target)); // [order 1]
    return { file, children, collapsed, childRowH, positions: layout.positions, width: layout.width, height: layout.height };
  });
  const groupByFile = new Map(groups.map((g) => [g.file, g]));
  const directFiles = new Map<string, FileGroupLayout[]>();
  for (const g of groups) { const fp = folderKeyForFile(g.file); (directFiles.get(fp) ?? directFiles.set(fp, []).get(fp)!).push(g); }
  const folderSet = new Set<string>();
  for (const fp of directFiles.keys()) for (const a of chainOf(fp)) folderSet.add(a);
  const parentOf = new Map<string, string | null>();
  const childFolders = new Map<string, string[]>();
  for (const fp of folderSet) { const c = chainOf(fp); const p = c.length > 1 ? c[c.length - 2] : null; parentOf.set(fp, p && folderSet.has(p) ? p : null); childFolders.set(fp, []); }
  for (const [fp, p] of parentOf) if (p) childFolders.get(p)?.push(fp);
  const folders = new Map<string, FolderLayout>();
  const deepestFirst = [...folderSet].sort((a, b) => chainOf(b).length - chainOf(a).length || a.localeCompare(b));
  for (const fp of deepestFirst) {
    const df = [...(directFiles.get(fp) ?? [])].sort((a, b) => a.file.localeCompare(b.file));
    const cf = [...(childFolders.get(fp) ?? [])].sort((a, b) => a.localeCompare(b));
    const collapsed = collapsedFolders.has(fp);
    let cx = 0, cy = 0, rowH = 0, cw = 0, ch = 0;
    const lfp = new Map<string, Positioned>(), lfo = new Map<string, Positioned>();
    if (!collapsed) {
      let items: FolderItem[] = [
        ...df.map((g) => ({ kind: "file" as const, key: g.file, width: g.width, height: g.height })),
        ...cf.map((p) => ({ kind: "folder" as const, key: p, width: folders.get(p)?.width ?? 360, height: folders.get(p)?.height ?? 188 })),
      ];
      if (orders.folderItems) items = orders.folderItems(fp, items); // [order 2]
      const rowWidth = chooseRowWidth(items, L.local.gapX, L.local.gapY, folderTargetAspect(profile));
      for (const it of items) {
        if (cx > 0 && cx + it.width > rowWidth) { cx = 0; cy += rowH + L.local.gapY; rowH = 0; }
        const p = { x: L.folderPad + cx, y: L.folderHeaderH + L.folderPad + cy };
        (it.kind === "file" ? lfp : lfo).set(it.key, p);
        cw = Math.max(cw, p.x + it.width); ch = Math.max(ch, p.y + it.height);
        cx += it.width + L.local.gapX; rowH = Math.max(rowH, it.height);
      }
    }
    const fileCount = df.length + cf.reduce((s, p) => s + (folders.get(p)?.fileCount ?? 0), 0);
    folders.set(fp, {
      folderPath: fp, directFiles: df.map((g) => g.file), childFolderPaths: cf, parent: parentOf.get(fp) ?? null, collapsed,
      localFilePositions: lfp, localFolderPositions: lfo,
      width: collapsed ? L.collapsedFolder.width : Math.max(L.folderMin.width, cw + L.folderPad),
      height: collapsed ? L.folderHeaderH + L.folderPad * 2 + L.collapsedFolder.extraH : Math.max(L.folderMin.height, ch + L.folderPad),
      fileCount,
    });
  }
  const topLevel: CanvasLayout["topLevel"] = [];
  let x = 0, y = 0, rowH = 0;
  let tops = [...folderSet].filter((p) => !parentOf.get(p)).sort((a, b) => a.localeCompare(b));
  if (orders.tops) tops = orders.tops(tops); // [order 3]
  const topRow = chooseRowWidth(tops.map((p) => ({ width: folders.get(p)?.width ?? 0, height: folders.get(p)?.height ?? 0 })), L.top.gapX, L.top.gapY, profile.aspect);
  for (const fp of tops) {
    const f = folders.get(fp); if (!f) continue;
    if (x > 0 && x + f.width > topRow) { x = 0; y += rowH + L.top.gapY; rowH = 0; }
    topLevel.push({ folderPath: fp, x, y }); x += f.width + L.top.gapX; rowH = Math.max(rowH, f.height);
  }
  return { groups, groupByFile, childItemsByParentId: childItems, folders, topLevel };
}

/** The identity orders reproduce the product layout (boxes compared exactly). */
export function baselineIdentity(graph: GraphPayload, root: string, profile: LayoutProfile, files: Set<string>, foldersC: Set<string>): string[] {
  const a = canvasLayoutBoxes(graph, computeCanvasLayout(graph, files, foldersC, root, profile));
  const b = canvasLayoutBoxes(graph, layoutWith(graph, files, foldersC, root, profile));
  const p: string[] = [];
  if (a.size !== b.size) p.push(`box count ${a.size} vs ${b.size}`);
  for (const [id, x] of a) { const y = b.get(id); if (!y || x.x !== y.x || x.y !== y.y || x.w !== y.w || x.h !== y.h) p.push(id); }
  return p;
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Relation units (who relates to whom, at each level of the hierarchy)
// ---------------------------------------------------------------------------------------------------------------

export type Ctx = {
  graph: GraphPayload; root: string; byId: Map<string, GraphNode>;
  cardOf: (id: string) => string | null; fileOf: (id: string) => string | null; folderChain: (file: string) => string[];
  pairs: Array<{ a: string; b: string; kind: Kind; id: string }>; // node-level (card ids), relation id kept
};

export function makeCtx(graph: GraphPayload, root: string): Ctx {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const cardOf = (id: string) => { let n = byId.get(id); for (let g = 0; n?.parentId && byId.has(n.parentId) && g < 8; g++) n = byId.get(n.parentId); return n && n.kind !== "file" ? n.id : null; };
  const fileOf = (id: string) => { const n = byId.get(id); return n ? n.file : null; };
  const chainCache = new Map<string, string[]>();
  const folderChain = (file: string) => { const f = folderKeyForFile(normalizePath(file)); let c = chainCache.get(f); if (!c) { c = getFolderPathChain(f, root); chainCache.set(f, c); } return c; };
  const pairs: Ctx["pairs"] = [];
  for (const e of graph.edges) {
    const a = cardOf(e.source) ?? (byId.get(e.source)?.kind === "file" ? e.source : null);
    const b = cardOf(e.target) ?? (byId.get(e.target)?.kind === "file" ? e.target : null);
    if (a && b && a !== b) pairs.push({ a, b, kind: e.kind, id: e.id });
  }
  return { graph, root, byId, cardOf, fileOf, folderChain, pairs };
}

export type WeightOptions = { weights: Weights; multiplicity: "sum" | "log" | "pair"; degreeNormalize: boolean; /** P18-C2A2: cap on a pair weight after multiplicity */ cap?: number };
export const DEFAULT_WEIGHTS: WeightOptions = { weights: UNIFORM, multiplicity: "log", degreeNormalize: false };

/** Weighted, undirected unit graph: unit = map(node) at some level (card, item in a folder, top folder). */
export function unitWeights(ctx: Ctx, unit: (cardOrFileNode: string) => string | null, w: WeightOptions) {
  const raw = new Map<string, number>(); // "a|b" -> summed kind weights (a < b)
  const count = new Map<string, number>(); // "a|b" -> relations (P18-C2A2 "pair" multiplicity)
  const dir = new Map<string, number>(); // "a>b" directed (for layered)
  for (const p of ctx.pairs) {
    const ua = unit(p.a), ub = unit(p.b);
    if (!ua || !ub || ua === ub) continue;
    const k = ua < ub ? `${ua}|${ub}` : `${ub}|${ua}`;
    raw.set(k, (raw.get(k) ?? 0) + (w.weights[p.kind] ?? 0));
    count.set(k, (count.get(k) ?? 0) + 1);
    dir.set(`${ua}>${ub}`, (dir.get(`${ua}>${ub}`) ?? 0) + (w.weights[p.kind] ?? 0));
  }
  const deg = new Map<string, number>();
  for (const [k, v] of raw) { const [a, b] = k.split("|"); deg.set(a, (deg.get(a) ?? 0) + v); deg.set(b, (deg.get(b) ?? 0) + v); }
  const out = new Map<string, number>();
  for (const [k, v] of raw) {
    if (v <= 0) continue;
    // pair: the mean kind weight of the pair, independent of how many relations it has (P18-C2A2)
    let x = w.multiplicity === "log" ? Math.log1p(v) : w.multiplicity === "pair" ? v / (count.get(k) ?? 1) : v;
    if (w.cap !== undefined) x = Math.min(x, w.cap);
    if (w.degreeNormalize) { const [a, b] = k.split("|"); x /= Math.sqrt((deg.get(a) ?? 1) * (deg.get(b) ?? 1)); }
    out.set(k, x);
  }
  return { und: out, dir };
}

// ---------------------------------------------------------------------------------------------------------------
// 3. Candidates (each returns Orders; global positions from the previous iteration drive external pulls)
// ---------------------------------------------------------------------------------------------------------------

export type CandidateId = "baseline" | "barycenter" | "layered" | "force" | "hybrid";
export type CandidateConfig = { id: CandidateId; weights: WeightOptions; iterations: number; seed: number; swap: boolean };

type Centers = Map<string, { x: number; y: number }>;

/** Member of `container` that holds unit node `n` (a file item or a child folder), or null if outside. */
function itemIn(ctx: Ctx, folder: string, nodeId: string, folderKeyOfFile: (f: string) => string): string | null {
  const f = ctx.fileOf(nodeId); if (!f) return null;
  const chain = ctx.folderChain(f);
  const i = chain.indexOf(folder); if (i < 0) return null;
  return i === chain.length - 1 ? `file:${f}` : `folder:${chain[i + 1]}`;
  void folderKeyOfFile;
}

let rngState = 1;
const rnd = () => ((rngState = (rngState * 1103515245 + 12345) % 2147483648) / 2147483648);

/** Barycenter key of a set of partner centres (weighted), falling back to the item's own centre. */
function bary(partners: Array<{ x: number; y: number; w: number }>, own: { x: number; y: number }, rowPitch: number) {
  let sw = 0, sx = 0, sy = 0;
  for (const p of partners) { sw += p.w; sx += p.x * p.w; sy += p.y * p.w; }
  const c = sw > 0 ? { x: sx / sw, y: sy / sw } : own;
  return Math.round(c.y / rowPitch) * 1e7 + c.x;
}

/** Layered order of units (Eades cycle breaking, longest-path layers, barycenter sweeps); deterministic. */
export function layeredOrder(units: string[], und: Map<string, number>, dir: Map<string, number>, tie: (u: string) => number): string[] {
  const out = new Map(units.map((u) => [u, new Set<string>()]));
  for (const [k, v] of dir) { if (v <= 0) continue; const [a, b] = k.split(">"); if (!out.has(a) || !out.has(b) || a === b) continue; const back = dir.get(`${b}>${a}`) ?? 0; if (v > back || (v === back && a < b)) out.get(a)!.add(b); }
  // break remaining cycles by DFS (remove back edges)
  const state = new Map<string, number>();
  const dfs = (u: string) => { state.set(u, 1); for (const v of [...out.get(u)!]) { const s = state.get(v) ?? 0; if (s === 1) out.get(u)!.delete(v); else if (s === 0) dfs(v); } state.set(u, 2); };
  for (const u of [...units].sort((a, b) => tie(a) - tie(b))) if (!state.get(u)) dfs(u);
  const layer = new Map<string, number>();
  const visit = (u: string): number => { const k = layer.get(u); if (k !== undefined) return k; let m = 0; for (const [p, s] of out) if (s.has(u)) m = Math.max(m, visit(p) + 1); layer.set(u, m); return m; };
  for (const u of units) visit(u);
  const layers: string[][] = [];
  for (const u of [...units].sort((a, b) => tie(a) - tie(b))) (layers[layer.get(u)!] ??= []).push(u);
  const pos = new Map<string, number>();
  const reindex = () => layers.forEach((l) => l?.forEach((u, i) => pos.set(u, i)));
  reindex();
  const nb = (u: string) => [...und].filter(([k]) => k.startsWith(`${u}|`) || k.endsWith(`|${u}`)).map(([k, w]) => ({ v: k.startsWith(`${u}|`) ? k.slice(u.length + 1) : k.slice(0, -(u.length + 1)), w }));
  const nbCache = new Map(units.map((u) => [u, nb(u)]));
  for (let sweep = 0; sweep < 4; sweep++) {
    for (const l of layers) {
      if (!l || l.length < 2) continue;
      const key = new Map(l.map((u) => { const ns = nbCache.get(u)!.filter((n) => pos.has(n.v) && layer.get(n.v) !== layer.get(u)); const sw = ns.reduce((s, n) => s + n.w, 0); return [u, sw ? ns.reduce((s, n) => s + (pos.get(n.v)! * n.w), 0) / sw : pos.get(u)!]; }));
      l.sort((a, b) => key.get(a)! - key.get(b)! || tie(a) - tie(b));
      reindex();
    }
  }
  return layers.filter(Boolean).flat();
}

/** Force-directed 2D positions of units inside one container (only used to derive an order). */
export function forceOrder(units: string[], sizes: Map<string, { w: number; h: number }>, init: Map<string, { x: number; y: number }>, und: Map<string, number>, external: Map<string, Array<{ x: number; y: number; w: number }>>, iterations: number, seed: number) {
  rngState = seed * 7919 + 17;
  const P = new Map(units.map((u) => { const c = init.get(u) ?? { x: 0, y: 0 }; return [u, { x: c.x + (rnd() - 0.5) * 4, y: c.y + (rnd() - 0.5) * 4 }]; }));
  const avg = units.reduce((s, u) => s + Math.max(sizes.get(u)!.w, sizes.get(u)!.h), 0) / Math.max(1, units.length);
  const k = avg * 1.2; // ideal distance
  let temp = avg;
  const edges = [...und].map(([key, w]) => { const [a, b] = key.split("|"); return { a, b, w }; }).filter((e) => P.has(e.a) && P.has(e.b));
  for (let it = 0; it < iterations; it++) {
    const D = new Map(units.map((u) => [u, { x: 0, y: 0 }]));
    for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) {
      const a = P.get(units[i])!, b = P.get(units[j])!;
      let dx = a.x - b.x, dy = a.y - b.y; const d = Math.max(1, Math.hypot(dx, dy)); dx /= d; dy /= d;
      const f = (k * k) / d; D.get(units[i])!.x += dx * f; D.get(units[i])!.y += dy * f; D.get(units[j])!.x -= dx * f; D.get(units[j])!.y -= dy * f;
    }
    for (const e of edges) {
      const a = P.get(e.a)!, b = P.get(e.b)!;
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.max(1, Math.hypot(dx, dy)); const f = (d * d / k) * e.w;
      D.get(e.a)!.x -= (dx / d) * f; D.get(e.a)!.y -= (dy / d) * f; D.get(e.b)!.x += (dx / d) * f; D.get(e.b)!.y += (dy / d) * f;
    }
    for (const u of units) {
      const a = P.get(u)!;
      for (const p of external.get(u) ?? []) { const dx = a.x - p.x, dy = a.y - p.y, d = Math.max(1, Math.hypot(dx, dy)); const f = (d * d / k) * p.w * 0.5; D.get(u)!.x -= (dx / d) * f; D.get(u)!.y -= (dy / d) * f; }
      const c = init.get(u)!; D.get(u)!.x -= (a.x - c.x) * 0.05; D.get(u)!.y -= (a.y - c.y) * 0.05; // stability force
      const m = D.get(u)!; const len = Math.max(1e-9, Math.hypot(m.x, m.y)); const step = Math.min(len, temp);
      a.x += (m.x / len) * step; a.y += (m.y / len) * step;
    }
    temp *= 0.95;
  }
  return P;
}

/** Order from 2D positions for row-major packing: rows by y bands of the given pitch, then x. */
function rowMajor(units: string[], P: Map<string, { x: number; y: number }>, pitch: number) {
  return [...units].sort((a, b) => Math.round(P.get(a)!.y / pitch) - Math.round(P.get(b)!.y / pitch) || P.get(a)!.x - P.get(b)!.x || (a < b ? -1 : 1));
}

/** Cards of one file in a given order, placed with the product's adaptive column rule (levels replaced by `columns`). */
function placeCardColumns(order: GraphNode[], columnsOf: (ns: GraphNode[]) => GraphNode[][], sizeOf: (n: GraphNode) => { w: number; h: number }) {
  const { pad, headerH } = CANVAS_LAYOUT;
  const pitch = (n: GraphNode) => Math.max(CODE_CARD.minRowHeight, sizeOf(n).h + CODE_CARD.rowSlack);
  const positions = new Map<string, Positioned>();
  const cols = columnsOf(order);
  let maxH = 0;
  cols.forEach((col, ci) => { let y = 0; for (const n of col) { positions.set(n.id, { x: pad + ci * CODE_CARD.columnWidth, y: headerH + pad + y }); y += pitch(n); } maxH = Math.max(maxH, y); });
  return { positions, width: pad * 2 + cols.length * CODE_CARD.columnWidth, height: headerH + pad * 2 + Math.max(CODE_CARD.minRowHeight, maxH) };
}

/** The number of columns and the column cap the product's layout uses for these cards (to keep the same shape). */
function productColumns(children: GraphNode[], graph: GraphPayload, sizeOf: (n: GraphNode) => { w: number; h: number }, target: number) {
  const base = layoutChildrenAdaptive(children, graph, sizeOf, target);
  const xs = [...new Set([...base.positions.values()].map((p) => p.x))].sort((a, b) => a - b);
  const colOf = new Map([...base.positions].map(([id, p]) => [id, xs.indexOf(p.x)]));
  return { base, count: Math.max(1, xs.length), colOf };
}

export function candidateOrders(ctx: Ctx, cfg: CandidateConfig, profile: LayoutProfile, files: ReadonlySet<string>, foldersC: ReadonlySet<string>): { orders: Orders; trace: Array<{ iteration: number; centers: Centers }> } {
  const trace: Array<{ iteration: number; centers: Centers }> = [];
  if (cfg.id === "baseline") return { orders: {}, trace };
  const g = ctx.graph, root = ctx.root;
  const cardW = unitWeights(ctx, (n) => n, cfg.weights);
  let orders: Orders = {};
  let centers = boxCenters(canvasLayoutBoxes(g, layoutWith(g, files, foldersC, root, profile, orders)));
  trace.push({ iteration: 0, centers });
  const folderKeyOfFile = (f: string) => folderKeyForFile(normalizePath(f));
  const itemCenter = (item: string): { x: number; y: number } | undefined => centers.get(item.startsWith("file:") ? fileNodeId(g, item.slice(5)) : item);
  for (let it = 1; it <= cfg.iterations; it++) {
    const snap = centers;
    const partnersOf = (u: string, und: Map<string, number>, toPoint: (v: string) => { x: number; y: number } | undefined) => {
      const out: Array<{ x: number; y: number; w: number }> = [];
      for (const [k, w] of und) { const [a, b] = k.split("|"); const v = a === u ? b : b === u ? a : null; if (!v) continue; const p = toPoint(v); if (p) out.push({ ...p, w }); }
      return out;
    };
    // [order 1] cards inside each file
    const cards: Orders["cards"] = (file, children, sizeOf, target) => {
      if (children.length < 2) return null;
      const ids = new Set(children.map((n) => n.id));
      const pc = productColumns(children, g, sizeOf, target);
      const src = [...children].sort((a, b) => a.range.start.line - b.range.start.line || a.name.localeCompare(b.name));
      const line = new Map(src.map((n, i) => [n.id, i]));
      const ext = (id: string) => partnersOf(id, cardW.und, (v) => snap.get(v));
      if (cfg.id === "barycenter" || (cfg.id === "hybrid" && false)) {
        // keep the product's column of every card; reorder inside each column by the partners' mean y
        const cols: GraphNode[][] = Array.from({ length: pc.count }, () => []);
        for (const n of src) cols[pc.colOf.get(n.id) ?? 0].push(n);
        return placeCardColumns(src, () => cols.map((c) => [...c].sort((a, b) => keyY(ext(a.id), snap.get(a.id)) - keyY(ext(b.id), snap.get(b.id)) || line.get(a.id)! - line.get(b.id)!)), sizeOf);
      }
      if (cfg.id === "layered" || cfg.id === "hybrid") {
        // all relations of the file's cards (member relations included) define layers; layers become columns
        const und = new Map([...cardW.und].filter(([k]) => { const [a, b] = k.split("|"); return ids.has(a) && ids.has(b); }));
        const dir = new Map([...cardW.dir].filter(([k]) => { const [a, b] = k.split(">"); return ids.has(a) && ids.has(b); }));
        const ord = layeredOrder([...ids], und, dir, (u) => line.get(u)!);
        const layerOf = layersOf(ord, dir, ids);
        const cap = pc.count;
        return placeCardColumns(ord.map((id) => ctx.byId.get(id)!), (ns) => splitColumns(ns, layerOf, cap, sizeOf), sizeOf);
      }
      // force: 2D positions inside the file (external partners pull), then the product's column count
      const sizes = new Map(children.map((n) => [n.id, { w: sizeOf(n).w, h: sizeOf(n).h }]));
      const init = new Map(children.map((n) => [n.id, snap.get(n.id) ?? { x: 0, y: 0 }]));
      const und = new Map([...cardW.und].filter(([k]) => { const [a, b] = k.split("|"); return ids.has(a) && ids.has(b); }));
      const external = new Map(children.map((n) => [n.id, ext(n.id).filter((p) => p)]));
      const P = forceOrder([...ids], sizes, init, und, external, 120, cfg.seed);
      const byX = [...ids].sort((a, b) => P.get(a)!.x - P.get(b)!.x || line.get(a)! - line.get(b)!);
      const per = Math.ceil(byX.length / pc.count);
      const cols: GraphNode[][] = [];
      for (let i = 0; i < byX.length; i += per) cols.push(byX.slice(i, i + per).sort((a, b) => P.get(a)!.y - P.get(b)!.y).map((id) => ctx.byId.get(id)!));
      return placeCardColumns(src, () => cols, sizeOf);
    };
    // [order 2] file groups and sub-folders inside each folder
    const folderItems: Orders["folderItems"] = (folder, items) => {
      if (items.length < 2) return items;
      const unitOf = (n: string) => itemIn(ctx, folder, n, folderKeyOfFile);
      const w = unitWeights(ctx, unitOf, cfg.weights);
      const keyOf = (it: FolderItem) => `${it.kind}:${it.key}`;
      const units = items.map(keyOf);
      const own = new Map(units.map((u) => [u, itemCenter(u) ?? { x: 0, y: 0 }]));
      const extW = new Map<string, Array<{ x: number; y: number; w: number }>>();
      for (const p of ctx.pairs) {
        const ua = unitOf(p.a), ub = unitOf(p.b);
        if ((ua && ub) || (!ua && !ub)) continue;
        const inside = (ua ?? ub)!, other = ua ? p.b : p.a;
        const c = snap.get(other); if (!c) continue;
        (extW.get(inside) ?? extW.set(inside, []).get(inside)!).push({ ...c, w: cfg.weights.weights[p.kind] ?? 0 });
      }
      const pitch = Math.max(...items.map((i) => i.height)) + CANVAS_LAYOUT.local.gapY;
      let ord: string[];
      if (cfg.id === "layered") ord = layeredOrder(units, w.und, w.dir, (u) => units.indexOf(u));
      else if (cfg.id === "force") {
        const sizes = new Map(items.map((i) => [keyOf(i), { w: i.width, h: i.height }]));
        const P = forceOrder(units, sizes, own, w.und, extW, 150, cfg.seed);
        ord = rowMajor(units, P, pitch);
      } else {
        ord = [...units].sort((a, b) => bary([...partnersOf(a, w.und, (v) => own.get(v)), ...(extW.get(a) ?? [])], own.get(a)!, pitch) - bary([...partnersOf(b, w.und, (v) => own.get(v)), ...(extW.get(b) ?? [])], own.get(b)!, pitch) || units.indexOf(a) - units.indexOf(b));
        if (cfg.swap && ord.length <= 40) ord = greedySwap(ord, items, w.und, extW, folder, profile);
      }
      const byKey = new Map(items.map((i) => [keyOf(i), i]));
      return ord.map((u) => byKey.get(u)!);
    };
    // [order 3] top-level folders
    const tops: Orders["tops"] = (paths) => {
      if (paths.length < 2) return paths;
      const unitOf = (n: string) => { const f = ctx.fileOf(n); if (!f) return null; const c = ctx.folderChain(f); const t = c.find((p) => paths.includes(p)); return t ? `folder:${t}` : null; };
      const w = unitWeights(ctx, unitOf, cfg.weights);
      const units = paths.map((p) => `folder:${p}`);
      const own = new Map(units.map((u) => [u, snap.get(u) ?? { x: 0, y: 0 }]));
      const ord = cfg.id === "layered" ? layeredOrder(units, w.und, w.dir, (u) => units.indexOf(u))
        : [...units].sort((a, b) => bary(partnersOf(a, w.und, (v) => own.get(v)), own.get(a)!, 600) - bary(partnersOf(b, w.und, (v) => own.get(v)), own.get(b)!, 600) || units.indexOf(a) - units.indexOf(b));
      return ord.map((u) => u.slice(7));
    };
    orders = { cards, folderItems, tops };
    centers = boxCenters(canvasLayoutBoxes(g, layoutWith(g, files, foldersC, root, profile, orders)));
    trace.push({ iteration: it, centers });
    // layered is a fixed point after one pass (no positional feedback inside); stop early
    if (cfg.id === "layered") break;
  }
  // freeze the final orders (no further feedback)
  const frozen = freezeOrders(g, files, foldersC, root, profile, orders);
  return { orders: frozen, trace };
}

function keyY(partners: Array<{ x: number; y: number; w: number }>, own?: { x: number; y: number }) {
  let sw = 0, sy = 0; for (const p of partners) { sw += p.w; sy += p.y * p.w; }
  return sw ? sy / sw : (own?.y ?? 0);
}

function layersOf(order: string[], dir: Map<string, number>, ids: Set<string>) {
  const layer = new Map<string, number>(); const pos = new Map(order.map((u, i) => [u, i]));
  for (const u of order) { let m = 0; for (const [k] of dir) { const [a, b] = k.split(">"); if (b === u && ids.has(a) && pos.get(a)! < pos.get(u)! && layer.has(a)) m = Math.max(m, layer.get(a)! + 1); } layer.set(u, m); }
  return layer;
}

function splitColumns(ns: GraphNode[], layerOf: Map<string, number>, cap: number, sizeOf: (n: GraphNode) => { w: number; h: number }) {
  const layers: GraphNode[][] = [];
  for (const n of ns) (layers[layerOf.get(n.id) ?? 0] ??= []).push(n);
  const dense = layers.filter(Boolean);
  // keep the product's column count: merge or split layers into `cap` columns, in layer order
  const flat = dense.flat();
  const per = Math.max(1, Math.ceil(flat.length / Math.max(cap, 1)));
  if (dense.length === cap) return dense;
  const cols: GraphNode[][] = [];
  for (let i = 0; i < flat.length; i += per) cols.push(flat.slice(i, i + per));
  void sizeOf;
  return cols;
}

/** Greedy adjacent swaps of folder items, accepted when the weighted distance of related items shrinks. */
function greedySwap(order: string[], items: FolderItem[], und: Map<string, number>, ext: Map<string, Array<{ x: number; y: number; w: number }>>, folder: string, profile: LayoutProfile) {
  const L = CANVAS_LAYOUT;
  const byKey = new Map(items.map((i) => [`${i.kind}:${i.key}`, i]));
  const pack = (ord: string[]) => {
    const its = ord.map((k) => byKey.get(k)!);
    const rowWidth = chooseRowWidth(its, L.local.gapX, L.local.gapY, folderTargetAspect(profile));
    const P = new Map<string, { x: number; y: number }>(); let cx = 0, cy = 0, rowH = 0;
    for (const it of its) { if (cx > 0 && cx + it.width > rowWidth) { cx = 0; cy += rowH + L.local.gapY; rowH = 0; } P.set(`${it.kind}:${it.key}`, { x: cx + it.width / 2, y: cy + it.height / 2 }); cx += it.width + L.local.gapX; rowH = Math.max(rowH, it.height); }
    return P;
  };
  const cost = (P: Map<string, { x: number; y: number }>) => {
    let c = 0;
    for (const [k, w] of und) { const [a, b] = k.split("|"); const pa = P.get(a), pb = P.get(b); if (pa && pb) c += w * (Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y)); }
    return c;
  };
  void ext; void folder;
  let ord = [...order]; let best = cost(pack(ord));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i + 1 < ord.length; i++) {
      const t = [...ord]; [t[i], t[i + 1]] = [t[i + 1], t[i]];
      const c = cost(pack(t)); if (c < best - 1e-9) { best = c; ord = t; }
    }
  }
  return ord;
}

/** Evaluate the orders once with the final centres, and return plain (stateless) orders for packing. */
function freezeOrders(g: GraphPayload, files: ReadonlySet<string>, foldersC: ReadonlySet<string>, root: string, profile: LayoutProfile, orders: Orders): Orders {
  const cards = new Map<string, ReturnType<NonNullable<Orders["cards"]>>>();
  const items = new Map<string, FolderItem[]>();
  let topOrder: string[] | null = null;
  layoutWith(g, files, foldersC, root, profile, {
    cards: orders.cards ? (f, c, s, t) => { const r = orders.cards!(f, c, s, t); cards.set(f, r); return r; } : undefined,
    folderItems: orders.folderItems ? (fp, its) => { const r = orders.folderItems!(fp, its); items.set(fp, r); return r; } : undefined,
    tops: orders.tops ? (p) => { const r = orders.tops!(p); topOrder = r; return r; } : undefined,
  });
  return {
    cards: (f, c, s, t) => cards.get(f) ?? layoutChildrenAdaptive(c, g, s, t),
    folderItems: (fp, its) => { const o = items.get(fp); if (!o) return its; const pos = new Map(o.map((i, k) => [`${i.kind}:${i.key}`, k])); return [...its].sort((a, b) => (pos.get(`${a.kind}:${a.key}`) ?? 1e9) - (pos.get(`${b.kind}:${b.key}`) ?? 1e9)); },
    tops: (p) => { if (!topOrder) return p; const pos = new Map(topOrder.map((x, k) => [x, k])); return [...p].sort((a, b) => (pos.get(a) ?? 1e9) - (pos.get(b) ?? 1e9) || a.localeCompare(b)); },
  };
}

export function fileNodeId(g: GraphPayload, file: string) { return g.nodes.find((n) => n.kind === "file" && n.file === file)?.id ?? `file:${file}`; }
export function boxCenters(boxes: Map<string, LayoutBox>): Centers { const m: Centers = new Map(); for (const [id, b] of boxes) m.set(id, { x: b.x + b.w / 2, y: b.y + b.h / 2 }); return m; }

// ---------------------------------------------------------------------------------------------------------------
// 4. Headless anchors, ports and routes (the P18-B rules of toReactFlowEdges / handleAnchor, from the size spec)
// ---------------------------------------------------------------------------------------------------------------

/** Member row insets measured in P18-A (world px): rows start 42 px from the card's left, end 13 px from its right. */
const ROW_LEFT = 42, ROW_RIGHT = 13, HANDLE = 4, CARD_GAP_LEFT = 14;
const GROUP_HEADER_W = 220, GROUP_HEADER_H = 46;

export type Drawn = { id: string; source: string; target: string; kind: Kind; sourceHandle: string; targetHandle: string; members: string[]; cmds: Cmd[] };

/** P18-C3C Phase 3: `twoCol` = class cards drawn with two member columns (declaration order: left column top-down, then
 * right); a left-column row's relations use its LEFT border, a right-column row's its RIGHT border (in and out). */
/** P18-C3D: per-node control port orientation (cards, class headers, groups) and per-member row orientation. Absent =
 * the product policy (control in LEFT / out RIGHT; rows in LEFT / out RIGHT). Dataflow-only, module and same-card
 * handles are never re-oriented. */
export type Orientation = { node: ReadonlyMap<string, { in: Side; out: Side }>; member: ReadonlyMap<string, { in: "left" | "right"; out: "left" | "right" }> };
export function drawnRoutes(graph: GraphPayload, boxes: Map<string, LayoutBox>, files: ReadonlySet<string>, foldersC: ReadonlySet<string>, root: string, twoCol?: ReadonlySet<string>, orient?: Orientation): Drawn[] {
  const proj = projectEdges(graph, files, foldersC, root);
  const rows = new Map<string, { card: string; index: number }>();
  const childCount = new Map<string, number>();
  const ids = new Set(graph.nodes.map((n) => n.id));
  for (const n of graph.nodes) if (n.parentId && ids.has(n.parentId)) { const i = childCount.get(n.parentId) ?? 0; rows.set(n.id, { card: n.parentId, index: i }); childCount.set(n.parentId, i + 1); }
  const hasRows = (id: string) => (childCount.get(id) ?? 0) > 0;
  const ends = proj.drawn.map((e) => {
    const isDf = e.kind === "dataflow";
    const sameCard = e.source === e.target;
    const sHandle = e.sourceHandleId ?? (sameCard || !isDf || hasRows(e.source) ? "out-control" : "out-dataflow");
    const tHandle = sameCard ? (e.targetHandleId?.startsWith("in-child-") ? `in-child-right-${e.targetHandleId.slice(9)}` : "in-control-right") : (e.targetHandleId ?? (isDf && !hasRows(e.target) ? "in-dataflow" : "in-control"));
    return { e, sHandle, tHandle, sameCard };
  });
  const point = (nodeId: string, handle: string): (RouteEnd & { member: boolean }) | null => {
    const b = boxes.get(nodeId); if (!b) return null;
    const m = handle.match(/^(in|out)-child-(right-)?(.+)$/);
    if (m) {
      const r = rows.get(m[3]); if (!r) return null;
      if (twoCol?.has(nodeId)) {
        const half = Math.ceil((childCount.get(nodeId) ?? 0) / 2), col = r.index < half ? 0 : 1, ri = col ? r.index - half : r.index;
        const y2 = b.y + CLASS_ROWS.firstTop + ri * CLASS_ROWS.pitch + CLASS_ROWS.rowHeight / 2;
        return { x: col ? b.x + b.w - ROW_RIGHT + HANDLE : b.x + ROW_LEFT - HANDLE, y: y2, pos: col ? "right" : "left", member: true };
      }
      const y = b.y + CLASS_ROWS.firstTop + r.index * CLASS_ROWS.pitch + CLASS_ROWS.rowHeight / 2;
      const mo = !m[2] ? orient?.member.get(m[3]) : undefined;
      const right = mo ? (m[1] === "out" ? mo.out : mo.in) === "right" : m[1] === "out" || Boolean(m[2]);
      return { x: right ? b.x + b.w - ROW_RIGHT + HANDLE : b.x + ROW_LEFT - HANDLE, y, pos: right ? "right" : "left", member: true };
    }
    const isGroup = b.kind === "fileGroup" || b.kind === "folderGroup";
    const headerMid = b.y + GROUP_HEADER_H * 0.04;
    if (handle === "out-module") return { x: b.x + b.w / 2 + GROUP_HEADER_W / 2, y: headerMid, pos: "right", member: false };
    if (handle === "out-module-dataflow") return { x: b.x + b.w / 2, y: b.y + GROUP_HEADER_H * 0.54, pos: "bottom", member: false };
    const cy = isGroup ? headerMid : hasRows(nodeId) ? b.y + CLASS_HEADER_ANCHOR_Y : b.y + b.h / 2;
    const no = orient?.node.get(nodeId);
    if (no && (handle === "in-control" || handle === "out-control")) {
      const side = handle === "in-control" ? no.in : no.out;
      if (side === "left") return { x: b.x - HANDLE, y: cy, pos: "left", member: false };
      if (side === "right") return { x: b.x + b.w + HANDLE, y: cy, pos: "right", member: false };
      if (side === "top") return { x: b.x + b.w / 2, y: b.y - HANDLE, pos: "top", member: false };
      return { x: b.x + b.w / 2, y: b.y + b.h + HANDLE, pos: "bottom", member: false };
    }
    if (handle === "in-control") return { x: b.x - HANDLE, y: cy, pos: "left", member: false };
    if (handle === "out-control" || handle === "in-control-right") return { x: b.x + b.w + HANDLE, y: cy, pos: "right", member: false };
    if (handle === "in-dataflow") return { x: b.x + b.w / 2, y: b.y - HANDLE, pos: "top", member: false };
    return { x: b.x + b.w / 2, y: b.y + b.h + HANDLE, pos: "bottom", member: false };
  };
  // ports (toReactFlowEdges rules): ends on one segment ordered by the other end's y, then id
  const sideOf = (h: string) => { const m = h.match(/^(in|out)-child-(right-)?(.+)$/); if (m) return `row:${m[3]}:${m[1] === "out" || m[2] ? "right" : "left"}`; if (h === "out-control" || h === "in-control-right") return "card:right"; if (h === "in-control") return "card:left"; return null; };
  const seg = new Map<string, Array<{ i: number; end: "s" | "t"; key: number; id: string }>>();
  ends.forEach(({ e, sHandle, tHandle }, i) => {
    for (const [end, node, h, other, oh] of [["s", e.source, sHandle, e.target, tHandle], ["t", e.target, tHandle, e.source, sHandle]] as const) {
      let s = sideOf(h);
      // P18-C3D: a re-oriented control port groups by the side it is now on; dataflow ends on that side join it
      if (orient && (orient.node.has(node) || /^(in|out)-child-(?!right-)/.test(h))) { const pp = point(node, h); if (pp && (s || orient.node.has(node))) s = s?.startsWith("row:") ? s.replace(/:(left|right)$/, `:${pp.pos}`) : `card:${pp.pos}`; }
      else if (orient?.node.has(node) && (h === "in-dataflow" || h === "out-dataflow")) { const no = orient.node.get(node)!; const pp = point(node, h); if (pp && (no.in === pp.pos || no.out === pp.pos)) s = `card:${pp.pos}`; }
      if (!s) continue;
      if (twoCol?.has(node) && s.startsWith("row:")) { const pp = point(node, h); if (pp) s = s.replace(/:(left|right)$/, `:${pp.pos}`); }
      const k = `${node}|${s}`; (seg.get(k) ?? seg.set(k, []).get(k)!).push({ i, end, key: point(other, oh)?.y ?? 0, id: e.id });
    }
  });
  const dy = ends.map(() => ({ s: 0, t: 0 }));
  for (const l of seg.values()) { l.sort((a, b) => a.key - b.key || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.end < b.end ? -1 : 1)); l.forEach((x, k) => { dy[x.i][x.end] = portOffset(k, l.length); }); }
  const lane = new Map<number, number>();
  const byCard = new Map<string, number[]>();
  ends.forEach(({ e, sameCard }, i) => { if (sameCard) (byCard.get(e.source) ?? byCard.set(e.source, []).get(e.source)!).push(i); });
  for (const idx of byCard.values()) idx.sort((a, b) => Math.abs((point(ends[a].e.source, ends[a].sHandle)?.y ?? 0) - (point(ends[a].e.target, ends[a].tHandle)?.y ?? 0)) - Math.abs((point(ends[b].e.source, ends[b].sHandle)?.y ?? 0) - (point(ends[b].e.target, ends[b].tHandle)?.y ?? 0)) || (ends[a].e.id < ends[b].e.id ? -1 : 1)).forEach((i, k) => lane.set(i, k));
  const out: Drawn[] = [];
  ends.forEach(({ e, sHandle, tHandle, sameCard }, i) => {
    const s = point(e.source, sHandle), t = point(e.target, tHandle); if (!s || !t) return;
    const sb = boxes.get(e.source)!, tb = boxes.get(e.target)!;
    const se: RouteEnd = { x: s.x, y: s.y, pos: s.pos as Side, dy: dy[i].s || undefined, exitX: !sameCard && s.member ? exitXFor(sb.x, sb.w, s.pos as Side) : undefined };
    const te: RouteEnd = { x: t.x, y: t.y, pos: t.pos as Side, dy: dy[i].t || undefined, exitX: !sameCard && t.member ? exitXFor(tb.x, tb.w, t.pos as Side) : undefined };
    let r = routeEdgeCommands(se, te, { kind: e.kind === "dataflow" ? "smoothstep" : "bezier", lane: 0, sameCardX: lane.has(i) ? sameCardXFor(sb.x, sb.w, lane.get(i)!) : undefined });
    if (sameCard && twoCol?.has(e.source) && (s.pos === "left" || t.pos === "left")) {
      const L = lane.get(i) ?? 0;
      if (s.pos === "left" && t.pos === "left") {
        // mirrored bracket on the left border
        const m2 = routeEdgeCommands({ ...se, x: -se.x, pos: "right" }, { ...te, x: -te.x, pos: "right" }, { kind: "bezier", lane: 0, sameCardX: -(sb.x - CARD_GAP_LEFT - L * 10) });
        r = { ...m2, cmds: m2.cmds.map((c) => ({ c: c.c, p: c.p.map((v, k) => (k % 2 === 0 ? -v : v)) })) as Cmd[] };
      } else {
        // across the columns: out of the left border, over the card top, into the right border (never through rows)
        const a = s.pos === "left" ? s : t, c = s.pos === "left" ? t : s, top = sb.y - 14 - L * 10, xl = sb.x - CARD_GAP_LEFT - L * 10, xr = sb.x + sb.w + CARD_GAP_LEFT + L * 10;
        const poly = [{ x: a.x, y: a.y }, { x: xl, y: a.y }, { x: xl, y: top }, { x: xr, y: top }, { x: xr, y: c.y }, { x: c.x, y: c.y }];
        const pts = s.pos === "left" ? poly : poly.reverse();
        r = { ...r, cmds: [{ c: "M", p: [pts[0].x, pts[0].y] }, ...pts.slice(1).map((p) => ({ c: "L", p: [p.x, p.y] }))] as Cmd[] };
      }
    }
    out.push({ id: e.id, source: e.source, target: e.target, kind: e.kind, sourceHandle: sHandle, targetHandle: tHandle, members: e.members.map((m) => m.id), cmds: r.cmds });
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// 5. Metrics (each reported on its own; never summed across units)
// ---------------------------------------------------------------------------------------------------------------

export type LayoutMetrics = {
  edges: number; members: number; crossings: number; totalLength: number; meanLength: number; medianLength: number; p95Length: number;
  intersectingEdges: number; intersections: number; overlapLength: number; bends: number;
  nodeOverlaps: number; groupOverlaps: number; bboxArea: number; aspect: number; aspectMiss: number; minGap: number;
};

export function obstaclesOf(boxes: Map<string, LayoutBox>, graph: GraphPayload): Obstacle[] {
  const ids = new Set(graph.nodes.map((n) => n.id));
  const rowsOf = new Map<string, number>();
  for (const n of graph.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
  const out: Obstacle[] = [];
  for (const [id, b] of boxes) {
    if (b.kind === "code") {
      out.push({ id, box: { x: b.x, y: b.y, w: b.w, h: b.h } });
      for (let i = 0; i < (rowsOf.get(id) ?? 0); i++) out.push({ id: `row:${id}:${i}`, owner: id, box: { x: b.x + ROW_LEFT, y: b.y + CLASS_ROWS.firstTop + i * CLASS_ROWS.pitch, w: b.w - ROW_LEFT - ROW_RIGHT, h: CLASS_ROWS.rowHeight } });
    } else {
      out.push({ id: `header:${id}`, owner: id, box: { x: b.x + b.w / 2 - GROUP_HEADER_W / 2, y: b.y - GROUP_HEADER_H * 0.46, w: GROUP_HEADER_W, h: GROUP_HEADER_H } });
    }
  }
  return out;
}

export function layoutMetrics(graph: GraphPayload, boxes: Map<string, LayoutBox>, routes: Drawn[], targetAspect: number): LayoutMetrics {
  const m = measureGeometry(routes.map((r): MetricEdge => ({ id: r.id, cmds: r.cmds, ends: [r.source, r.target] })), obstaclesOf(boxes, graph));
  const lens = m.perEdge.map((e) => e.length).sort((a, b) => a - b);
  const q = (f: number) => (lens.length ? lens[Math.min(lens.length - 1, Math.floor(f * lens.length))] : 0);
  const all = [...boxes.values()];
  const over = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let nodeOverlaps = 0, groupOverlaps = 0, minGap = Infinity;
  const codes = all.filter((b) => b.kind === "code");
  for (let i = 0; i < codes.length; i++) for (let j = i + 1; j < codes.length; j++) {
    if (over(codes[i], codes[j])) nodeOverlaps++;
    if (codes[i].parent === codes[j].parent) {
      const gx = Math.max(0, Math.max(codes[i].x, codes[j].x) - Math.min(codes[i].x + codes[i].w, codes[j].x + codes[j].w));
      const gy = Math.max(0, Math.max(codes[i].y, codes[j].y) - Math.min(codes[i].y + codes[i].h, codes[j].y + codes[j].h));
      minGap = Math.min(minGap, Math.max(gx, gy));
    }
  }
  const groupsList = all.filter((b) => b.kind !== "code");
  for (let i = 0; i < groupsList.length; i++) for (let j = i + 1; j < groupsList.length; j++) {
    const a = groupsList[i], b = groupsList[j];
    if (a.parent === b.parent && over(a, b)) groupOverlaps++;
  }
  const x0 = Math.min(...all.map((b) => b.x)), y0 = Math.min(...all.map((b) => b.y)), x1 = Math.max(...all.map((b) => b.x + b.w)), y1 = Math.max(...all.map((b) => b.y + b.h));
  const aspect = (x1 - x0) / Math.max(1, y1 - y0);
  return {
    edges: routes.length, members: routes.reduce((s, r) => s + r.members.length, 0), crossings: m.crossings, totalLength: m.totalLength,
    meanLength: lens.length ? m.totalLength / lens.length : 0, medianLength: q(0.5), p95Length: q(0.95),
    intersectingEdges: m.intersectingEdges, intersections: m.intersections, overlapLength: m.overlapLength, bends: m.bends,
    nodeOverlaps, groupOverlaps, bboxArea: (x1 - x0) * (y1 - y0), aspect, aspectMiss: Math.abs(Math.log(aspect / targetAspect)), minGap: Number.isFinite(minGap) ? minGap : 0,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 6. One run
// ---------------------------------------------------------------------------------------------------------------

export type RunResult = {
  candidate: CandidateConfig; level: Level; boxes: Map<string, LayoutBox>; routes: Drawn[]; metrics: LayoutMetrics; layoutMs: number;
  trace: Array<{ iteration: number; centers: Centers }>; relationIds: string[];
};

export function prepareGraph(raw: GraphPayload) { return resolveExternalDuplicates(raw).graph ?? raw; }

export function groupState(graph: GraphPayload, level: Level, root: string) {
  const files = [...new Set(graph.nodes.map((n) => normalizePath(n.file)))];
  const s = levelGroupState(level === "symbol" ? "symbol" : level, files, { files: new Set(), folders: new Set() }, { files: new Set(), folders: new Set() }, root);
  return { files: new Set(s.files), folders: new Set(s.folders) };
}

export function run(graph: GraphPayload, root: string, cfg: CandidateConfig, level: Level, profile: LayoutProfile, fixedOrders?: Orders): RunResult {
  const ctx = makeCtx(graph, root);
  const st = groupState(graph, level, root);
  const t0 = performance.now();
  const { orders, trace } = fixedOrders ? { orders: fixedOrders, trace: [] } : candidateOrders(ctx, cfg, profile, st.files, st.folders);
  const layout = layoutWith(graph, st.files, st.folders, root, profile, orders);
  const layoutMs = performance.now() - t0;
  const boxes = canvasLayoutBoxes(graph, layout);
  const routes = drawnRoutes(graph, boxes, st.files, st.folders, root);
  return { candidate: cfg, level, boxes, routes, metrics: layoutMetrics(graph, boxes, routes, profile.aspect), layoutMs, trace, relationIds: routes.flatMap((r) => r.members).sort() };
}

export const WEIGHT_PRESETS: Record<string, WeightOptions> = {
  uniform: { weights: UNIFORM, multiplicity: "log", degreeNormalize: false },
  calls: { weights: { calls: 3, constructs: 2, dataflow: 0.5, updates: 1, references: 0.5 }, multiplicity: "log", degreeNormalize: false },
  dataflow: { weights: { calls: 0.5, constructs: 0.5, dataflow: 3, updates: 1, references: 0.5 }, multiplicity: "log", degreeNormalize: false },
  balanced: { weights: { calls: 2, constructs: 1.5, dataflow: 1.5, updates: 1, references: 0.75 }, multiplicity: "log", degreeNormalize: false },
  degreeNorm: { weights: { calls: 2, constructs: 1.5, dataflow: 1.5, updates: 1, references: 0.75 }, multiplicity: "log", degreeNormalize: true },
  rawSum: { weights: UNIFORM, multiplicity: "sum", degreeNormalize: false },
};
