/**
 * P18-C2A2: direct-coordinate compound layouts on the same pipeline as P18-C2A.
 *
 *   C0 boxes (product layout) → hierarchy tree (real folder / file / card ownership, real sizes) →
 *   DESIRED CENTRES from a candidate (own force sim, real fCoSE, real ELK Layered) →
 *   compose(): per container, deepest first: legalize (no overlap, product minimum gaps) → children relative to the
 *   container origin + header / padding → container size → top-down absolute boxes →
 *   P18-B anchors / P18-C1 canonical routes / measureGeometry (lab.ts, unchanged).
 *
 * Hard constraints are enforced by construction (containment, ownership, sizes, member rows inside their card) and
 * checked again on every result (`hardCheck`). No relation is dropped: routes come from the full projection.
 */
import type { GraphPayload } from "../../../../src/shared/protocol";
import { canvasLayoutBoxes, type LayoutProfile } from "../../../../src/shared/canvasLayout";
import { normalizePath } from "../../../../src/shared/semanticProjection";
import type { LayoutBox } from "../../../../src/shared/layoutTransition";
import {
  WEIGHT_PRESETS, candidateOrders, drawnRoutes, forceOrder, groupState, layoutMetrics, layoutWith, makeCtx, unitWeights,
  type CandidateConfig, type Ctx, type Drawn, type LayoutMetrics, type Level, type Orders, type WeightOptions,
} from "./lab";

export type Pt = { x: number; y: number };
export type Size = { w: number; h: number };
const ROOT = "__root";

// ---------------------------------------------------------------------------------------------------------------
// 1. Hierarchy tree from the product boxes
// ---------------------------------------------------------------------------------------------------------------

export type Tree = {
  boxes0: Map<string, LayoutBox>;
  children: Map<string, string[]>; // container id (or ROOT) → child box ids (in C0 order)
  parent: Map<string, string>; // box id → container id (or ROOT)
  kind: Map<string, string>;
  leafSize: Map<string, Size>;
  containersDeepestFirst: string[]; // ROOT last
  depth: Map<string, number>;
};

export function treeOf(boxes0: Map<string, LayoutBox>): Tree {
  const children = new Map<string, string[]>([[ROOT, []]]);
  const parent = new Map<string, string>();
  const kind = new Map<string, string>();
  for (const [id, b] of boxes0) { const p = b.parent ?? ROOT; parent.set(id, p); kind.set(id, b.kind); (children.get(p) ?? children.set(p, []).get(p)!).push(id); }
  const depth = new Map<string, number>();
  const d = (id: string): number => { if (id === ROOT) return 0; const k = depth.get(id); if (k !== undefined) return k; const v = d(parent.get(id)!) + 1; depth.set(id, v); return v; };
  for (const id of boxes0.keys()) d(id);
  const leafSize = new Map<string, Size>();
  for (const [id, b] of boxes0) if (!children.has(id)) leafSize.set(id, { w: b.w, h: b.h });
  const containers = [...children.keys()].filter((c) => c !== ROOT).sort((a, b) => depth.get(b)! - depth.get(a)! || (a < b ? -1 : 1));
  return { boxes0, children, parent, kind, leafSize, containersDeepestFirst: [...containers, ROOT], depth };
}

/** Product spacing and padding per container kind (CANVAS_LAYOUT / CODE_CARD values). */
export function spacingOf(kind: string | undefined) {
  if (kind === "fileGroup") return { gx: 80, gy: 32, l: 28, r: 28, t: 96 + 28, b: 28, minW: 28 * 2 + 340, minH: 96 + 28 * 2 + 190 };
  if (kind === "folderGroup") return { gx: 170, gy: 180, l: 34, r: 34, t: 88 + 34, b: 34, minW: 420, minH: 188 };
  return { gx: 220, gy: 220, l: 0, r: 0, t: 0, b: 0, minW: 0, minH: 0 };
}

