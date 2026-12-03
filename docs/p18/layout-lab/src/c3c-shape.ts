// P18-C3C Phase 3: adaptive class geometry (lab only). S0 = one member column (product); S1 = two columns for every class
// with ≥ 2 members; S2 = LayoutProfile-driven: per file, a class becomes two-column only when that improves the file's
// packing score against fileTargetAspect(profile) (the score chooseRowWidth uses: aspect miss + 0.08·log area).
// The layout is the existing adaptive layout (layoutChildrenAdaptive's policy) with column x advanced by the widest
// card of the column (a 2-column class is wider than the 340 px column). Routes: canonical (R0) and refined (R3q).
// Usage: PROFILES=0.6,1.0,1.6,2.4 node build/c3c-shape.mjs <graph...>  → raw-c3c/shape-<graph>.json, svg/
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith, type Drawn } from "./lab";
import { CANVAS_LAYOUT, PLAIN_CARD_HEIGHT, canvasLayoutBoxes, fileTargetAspect, type LayoutProfile } from "../../../../src/shared/canvasLayout";
import { CLASS_ROWS, CODE_CARD, classCardHeight } from "../../../../src/shared/graphSizeSpec";
import { measureGeometry, type Obstacle } from "../../../../src/shared/geometryMetrics";
import { ObstacleIndex, analyzeRoute, cornerMetrics, evaluateRoutes, routeBatch, type RouteEnds, type RouteObstacle } from "../../../../src/shared/obstacleRoute";
import { flatten, type Cmd } from "../../../../src/shared/pathGeometry";
import { ROUTING_CONFIG } from "../../../../src/shared/routeRefiner";
import type { LayoutBox } from "../../../../src/shared/layoutTransition";
import type { GraphNode, GraphPayload } from "../../../../src/shared/protocol";
import { commandsToPath } from "../../../../src/shared/edgeRoute";

const ROW_LEFT = 42, ROW_RIGHT = 13, COL_GAP = 16;
const ROW_W = CODE_CARD.classWidth - ROW_LEFT - ROW_RIGHT; // 205
/** two-column class: left padding, two row columns with a gap, right padding */
export const TWO_COL_WIDTH = ROW_LEFT + ROW_W + COL_GAP + ROW_W + ROW_RIGHT; // 481
const est = (id: string) => 90 + 6.5 * (id.replace(/:0$/, "").split(/[\\/]/).pop() ?? "").length;
export const sizeFor = (members: number, two: boolean) => members ? (two ? { w: TWO_COL_WIDTH, h: classCardHeight(Math.ceil(members / 2)) } : { w: CODE_CARD.classWidth, h: classCardHeight(members) }) : { w: CODE_CARD.classWidth, h: PLAIN_CARD_HEIGHT };
const aspectMiss = (w: number, h: number, target: number) => Math.abs(Math.log(Math.max(1, w) / Math.max(1, h) / target));
const packScore = (w: number, h: number, target: number) => aspectMiss(w, h, target) + 0.08 * Math.log(Math.max(1, w * h));

/** layoutChildrenAdaptive's policy (grid without structural relations, else depth levels split into sub-columns at a
 * common height cap, the cap chosen by the aspect score) with column widths from the widest card of each column. */