/** The visible box a graph node is drawn in (member → card, hidden card → file group, hidden file → folder). */
export function visibleOf(graph: GraphPayload, boxes: Map<string, LayoutBox>) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const fileId = new Map<string, string>();
  for (const n of graph.nodes) if (n.kind === "file" && !fileId.has(n.file)) fileId.set(n.file, n.id);
  const cache = new Map<string, string | null>();
  return (id: string): string | null => {
    if (cache.has(id)) return cache.get(id)!;
    let r: string | null = null;
    let n = byId.get(id);
    for (let g = 0; n && g < 10 && !r; g++) { if (boxes.has(n.id)) r = n.id; else n = n.parentId ? byId.get(n.parentId) : undefined; }
    const node = byId.get(id);
    if (!r && node) {
      const fid = fileId.get(node.file) ?? `file:${node.file}`;
      if (boxes.has(fid)) r = fid;
      else {
        // deepest folder box on the file's chain
        let best: string | null = null, bestDepth = -1;
        for (const [bid, b] of boxes) if (b.kind === "folderGroup") { const p = bid.slice(7); if (normalizePath(node.file).startsWith(p.endsWith("/") ? p : `${p}/`) && p.length > bestDepth) { best = bid; bestDepth = p.length; } }
        r = best;
      }
    }
    cache.set(id, r);
    return r;
  };
}

/** Child of `container` on the ancestor chain of box `v` (or null if v is outside the container). */
function unitIn(tree: Tree, container: string, v: string): string | null {
  let cur: string | undefined = v;
  for (let g = 0; cur && g < 64; g++) { const p = tree.parent.get(cur); if (p === container) return cur; if (!p || p === ROOT) return container === ROOT ? cur : null; cur = p; }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Legalization and composition (shared by every coordinate candidate)
// ---------------------------------------------------------------------------------------------------------------

/** Remove overlaps of boxes (inflated by half the gap on each side) with small, deterministic moves. */
export function legalize(ids: string[], desired: Map<string, Pt>, size: Map<string, Size>, gx: number, gy: number): Map<string, Pt> {
  const P = new Map(ids.map((id) => [id, { ...(desired.get(id) ?? { x: 0, y: 0 }) }]));
  const conflict = (a: string, b: string) => {
    const pa = P.get(a)!, pb = P.get(b)!, sa = size.get(a)!, sb = size.get(b)!;
    const ox = (sa.w + sb.w) / 2 + gx - Math.abs(pa.x - pb.x), oy = (sa.h + sb.h) / 2 + gy - Math.abs(pa.y - pb.y);
    return ox > 0.01 && oy > 0.01 ? { ox, oy } : null;
  };
  const order = [...ids].sort((a, b) => (a < b ? -1 : 1));
  for (let it = 0; it < 80; it++) {
    let moved = false;
    for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
      const a = order[i], b = order[j]; const c = conflict(a, b); if (!c) continue;
      moved = true;
      const pa = P.get(a)!, pb = P.get(b)!;
      if (c.ox / (size.get(a)!.w + size.get(b)!.w) <= c.oy / (size.get(a)!.h + size.get(b)!.h)) { const s = pa.x < pb.x || (pa.x === pb.x && a < b) ? -1 : 1; pa.x += (s * c.ox) / 2; pb.x -= (s * c.ox) / 2; }
      else { const s = pa.y < pb.y || (pa.y === pb.y && a < b) ? -1 : 1; pa.y += (s * c.oy) / 2; pb.y -= (s * c.oy) / 2; }
    }
    if (!moved) return P;
  }
  // guarantee: place in (y, x) order; move a box down below anything it still conflicts with
  const placed: string[] = [];
  for (const id of [...ids].sort((a, b) => P.get(a)!.y - P.get(b)!.y || P.get(a)!.x - P.get(b)!.x || (a < b ? -1 : 1))) {
    for (let g = 0; g < placed.length + 1; g++) {
      const hit = placed.filter((o) => conflict(id, o));
      if (!hit.length) break;
      const p = P.get(id)!, s = size.get(id)!;
      p.y = Math.max(...hit.map((o) => P.get(o)!.y + size.get(o)!.h / 2)) + gy + s.h / 2 + 0.02;
    }
    placed.push(id);
  }
  return P;
}

export type Composed = { boxes: Map<string, LayoutBox>; rel: Map<string, Map<string, Pt>>; size: Map<string, Size>; legalMoves: number };

/**
 * Bottom-up: legalize each container's children around their desired centres, then size the container
 * (children extent + product padding / header, product minimum size). Top-down: absolute boxes.
 * `legalizeRoot` false keeps the top-level boxes at their desired centres (stage S3).
 */