export function adaptiveWide(children: GraphNode[], graph: GraphPayload, sizeOf: (n: GraphNode) => { w: number; h: number }, target: number) {
  const { pad, headerH } = CANVAS_LAYOUT;
  const positions = new Map<string, { x: number; y: number }>();
  if (!children.length) return { positions, width: pad * 2 + CODE_CARD.columnWidth, height: headerH + pad * 2 + CODE_CARD.minRowHeight };
  const pitch = (n: GraphNode) => Math.max(CODE_CARD.minRowHeight, sizeOf(n).h + CODE_CARD.rowSlack);
  const colW = (col: GraphNode[]) => Math.max(CODE_CARD.columnWidth, ...col.map((n) => sizeOf(n).w + (CODE_CARD.columnWidth - CODE_CARD.classWidth)));
  const order = [...children].sort((a, b) => a.range.start.line - b.range.start.line || a.name.localeCompare(b.name));
  const ids = new Set(children.map((n) => n.id));
  const structural = graph.edges.filter((e) => e.kind !== "dataflow" && ids.has(e.source) && ids.has(e.target) && e.source !== e.target);
  const placeCols = (columns: GraphNode[][]) => {
    positions.clear(); let x = pad, maxH = 0;
    for (const col of columns) { let y = 0; for (const n of col) { positions.set(n.id, { x, y: headerH + pad + y }); y += pitch(n); } maxH = Math.max(maxH, y); x += colW(col); }
    return { width: x + pad, height: headerH + pad * 2 + Math.max(CODE_CARD.minRowHeight, maxH) };
  };
  if (!structural.length) {
    let best: { cols: number; score: number; size: { width: number; height: number } } | null = null;
    for (let cols = 1; cols <= Math.min(order.length, 12); cols++) {
      const rows = Math.ceil(order.length / cols);
      const colWidths = Array.from({ length: cols }, (_, c) => colW(order.filter((_, i) => i % cols === c)));
      let h = 0; for (let r = 0; r < rows; r++) h += Math.max(...order.slice(r * cols, r * cols + cols).map(pitch));
      const width = pad * 2 + colWidths.reduce((a, b) => a + b, 0), height = headerH + pad * 2 + h;
      const score = aspectMiss(width, height, target);
      if (!best || score < best.score - 1e-9) best = { cols, score, size: { width, height: headerH + pad * 2 + Math.max(CODE_CARD.minRowHeight, h) } };
    }
    const cols = best!.cols;
    const colX: number[] = []; let x = pad; for (let c = 0; c < cols; c++) { colX.push(x); x += colW(order.filter((_, i) => i % cols === c)); }
    let y = 0; const tops: number[] = [];
    for (let r = 0; r * cols < order.length; r++) { tops.push(y); y += Math.max(...order.slice(r * cols, r * cols + cols).map(pitch)); }
    order.forEach((n, i) => positions.set(n.id, { x: colX[i % cols], y: headerH + pad + tops[Math.floor(i / cols)] }));
    return { positions, width: x + pad, height: headerH + pad * 2 + Math.max(CODE_CARD.minRowHeight, y) };
  }
  const out = new Map(order.map((n) => [n.id, new Set<string>()])); const indeg = new Map(order.map((n) => [n.id, 0]));
  for (const e of structural) { const s = out.get(e.source)!; if (s.has(e.target)) continue; s.add(e.target); indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1); }
  const level = new Map<string, number>(); const idx = new Map(order.map((n, i) => [n.id, i]));
  const ready = order.filter((n) => !indeg.get(n.id)).map((n) => n.id); const seen = new Set<string>();
  while (ready.length) { ready.sort((a, b) => idx.get(a)! - idx.get(b)!); const id = ready.shift()!; if (seen.has(id)) continue; seen.add(id); for (const t of out.get(id) ?? []) { level.set(t, Math.max(level.get(t) ?? 0, (level.get(id) ?? 0) + 1)); indeg.set(t, indeg.get(t)! - 1); if (!indeg.get(t)) ready.push(t); } }
  const levels: GraphNode[][] = []; for (const n of order) (levels[level.get(n.id) ?? 0] ??= []).push(n);
  const dense = levels.filter(Boolean);
  const tallest = Math.max(...dense.map((l) => l.reduce((s, n) => s + pitch(n), 0))), tallestCard = Math.max(...order.map(pitch));
  let bestCols = dense, bestScore = Infinity;
  for (let k = 1; k <= 6; k++) {
    const cap = Math.max(tallestCard, tallest / k); const cols: GraphNode[][] = [];
    for (const l of dense) { let cur: GraphNode[] = [], h = 0; for (const n of l) { if (cur.length && h + pitch(n) > cap + 0.5) { cols.push(cur); cur = []; h = 0; } cur.push(n); h += pitch(n); } if (cur.length) cols.push(cur); }
    const w = pad * 2 + cols.reduce((s, c) => s + colW(c), 0), h = headerH + pad * 2 + Math.max(...cols.map((c) => c.reduce((s, n) => s + pitch(n), 0)));
    const score = aspectMiss(w, h, target);
    if (score < bestScore - 1e-9) { bestScore = score; bestCols = cols; }
  }
  return { positions, ...placeCols(bestCols) };
}

/** routing obstacles for possibly two-column class cards (routeObstaclesOf's model; headers at the drawn width estimate) */
export function shapeObstacles(boxes: Map<string, LayoutBox>, rowsOf: Map<string, number>, two: ReadonlySet<string>): RouteObstacle[] {
  const hasChild = new Set<string>(); for (const b of boxes.values()) if (b.parent) hasChild.add(b.parent);
  const out: RouteObstacle[] = [];
  for (const [id, b] of boxes) {
    if (b.kind === "code") {
      out.push({ id, owner: id, kind: "card", box: { x: b.x, y: b.y, w: b.w, h: b.h } });
      const n = rowsOf.get(id) ?? 0;
      if (two.has(id)) { const half = Math.ceil(n / 2); for (let i = 0; i < n; i++) { const col = i < half ? 0 : 1, ri = col ? i - half : i; out.push({ id: `row:${id}:${i}`, owner: id, kind: "row", box: { x: b.x + ROW_LEFT + col * (ROW_W + COL_GAP), y: b.y + CLASS_ROWS.firstTop + ri * CLASS_ROWS.pitch, w: ROW_W, h: CLASS_ROWS.rowHeight } }); } }
      else for (let i = 0; i < n; i++) out.push({ id: `row:${id}:${i}`, owner: id, kind: "row", box: { x: b.x + ROW_LEFT, y: b.y + CLASS_ROWS.firstTop + i * CLASS_ROWS.pitch, w: b.w - ROW_LEFT - ROW_RIGHT, h: CLASS_ROWS.rowHeight } });
    } else {
      out.push({ id: `header:${id}`, owner: id, kind: "header", box: { x: b.x + 12, y: b.y + 10, w: Math.min(b.w - 12, Math.min(0.9 * b.w, 520, est(id)) + 6), h: 52 } });
      if (!hasChild.has(id)) out.push({ id, owner: id, kind: "group", box: { x: b.x, y: b.y, w: b.w, h: b.h } });
    }
  }
  return out;
}