export function compose(tree: Tree, desired: Map<string, Pt>, opts: { legalizeRoot?: boolean } = {}): Composed {
  const size = new Map<string, Size>(tree.leafSize);
  const rel = new Map<string, Map<string, Pt>>();
  let legalMoves = 0;
  for (const c of tree.containersDeepestFirst) {
    const kids = tree.children.get(c)!;
    const sp = spacingOf(tree.kind.get(c));
    const want = new Map(kids.map((k) => [k, desired.get(k) ?? center(tree.boxes0.get(k)!)]));
    const Q = c === ROOT && opts.legalizeRoot === false ? want : legalize(kids, want, size, sp.gx, sp.gy);
    for (const k of kids) legalMoves += Math.hypot(Q.get(k)!.x - want.get(k)!.x, Q.get(k)!.y - want.get(k)!.y);
    const x0 = Math.min(...kids.map((k) => Q.get(k)!.x - size.get(k)!.w / 2)), y0 = Math.min(...kids.map((k) => Q.get(k)!.y - size.get(k)!.h / 2));
    const x1 = Math.max(...kids.map((k) => Q.get(k)!.x + size.get(k)!.w / 2)), y1 = Math.max(...kids.map((k) => Q.get(k)!.y + size.get(k)!.h / 2));
    const r = new Map<string, Pt>();
    if (c === ROOT) for (const k of kids) r.set(k, { x: Q.get(k)!.x - x0, y: Q.get(k)!.y - y0 });
    else for (const k of kids) r.set(k, { x: Q.get(k)!.x - x0 + sp.l, y: Q.get(k)!.y - y0 + sp.t });
    rel.set(c, r);
    if (c !== ROOT) size.set(c, { w: Math.max(sp.minW, x1 - x0 + sp.l + sp.r), h: Math.max(sp.minH, y1 - y0 + sp.t + sp.b) });
  }
  const boxes = new Map<string, LayoutBox>();
  const place = (c: string, ox: number, oy: number) => {
    for (const k of tree.children.get(c) ?? []) {
      const p = rel.get(c)!.get(k)!, s = size.get(k)!;
      const b0 = tree.boxes0.get(k)!;
      const bx = { id: k, parent: b0.parent, kind: b0.kind, x: ox + p.x - s.w / 2, y: oy + p.y - s.h / 2, w: s.w, h: s.h };
      boxes.set(k, bx);
      if (tree.children.has(k)) place(k, bx.x, bx.y);
    }
  };
  place(ROOT, 0, 0);
  // keep the product's map order (box insertion order matters to nothing but makes diffs readable)
  const ordered = new Map<string, LayoutBox>();
  for (const id of tree.boxes0.keys()) if (boxes.has(id)) ordered.set(id, boxes.get(id)!);
  return { boxes: ordered, rel, size, legalMoves };
}

const center = (b: { x: number; y: number; w: number; h: number }): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/**
 * Compaction (stage S5, recorded separately): per container, pull the children's centres toward their centroid by
 * factor f (keeps directions, i.e. the relative arrangement), then legalize again; `rounds` times. Fixes the area
 * blow-up of free coordinates without a new layout model. Applied identically to every coordinate candidate.
 */
export function compactDesired(tree: Tree, desired: Map<string, Pt>, f = 0.5, rounds = 3): Map<string, Pt> {
  let cur = new Map(desired);
  for (let r = 0; r < rounds; r++) {
    const shrunk = new Map(cur);
    for (const c of tree.containersDeepestFirst) {
      const kids = tree.children.get(c)!; if (kids.length < 2) continue;
      const pts = kids.map((k) => cur.get(k) ?? center(tree.boxes0.get(k)!));
      const m = { x: pts.reduce((s2, p) => s2 + p.x, 0) / pts.length, y: pts.reduce((s2, p) => s2 + p.y, 0) / pts.length };
      kids.forEach((k, i) => shrunk.set(k, { x: m.x + f * (pts[i].x - m.x), y: m.y + f * (pts[i].y - m.y) }));
    }
    cur = centersOf(compose(tree, shrunk).boxes);
  }
  return cur;
}
export function centersOf(boxes: Map<string, LayoutBox>) { return new Map([...boxes].map(([id, b]) => [id, center(b)])); }