type Shape = "S0" | "S1" | "S2";
if (process.argv[1]?.endsWith("c3c-shape.mjs")) {
const graphs = process.argv.slice(2);
const profiles = (process.env.PROFILES ?? "0.6,1.0,1.6,2.4").split(",").map(Number);
const MIN_TWO = 2;
for (const name of graphs) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { role: string; workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph); const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
  const st = groupState(g, "symbol", d.workspaceRoot);
  const result: Record<string, unknown> = { graph: name, role: d.role, classes: [...rowsOf].filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, m]) => ({ id: id.slice(-60), members: m })), runs: {} };
  for (const aspect of profiles) {
    const profile: LayoutProfile = { aspect, revision: 1 };
    const target = fileTargetAspect(profile);
    // decide the two-column set
    const t0 = performance.now();
    const decide = (shape: Shape): Set<string> => {
      const two = new Set<string>();
      if (shape === "S0") return two;
      const classes = [...rowsOf].filter(([, m]) => m >= MIN_TWO);
      if (shape === "S1") { for (const [id] of classes) two.add(id); return two; }
      // S2: per file, greedy from the class with most members; keep a switch only if the file's packing score improves
      const byFile = new Map<string, GraphNode[]>();
      for (const n of g.nodes) if (!(n.parentId && ids.has(n.parentId)) && n.kind !== "file") (byFile.get(n.file) ?? byFile.set(n.file, []).get(n.file)!).push(n);
      for (const children of byFile.values()) {
        const cand = children.filter((n) => (rowsOf.get(n.id) ?? 0) >= MIN_TWO).sort((a, b) => (rowsOf.get(b.id) ?? 0) - (rowsOf.get(a.id) ?? 0));
        if (!cand.length) continue;
        const score = () => { const l = adaptiveWide(children, g, (n) => sizeFor(rowsOf.get(n.id) ?? 0, two.has(n.id)), target); return packScore(l.width, l.height, target); };
        let cur = score();
        for (const n of cand) { two.add(n.id); const s = score(); if (s < cur - 1e-9) cur = s; else two.delete(n.id); }
      }
      return two;
    };
    const runs: Record<string, unknown> = {};
    for (const shape of ["S0", "S1", "S2"] as Shape[]) {
      const td = performance.now();
      const two = decide(shape);
      const decideMs = performance.now() - td;
      const tl = performance.now();
      const sizeOf = (n: GraphNode) => sizeFor(rowsOf.get(n.id) ?? 0, two.has(n.id));
      const layout = layoutWith(g, st.files, st.folders, d.workspaceRoot, profile, { cards: (_f, children, _s, tgt) => adaptiveWide(children, g, sizeOf, tgt) });
      const boxes = canvasLayoutBoxes(g, layout);
      for (const id of two) { const b = boxes.get(id); if (b) boxes.set(id, { ...b, ...sizeFor(rowsOf.get(id) ?? 0, true) }); }
      const layoutMs = performance.now() - tl;
      // hard checks: no overlap among siblings, children inside parents
      let overlaps = 0, outside = 0;
      const arr = [...boxes.values()];
      for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) { const a = arr[i], b = arr[j]; if (a.parent === b.parent && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) overlaps++; }
      for (const b of arr) { const p = b.parent ? boxes.get(b.parent) : null; if (p && (b.x < p.x - 0.5 || b.y < p.y - 0.5 || b.x + b.w > p.x + p.w + 0.5 || b.y + b.h > p.y + p.h + 0.5)) outside++; }
      const ends: RouteEnds[] = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot, two).map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
      const obs = shapeObstacles(boxes, rowsOf, two); const index = new ObstacleIndex(obs);
      const metricObs: Obstacle[] = obs.filter((x) => x.kind !== "group").map((x) => ({ id: x.id, box: x.box, owner: x.owner === x.id ? undefined : x.owner }));
      const x0 = Math.min(...arr.map((b) => b.x)), y0 = Math.min(...arr.map((b) => b.y)), x1 = Math.max(...arr.map((b) => b.x + b.w)), y1 = Math.max(...arr.map((b) => b.y + b.h));
      const W = x1 - x0, H = y1 - y0;
      // fit-to-view: a canvas of this profile's aspect, 1600 px wide; text scale = fit zoom (cards are drawn at zoom 1 = 100 %)
      const viewW = 1600, viewH = 1600 / aspect, fitZoom = Math.min(viewW / W, viewH / H);
      const classBoxes = [...rowsOf].filter(([, m]) => m > 0).map(([id]) => boxes.get(id)).filter(Boolean) as LayoutBox[];
      const tallest = Math.max(0, ...classBoxes.map((b) => b.h));
      const perRouting: Record<string, unknown> = {};
      for (const routing of ["R0", "R3q"] as const) {
        const tr = performance.now();
        const fin = routing === "R0" ? ends : (() => { const b = routeBatch(ends, index, ROUTING_CONFIG.refined); return ends.map((e) => ({ ...e, cmds: b.final.get(e.id)! })); })();
        const routeMs = performance.now() - tr;
        const m = measureGeometry(fin.map((e) => ({ id: e.id, cmds: e.cmds, ends: [e.source, e.target] })), metricObs);
        const ev = evaluateRoutes(fin, index);
        let corners = 0, ownRowHits = 0, routesThroughOwnRows = 0;
        for (const e of fin) {
          corners += cornerMetrics(e.cmds).directional;
          const an = analyzeRoute(e, index, flatten(e.cmds as Cmd[], 8));
          const own = an.hits.filter((h) => h.own && h.kind === "row").length; ownRowHits += own; if (own) routesThroughOwnRows++;
        }
        perRouting[routing] = { through: m.intersectingEdges, crossings: m.crossings, overlap: Math.round(m.overlapLength), length: Math.round(m.totalLength), p95: Math.round(ev.length.p95), corners, bends: m.bends, ownRowHits, routesThroughOwnRows, routeMs: Math.round(routeMs) };
        if (process.env.SVG && (aspect === 1.6)) {
          fs.mkdirSync("raw-c3c/shape-svg", { recursive: true });
          const rects = arr.map((b) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="6" fill="${b.kind === "code" ? (two.has(b.id) ? "#2a2440" : "#1f2430") : "none"}" stroke="${two.has(b.id) ? "#b48cf5" : b.kind === "code" ? "#3a4252" : "#2b3140"}" stroke-dasharray="${b.kind === "code" ? "" : "8 6"}" stroke-width="2"/>`).join("");
          const rows = obs.filter((o) => o.kind === "row").map((o) => `<rect x="${o.box.x}" y="${o.box.y}" width="${o.box.w}" height="${o.box.h}" rx="4" fill="#2b3343"/>`).join("");
          const paths = fin.map((e) => `<path d="${commandsToPath(e.cmds)}" fill="none" stroke="#7aa2f7" stroke-opacity="0.55" stroke-width="2"/>`).join("");
          fs.writeFileSync(`raw-c3c/shape-svg/${name}-${shape}-${routing}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - 40} ${y0 - 60} ${W + 80} ${H + 100}" style="background:#0f1115">${rects}${rows}${paths}</svg>`);
        }
      }
      runs[shape] = { twoColumn: two.size, twoColumnIds: [...two].map((x) => x.slice(-60)), width: Math.round(W), height: Math.round(H), area: Math.round(W * H), aspect: +(W / H).toFixed(3), fitZoom: +fitZoom.toFixed(4), tallestClass: Math.round(tallest), overlaps, outside, decideMs: +decideMs.toFixed(1), layoutMs: Math.round(layoutMs), ...perRouting };
    }
    (result.runs as Record<string, unknown>)[String(aspect)] = runs;
    const r = runs as Record<string, Record<string, Record<string, number> & { twoColumn: number }>>;
    console.log(`${name.padEnd(22)} a${aspect} ` + (["S0", "S1", "S2"] as Shape[]).map((s) => `${s}[2col ${r[s].twoColumn} ${r[s].width}x${r[s].height} fit ${(r[s] as unknown as { fitZoom: number }).fitZoom} ov ${(r[s] as unknown as { overlaps: number }).overlaps}] R0 thr ${r[s].R0.through} x ${r[s].R0.crossings} len ${r[s].R0.length} | R3q thr ${r[s].R3q.through} x ${r[s].R3q.crossings} ov ${r[s].R3q.overlap} len ${r[s].R3q.length} ownrow ${r[s].R3q.ownRowHits}`).join(" || "));
    void t0;
  }
  fs.mkdirSync("raw-c3c", { recursive: true }); fs.writeFileSync(`raw-c3c/shape-${name}.json`, JSON.stringify(result, null, 1));
}
process.exit(0);
}