/** Boxes with every leaf at its desired centre and each group as the bbox of its children + padding (stage S1). */
export function rawBoxes(tree: Tree, leafCenter: Map<string, Pt>): Map<string, LayoutBox> {
  const out = new Map<string, LayoutBox>();
  for (const [id, s] of tree.leafSize) { const c = leafCenter.get(id) ?? center(tree.boxes0.get(id)!); const b0 = tree.boxes0.get(id)!; out.set(id, { id, parent: b0.parent, kind: b0.kind, x: c.x - s.w / 2, y: c.y - s.h / 2, w: s.w, h: s.h }); }
  for (const c of tree.containersDeepestFirst) {
    if (c === ROOT) continue;
    const kids = tree.children.get(c)!.map((k) => out.get(k)!).filter(Boolean);
    const sp = spacingOf(tree.kind.get(c)); const b0 = tree.boxes0.get(c)!;
    const x0 = Math.min(...kids.map((b) => b.x)), y0 = Math.min(...kids.map((b) => b.y)), x1 = Math.max(...kids.map((b) => b.x + b.w)), y1 = Math.max(...kids.map((b) => b.y + b.h));
    out.set(c, { id: c, parent: b0.parent, kind: b0.kind, x: x0 - sp.l, y: y0 - sp.t, w: x1 - x0 + sp.l + sp.r, h: y1 - y0 + sp.t + sp.b });
  }
  const ordered = new Map<string, LayoutBox>();
  for (const id of tree.boxes0.keys()) if (out.has(id)) ordered.set(id, out.get(id)!);
  return ordered;
}

/** Stage S2: cards legalized inside their file, the file block kept at the cards' desired centroid. */
export function stageCardsLegal(tree: Tree, desired: Map<string, Pt>, composed: Composed): Map<string, LayoutBox> {
  const leaf = new Map<string, Pt>();
  for (const c of tree.containersDeepestFirst) {
    if (tree.kind.get(c) !== "fileGroup") continue;
    const kids = tree.children.get(c)!.filter((k) => tree.leafSize.has(k));
    if (!kids.length) continue;
    const r = composed.rel.get(c)!;
    const dc = mean(kids.map((k) => desired.get(k) ?? center(tree.boxes0.get(k)!))), rc = mean(kids.map((k) => r.get(k)!));
    for (const k of kids) leaf.set(k, { x: dc.x + r.get(k)!.x - rc.x, y: dc.y + r.get(k)!.y - rc.y });
  }
  for (const id of tree.leafSize.keys()) if (!leaf.has(id)) leaf.set(id, desired.get(id) ?? center(tree.boxes0.get(id)!));
  return rawBoxes(tree, leaf);
}
const mean = (ps: Pt[]): Pt => ({ x: ps.reduce((s, p) => s + p.x, 0) / Math.max(1, ps.length), y: ps.reduce((s, p) => s + p.y, 0) / Math.max(1, ps.length) });

// ---------------------------------------------------------------------------------------------------------------
// 3. Hard-constraint check (every result)
// ---------------------------------------------------------------------------------------------------------------

export function hardCheck(tree: Tree, boxes: Map<string, LayoutBox>) {
  let containment = 0, sizeChanged = 0, ownership = 0, overlaps = 0;
  for (const [id, b] of boxes) {
    const b0 = tree.boxes0.get(id);
    if (!b0 || b0.parent !== b.parent) ownership++;
    if (tree.leafSize.has(id)) { const s = tree.leafSize.get(id)!; if (Math.abs(s.w - b.w) > 0.01 || Math.abs(s.h - b.h) > 0.01) sizeChanged++; }
    if (b.parent) {
      const p = boxes.get(b.parent)!; const sp = spacingOf(p.kind);
      if (b.x < p.x + sp.l - 0.5 || b.y < p.y + sp.t - 0.5 || b.x + b.w > p.x + p.w - sp.r + 0.5 || b.y + b.h > p.y + p.h - sp.b + 0.5) containment++;
    }
  }
  for (const kids of tree.children.values()) for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
    const a = boxes.get(kids[i]), c = boxes.get(kids[j]); if (!a || !c) continue;
    if (a.x < c.x + c.w - 0.01 && c.x < a.x + a.w - 0.01 && a.y < c.y + c.h - 0.01 && c.y < a.y + a.h - 0.01) overlaps++;
  }
  return { containment, sizeChanged, ownership, overlaps, ok: containment + sizeChanged + ownership + overlaps === 0 && boxes.size === tree.boxes0.size };
}

// ---------------------------------------------------------------------------------------------------------------
// 4. Candidates producing desired centres
// ---------------------------------------------------------------------------------------------------------------

export type Env = { graph: GraphPayload; root: string; level: Level; profile: LayoutProfile; files: Set<string>; folders: Set<string>; ctx: Ctx; boxes0: Map<string, LayoutBox>; tree: Tree; vis: (id: string) => string | null };

export function envOf(graph: GraphPayload, root: string, level: Level, profile: LayoutProfile): Env {
  const st = groupState(graph, level, root);
  const boxes0 = canvasLayoutBoxes(graph, layoutWith(graph, st.files, st.folders, root, profile));
  return { graph, root, level, profile, files: st.files, folders: st.folders, ctx: makeCtx(graph, root), boxes0, tree: treeOf(boxes0), vis: visibleOf(graph, boxes0) };
}

export type DirectConfig = { weights: WeightOptions; iterations: number; seed: number; cardIters?: number; groupIters?: number };

/**
 * C4-Direct: the same simulation as C4-Order (lab.ts forceOrder, same init, seed, weights, iteration counts and
 * external pulls), but the simulated centres ARE the layout (legalized + composed), not an order for packing.
 * Top-level folders are simulated too (C4-Order ordered them by barycenter).
 */
export function directForce(env: Env, cfg: DirectConfig) {
  const { tree } = env;
  let cur = centersOf(env.boxes0);
  let sizes = new Map<string, Size>([...env.boxes0].map(([id, b]) => [id, { w: b.w, h: b.h }]));
  // relation pairs at visible-box level, with kind (relation ids kept in ctx.pairs)
  const vp = env.ctx.pairs.map((p) => ({ a: env.vis(p.a), b: env.vis(p.b), kind: p.kind })).filter((p) => p.a && p.b && p.a !== p.b) as Array<{ a: string; b: string; kind: keyof WeightOptions["weights"] }>;
  const vctx: Ctx = { ...env.ctx, pairs: vp.map((p, i) => ({ ...p, id: String(i) })) };
  const leafW = unitWeights(vctx, (n) => n, cfg.weights).und; // global visible-box pair weights (card level)
  let desired = new Map<string, Pt>();
  let last: Composed | null = null;
  for (let it = 0; it < cfg.iterations; it++) {
    desired = new Map();
    for (const c of tree.containersDeepestFirst) {
      const kids = tree.children.get(c)!;
      if (kids.length < 2) { for (const k of kids) desired.set(k, cur.get(k)!); continue; }
      const isFile = tree.kind.get(c) === "fileGroup";
      const kidSet = new Set(kids);
      const unit = (v: string) => unitIn(tree, c, v);
      let und: Map<string, number>;
      const external = new Map<string, Array<{ x: number; y: number; w: number }>>();
      if (isFile) {
        und = new Map([...leafW].filter(([k]) => { const [a, b] = k.split("|"); return kidSet.has(a) && kidSet.has(b); }));
        for (const [k, w] of leafW) { const [a, b] = k.split("|"); if (kidSet.has(a)) (external.get(a) ?? external.set(a, []).get(a)!).push({ ...cur.get(b)!, w }); if (kidSet.has(b)) (external.get(b) ?? external.set(b, []).get(b)!).push({ ...cur.get(a)!, w }); }
      } else {
        und = unitWeights(vctx, unit, cfg.weights).und;
        for (const p of vp) { const ua = unit(p.a), ub = unit(p.b); if ((ua && ub) || (!ua && !ub)) continue; const inside = (ua ?? ub)!, other = ua ? p.b : p.a; (external.get(inside) ?? external.set(inside, []).get(inside)!).push({ ...cur.get(other)!, w: cfg.weights.weights[p.kind] ?? 0 }); }
      }
      const P = forceOrder(kids, new Map(kids.map((k) => [k, sizes.get(k)!])), new Map(kids.map((k) => [k, cur.get(k)!])), und, external, isFile ? (cfg.cardIters ?? 120) : (cfg.groupIters ?? 150), cfg.seed);
      for (const k of kids) desired.set(k, P.get(k)!);
    }
    last = compose(tree, desired);
    cur = centersOf(last.boxes);
    sizes = new Map([...last.boxes].map(([id, b]) => [id, { w: b.w, h: b.h }]));
  }
  return { desired, composed: last! };
}

/** C6: real fCoSE (cytoscape-fcose 2.2.0) on the compound graph with real node sizes; Math.random seeded. */
export async function fcoseDesired(env: Env, seed: number, weights: WeightOptions) {
  const cytoscape = (await import("cytoscape")).default as unknown as (o: unknown) => { layout: (o: unknown) => { run: () => void }; nodes: () => Array<{ id: () => string; position: () => Pt; isParent: () => boolean }> } & { use?: unknown };
  const fcose = (await import("cytoscape-fcose")).default;
  (cytoscape as unknown as { use: (x: unknown) => void }).use(fcose);
  const { tree } = env;
  const els: unknown[] = [];
  for (const [id, b] of env.boxes0) els.push({ group: "nodes", data: { id, parent: b.parent ?? undefined, w: b.w, h: b.h }, position: center(b) });
  const vp = env.ctx.pairs.map((p) => ({ a: env.vis(p.a), b: env.vis(p.b), kind: p.kind })).filter((p) => p.a && p.b && p.a !== p.b) as Array<{ a: string; b: string; kind: keyof WeightOptions["weights"] }>;
  const vctx: Ctx = { ...env.ctx, pairs: vp.map((p, i) => ({ ...p, id: String(i) })) };
  const und = unitWeights(vctx, (n) => n, weights).und;
  let ei = 0;
  for (const [k, w] of und) { const [a, b] = k.split("|"); if (tree.children.has(a) || tree.children.has(b)) continue; els.push({ group: "edges", data: { id: `e${ei++}`, source: a, target: b, w } }); }
  const cy = cytoscape({ headless: true, styleEnabled: true, elements: els, style: [
    { selector: "node[w]", style: { width: "data(w)", height: "data(h)", shape: "rectangle" } },
    { selector: ":parent", style: { padding: 40 } },
  ] });
  const saved = Math.random;
  let s = seed * 2654435761 % 4294967296;
  Math.random = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const t0 = performance.now();
  try {
    cy.layout({ name: "fcose", quality: "proof", randomize: true, animate: false, fit: false, nodeDimensionsIncludeLabels: false, uniformNodeDimensions: false,
      packComponents: true, nodeRepulsion: () => 45000, idealEdgeLength: () => 320, edgeElasticity: () => 0.45, nestingFactor: 0.1, gravity: 0.25, gravityCompound: 1.0, gravityRangeCompound: 1.5,
      numIter: 2500, tile: true, tilingPaddingVertical: 80, tilingPaddingHorizontal: 80 }).run();
  } finally { Math.random = saved; }
  const ms = performance.now() - t0;
  const desired = new Map<string, Pt>();
  for (const n of cy.nodes()) desired.set(n.id(), { ...n.position() });
  return { desired, libMs: ms };
}

/** C7: real ELK Layered (elkjs 0.12.2), hierarchical (INCLUDE_CHILDREN), fixed ports for member rows; positions only. */
export async function elkDesired(env: Env, opts: { direction?: string; modelOrder?: boolean } = {}) {
  const ELK = (await import("elkjs/lib/elk.bundled.js")).default as unknown as new () => { layout: (g: unknown) => Promise<ElkNode> };
  type ElkNode = { id: string; x?: number; y?: number; width?: number; height?: number; children?: ElkNode[]; ports?: unknown[]; edges?: unknown[]; layoutOptions?: Record<string, string> };
  const { tree, boxes0 } = env;
  const routes0 = drawnRoutes(env.graph, boxes0, env.files, env.folders, env.root);
  const rowIndex = new Map<string, number>();
  const ids = new Set(env.graph.nodes.map((n) => n.id));
  const cnt = new Map<string, number>();
  for (const n of env.graph.nodes) if (n.parentId && ids.has(n.parentId)) { const i = cnt.get(n.parentId) ?? 0; rowIndex.set(n.id, i); cnt.set(n.parentId, i + 1); }
  const ports = new Map<string, Array<{ id: string; x: number; y: number; side: string }>>();
  const portFor = (node: string, handle: string): string | null => {
    const b = boxes0.get(node); if (!b || b.kind !== "code") return null;
    const m = handle.match(/^(in|out)-child-(right-)?(.+)$/);
    let side: string, y: number, key: string;
    if (m) { const i = rowIndex.get(m[3]); if (i === undefined) return null; side = m[1] === "out" || m[2] ? "EAST" : "WEST"; y = 104 + i * 64.5 + 56.5 / 2; key = `${node}#r${i}${side}`; }
    else if (handle === "in-control") { side = "WEST"; y = (cnt.get(node) ? 44 : b.h / 2); key = `${node}#hW`; }
    else if (handle === "out-control" || handle === "in-control-right") { side = "EAST"; y = (cnt.get(node) ? 44 : b.h / 2); key = `${node}#hE`; }
    else if (handle === "in-dataflow") { side = "NORTH"; y = 0; key = `${node}#N`; }
    else { side = "SOUTH"; y = b.h; key = `${node}#S`; }
    const l = ports.get(node) ?? ports.set(node, []).get(node)!;
    if (!l.some((p) => p.id === key)) l.push({ id: key, side, x: side === "EAST" ? b.w : side === "WEST" ? 0 : b.w / 2, y });
    return key;
  };
  const edges: unknown[] = [];
  routes0.forEach((r, i) => { if (r.source === r.target) return; const sp = portFor(r.source, r.sourceHandle), tp = portFor(r.target, r.targetHandle); edges.push({ id: `e${i}`, sources: [sp ?? r.source], targets: [tp ?? r.target] }); });
  const build = (id: string): ElkNode => {
    const b = boxes0.get(id)!; const kids = tree.children.get(id);
    if (!kids) return { id, width: b.w, height: b.h, ports: (ports.get(id) ?? []).map((p) => ({ id: p.id, x: p.x - 0.5, y: p.y - 0.5, width: 1, height: 1, layoutOptions: { "elk.port.side": p.side } })), layoutOptions: { "elk.portConstraints": "FIXED_POS" } };
    const sp = spacingOf(b.kind);
    return { id, children: kids.map(build), layoutOptions: { "elk.padding": `[top=${sp.t},left=${sp.l},bottom=${sp.b},right=${sp.r}]`, "elk.spacing.nodeNode": String(Math.max(sp.gx, sp.gy)), "elk.layered.spacing.nodeNodeBetweenLayers": String(sp.gx) } };
  };
  const graph: ElkNode = {
    id: "root", children: tree.children.get(ROOT)!.map(build), edges,
    layoutOptions: {
      "elk.algorithm": "layered", "elk.hierarchyHandling": "INCLUDE_CHILDREN", "elk.direction": opts.direction ?? "RIGHT",
      "elk.spacing.nodeNode": "220", "elk.layered.spacing.nodeNodeBetweenLayers": "220", "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
      "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF", ...(opts.modelOrder !== false ? { "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES" } : {}),
      "elk.aspectRatio": String(env.profile.aspect),
    },
  };
  const t0 = performance.now();
  const res = await new ELK().layout(graph);
  const ms = performance.now() - t0;
  const desired = new Map<string, Pt>();
  const walk = (n: ElkNode, ox: number, oy: number) => { for (const c of n.children ?? []) { const x = ox + (c.x ?? 0), y = oy + (c.y ?? 0); desired.set(c.id, { x: x + (c.width ?? 0) / 2, y: y + (c.height ?? 0) / 2 }); walk(c, x, y); } };
  walk(res, 0, 0);
  return { desired, libMs: ms, elkEdges: edges.length };
}

// ---------------------------------------------------------------------------------------------------------------
// 5. C5-lite: guarded conservative hybrid (orders, product packing)
// ---------------------------------------------------------------------------------------------------------------

/** Local proxy cost of a box set: weighted Manhattan distance of relations touching it (cheap, for the local guard). */
function proxyCost(env: Env, boxes: Map<string, LayoutBox>, scope: Set<string>, w: WeightOptions) {
  const c = centersOf(boxes); let s = 0;
  for (const p of env.ctx.pairs) {
    const a = env.vis(p.a), b = env.vis(p.b); if (!a || !b || a === b) continue;
    if (!scope.has(a) && !scope.has(b)) continue;
    const pa = c.get(a), pb = c.get(b); if (!pa || !pb) continue;
    s += (w.weights[p.kind] ?? 1) * (Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y));
  }
  return s;
}

/**
 * C5-lite (P18-C2A Option A): member-aware layered card order (product column split / gaps), barycenter + greedy swap
 * group order, uniform weights with log multiplicity. LOCAL guard: per container, keep the candidate order only if the
 * proxy cost of the relations touching that container does not get worse (else the path order). Orders are frozen
 * (sticky) by construction: candidateOrders returns stateless orders.
 */
export function c5lite(env: Env) {
  const cfg: CandidateConfig = { id: "hybrid", weights: WEIGHT_PRESETS.uniform, iterations: 4, seed: 1, swap: true };
  const { orders } = candidateOrders(env.ctx, cfg, env.profile, env.files, env.folders);
  const boxesWith = (o: Orders) => canvasLayoutBoxes(env.graph, layoutWith(env.graph, env.files, env.folders, env.root, env.profile, o));
  const candBoxes = boxesWith(orders);
  const rejected: string[] = [];
  // per file: candidate card positions vs product
  const keepCard = new Set<string>();
  for (const c of env.tree.containersDeepestFirst) {
    if (env.tree.kind.get(c) !== "fileGroup") continue;
    const kids = new Set(env.tree.children.get(c)!);
    if (kids.size < 2) continue;
    if (proxyCost(env, candBoxes, kids, cfg.weights) <= proxyCost(env, env.boxes0, kids, cfg.weights) + 1e-6) keepCard.add(c); else rejected.push(c);
  }
  const keepItems = new Set<string>();
  for (const c of env.tree.containersDeepestFirst) {
    if (c !== "__root" && env.tree.kind.get(c) !== "folderGroup") continue;
    const kids = new Set(env.tree.children.get(c)!);
    if (kids.size < 2) continue;
    const scope = new Set<string>(); for (const [id] of env.boxes0) { let p: string | undefined = id; for (let g = 0; p && g < 64; g++) { if (kids.has(p)) { scope.add(id); break; } p = env.tree.parent.get(p); } }
    if (proxyCost(env, candBoxes, scope, cfg.weights) <= proxyCost(env, env.boxes0, scope, cfg.weights) + 1e-6) keepItems.add(c); else rejected.push(c);
  }
  const fileIdOf = (file: string) => env.graph.nodes.find((n) => n.kind === "file" && n.file === file)?.id ?? `file:${file}`;
  const guarded: Orders = {
    cards: (file, ch, s, t) => (keepCard.has(fileIdOf(file)) ? orders.cards!(file, ch, s, t) : null),
    folderItems: (fp, its) => (keepItems.has(`folder:${fp}`) ? orders.folderItems!(fp, its) : its),
    tops: (p) => (keepItems.has("__root") ? orders.tops!(p) : p),
  };
  const cardsOnly: Orders = { cards: guarded.cards };
  return { orders: guarded, cardsOnly, rejected, boxes: boxesWith(guarded), boxesCardsOnly: boxesWith(cardsOnly) };
}

// ---------------------------------------------------------------------------------------------------------------
// 6. Measurement of a box set (same as lab.ts run())
// ---------------------------------------------------------------------------------------------------------------

export function measure(env: Env, boxes: Map<string, LayoutBox>): { metrics: LayoutMetrics; routes: Drawn[]; relationIds: string[] } {
  const routes = drawnRoutes(env.graph, boxes, env.files, env.folders, env.root);
  return { metrics: layoutMetrics(env.graph, boxes, routes, env.profile.aspect), routes, relationIds: routes.flatMap((r) => r.members).sort() };
}

export function meanDisplacement(a: Map<string, LayoutBox>, b: Map<string, LayoutBox>, kind = "code") {
  const ds: number[] = [];
  for (const [id, x] of a) { if (x.kind !== kind) continue; const y = b.get(id); if (y) ds.push(Math.hypot(x.x + x.w / 2 - y.x - y.w / 2, x.y + x.h / 2 - y.y - y.h / 2)); }
  return ds.length ? ds.reduce((s, v) => s + v, 0) / ds.length : 0;
}
