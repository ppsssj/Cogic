// P18-C3B Phase 2: edge-aware LOCAL layout moves on the existing Cogic layout (C0, Symbol state). Policy and
// parameters are fixed in raw-c3b/PREREGISTRATION.md. Search on canonical routes with incremental evaluation of the
// affected edges; every accepted state is re-measured in full; 2x2 (L0/Lopt x R0/R3q) at the end.
// Usage: node build/c3b-local.mjs <graph> → raw-c3b/<graph>.json (+ svg/<graph>-<L>-<R>.svg)
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { commandsToPath } from "../../../../src/shared/edgeRoute";
import { measureGeometry, type Obstacle } from "../../../../src/shared/geometryMetrics";
import { flatten, type Cmd, type Pt } from "../../../../src/shared/pathGeometry";
import { CrossingGrid, ObstacleIndex, analyzeRoute, cornerMetrics, evaluateRoutes, routeBatch, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { ROUTING_CONFIG, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import type { LayoutBox } from "../../../../src/shared/layoutTransition";
import type { GraphPayload } from "../../../../src/shared/protocol";

const name = process.argv[2];
const P = { aspect: 1.6, revision: 1 };
// HARD_STOP_MS env: post-hoc budget SENSITIVITY only (pre-registered: 10 s); output goes to raw-c3b/sens-<ms>/
const HS = Number(process.env.HARD_STOP_MS ?? 10000);
const GAP = 32, ROUNDS = 8, TOP = 6, HARD_STOP = HS, CHECKPOINTS = [50, 100, 250, 500, 2000, 10000, 30000, 60000, 120000].filter((c) => c <= HS);
const OUTDIR = HS === 10000 ? "raw-c3b" : `raw-c3b/sens-${HS}`;
const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { role: string; workspaceRoot: string; graph: GraphPayload };
const g = prepareGraph(d.graph);
const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
const st = groupState(g, "symbol", d.workspaceRoot);
const B0 = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, P));
const children = new Map<string, string[]>();
for (const [id, b] of B0) if (b.parent) (children.get(b.parent) ?? children.set(b.parent, []).get(b.parent)!).push(id);
const descendants = (id: string): string[] => (children.get(id) ?? []).flatMap((c) => [c, ...descendants(c)]);
const routesOf = (boxes: Map<string, LayoutBox>): RouteEnds[] => drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot).map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
const asMetric = (o: ReturnType<typeof routeObstaclesOf>): Obstacle[] => o.filter((x) => x.kind !== "group").map((x) => ({ id: x.id, box: x.box, owner: x.owner === x.id ? undefined : x.owner }));
const relIds = (boxes: Map<string, LayoutBox>) => drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot).flatMap((r) => r.members).sort().join("|");

function full(boxes: Map<string, LayoutBox>, routing: "R0" | "R3q") {
  const t0 = performance.now();
  const obstacles = routeObstaclesOf(boxes, rowsOf); const index = new ObstacleIndex(obstacles);
  const ends = routesOf(boxes);
  const fin = routing === "R0" ? ends : (() => { const b = routeBatch(ends, index, ROUTING_CONFIG.refined); return ends.map((e) => ({ ...e, cmds: b.final.get(e.id)! })); })();
  const m = measureGeometry(fin.map((e) => ({ id: e.id, cmds: e.cmds, ends: [e.source, e.target] })), asMetric(obstacles));
  const ev = evaluateRoutes(fin, index);
  let corners = 0; for (const e of fin) corners += cornerMetrics(e.cmds).directional;
  const xs = [...boxes.values()]; const x0 = Math.min(...xs.map((b) => b.x)), y0 = Math.min(...xs.map((b) => b.y)), x1 = Math.max(...xs.map((b) => b.x + b.w)), y1 = Math.max(...xs.map((b) => b.y + b.h));
  return { metrics: { through: m.intersectingEdges, intersections: m.intersections, crossings: m.crossings, overlap: Math.round(m.overlapLength), length: Math.round(m.totalLength), median: Math.round(ev.length.median), p95: Math.round(ev.length.p95), bends: m.bends, corners, hits: ev.hits, area: Math.round((x1 - x0) * (y1 - y0)) }, routes: fin, ms: Math.round(performance.now() - t0) };
}

/** Hard constraints of a moved box set (same parent, inside its interior, sibling gap, nothing else changed). */
function legal(boxes: Map<string, LayoutBox>, moved: string[]): boolean {
  for (const id of moved) {
    const b = boxes.get(id)!; const p = b.parent ? boxes.get(b.parent) : null;
    if (p) {
      const pad = p.kind === "fileGroup" ? 28 : 34, top = p.kind === "fileGroup" ? 96 + 28 : 88 + 34;
      if (b.x < p.x + pad - 0.5 || b.y < p.y + top - 0.5 || b.x + b.w > p.x + p.w - pad + 0.5 || b.y + b.h > p.y + p.h - pad + 0.5) return false;
    }
    for (const sid of b.parent ? children.get(b.parent)! : [...B0.keys()].filter((k) => !B0.get(k)!.parent)) {
      if (sid === id || moved.includes(sid)) continue;
      const s = boxes.get(sid)!;
      if (b.x < s.x + s.w + GAP && s.x < b.x + b.w + GAP && b.y < s.y + s.h + GAP && s.y < b.y + b.h + GAP) return false;
    }
  }
  return true;
}
const shifted = (boxes: Map<string, LayoutBox>, moves: Array<[string, number, number]>) => {
  const out = new Map(boxes); const movedIds: string[] = [];
  for (const [id, dx, dy] of moves) for (const k of [id, ...descendants(id)]) { const b = out.get(k)!; out.set(k, { ...b, x: b.x + dx, y: b.y + dy }); if (k === id) movedIds.push(k); }
  return { boxes: out, moved: movedIds };
};

// ---- incremental canonical evaluation (affected edges only) ----
type State = { boxes: Map<string, LayoutBox>; ends: RouteEnds[]; byId: Map<string, string>; bbox: Map<string, [number, number, number, number]>; lines: Map<string, Pt[]>; index: ObstacleIndex; through: Set<string>; length: number; grid: CrossingGrid };
const ckey = (cmds: readonly Cmd[]) => cmds.map((c) => c.c + c.p.map((v) => Math.round(v * 100)).join(",")).join("");
function stateOf(boxes: Map<string, LayoutBox>): State {
  const index = new ObstacleIndex(routeObstaclesOf(boxes, rowsOf)); const ends = routesOf(boxes);
  const lines = new Map(ends.map((e) => [e.id, flatten(e.cmds as Cmd[], 8)])); const grid = new CrossingGrid();
  for (const [id, l] of lines) grid.set(id, l);
  const through = new Set(ends.filter((e) => analyzeRoute(e, index, lines.get(e.id)!).hits.some((h) => !h.own)).map((e) => e.id));
  let length = 0; for (const l of lines.values()) for (let k = 1; k < l.length; k++) length += Math.hypot(l[k].x - l[k - 1].x, l[k].y - l[k - 1].y);
  const bbox = new Map([...lines].map(([id, l]) => { const xs = l.map((p) => p.x), ys = l.map((p) => p.y); return [id, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as [number, number, number, number]]; }));
  return { boxes, ends, byId: new Map(ends.map((e) => [e.id, ckey(e.cmds as Cmd[])])), bbox, lines, index, through, length, grid };
}
const len = (l: Pt[]) => { let s = 0; for (let k = 1; k < l.length; k++) s += Math.hypot(l[k].x - l[k - 1].x, l[k].y - l[k - 1].y); return s; };
/** Δ of a candidate box set against the current state, on the edges whose canonical route changed. */
function delta(cur: State, boxes: Map<string, LayoutBox>) {
  const index = new ObstacleIndex(routeObstaclesOf(boxes, rowsOf)); const ends = routesOf(boxes);
  const changed = ends.filter((e) => ckey(e.cmds as Cmd[]) !== cur.byId.get(e.id));
  // obstacle moves can change hits of unchanged routes too: re-check routes whose corridor meets a moved obstacle
  const movedBoxes = [...boxes].filter(([id, b]) => { const o = cur.boxes.get(id)!; return o.x !== b.x || o.y !== b.y; }).map(([, b]) => b);
  const changedSet = new Set(changed);
  const touch = ends.filter((e) => !changedSet.has(e) && movedBoxes.some((b) => { const [x0, y0, x1, y1] = cur.bbox.get(e.id)!; return x0 < b.x + b.w + 16 && b.x - 16 < x1 && y0 < b.y + b.h + 16 && b.y - 16 < y1; }));
  let dThrough = 0, dLen = 0, dCross = 0;
  const newLines = new Map(changed.map((e) => [e.id, flatten(e.cmds as Cmd[], 8)]));
  for (const e of [...changed, ...touch]) {
    const l = newLines.get(e.id) ?? cur.lines.get(e.id)!;
    const t = analyzeRoute(e, index, l).hits.some((h) => !h.own);
    dThrough += (t ? 1 : 0) - (cur.through.has(e.id) ? 1 : 0);
  }
  for (const e of changed) dLen += len(newLines.get(e.id)!) - len(cur.lines.get(e.id)!);
  // crossing pairs involving a changed edge, old vs new, without rebuilding the whole grid (crossed() counts edges):
  // old = Σ cur.grid(old_e) − ½ pairs(changed old); new = Σ [cur.grid(new_e) − gOld(new_e)] + ½ pairs(changed new)
  const gOld = new CrossingGrid(), gNew = new CrossingGrid();
  for (const e of changed) { gOld.set(e.id, cur.lines.get(e.id)!); gNew.set(e.id, newLines.get(e.id)!); }
  let sOld = 0, pOld = 0, sNew = 0, pNew = 0;
  for (const e of changed) {
    const o = cur.lines.get(e.id)!, n = newLines.get(e.id)!;
    sOld += cur.grid.crossed(o, e.id); pOld += gOld.crossed(o, e.id);
    sNew += cur.grid.crossed(n, e.id) - gOld.crossed(n, e.id); pNew += gNew.crossed(n, e.id);
  }
  dCross = (sNew + pNew / 2) - (sOld - pOld / 2);
  return { dThrough, dCross, dLen, affected: changed.length + touch.length };
}

// ---- search ----
const L0 = { R0: full(B0, "R0"), R3q: full(B0, "R3q") };
const t0 = performance.now(); let validationMs = 0; const elapsed = () => performance.now() - t0 - validationMs;
let cur = stateOf(B0);
const accepted: Array<{ round: number; kind: string; target: string; moves: Array<[string, number, number]>; dThrough: number; dCross: number; dLenPct: number; atMs: number }> = [];
const checkpoints: Record<number, number> = {};
let evaluated = 0, rejectedIllegal = 0, rejectedPolicy = 0;
const validation: Array<{ inc: { dThrough: number; dCross: number }; fullDelta: { dThrough: number; dCross: number } }> = [];
let checkpointIdx = 0;
const mark = () => { while (checkpointIdx < CHECKPOINTS.length && elapsed() >= CHECKPOINTS[checkpointIdx]) { checkpoints[CHECKPOINTS[checkpointIdx]] = accepted.length; checkpointIdx++; } };
for (let round = 1; round <= ROUNDS && elapsed() < HARD_STOP; round++) {
  // blockers: owners hit by the most edges (non-own), cards or groups
  const blockCount = new Map<string, number>(); const partners = new Map<string, Map<string, number>>();
  for (const e of cur.ends) for (const o of analyzeRoute(e, cur.index, cur.lines.get(e.id)!).blockers) { blockCount.set(o, (blockCount.get(o) ?? 0) + 1); const pm = partners.get(o) ?? partners.set(o, new Map()).get(o)!; for (const p of [e.source, e.target]) if (cur.boxes.get(p)?.kind === "code") pm.set(p, (pm.get(p) ?? 0) + 1); }
  const top = [...blockCount].filter(([id]) => cur.boxes.has(id)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, TOP).map(([id]) => id);
  const cands: Array<{ kind: string; target: string; moves: Array<[string, number, number]> }> = [];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const id of top) {
    for (const dist of [16, 32, 64, 128]) for (const [ux, uy] of dirs) cands.push({ kind: "L1 translate", target: id, moves: [[id, ux * dist, uy * dist]] });
    const b = cur.boxes.get(id)!;
    if (b.kind === "code" && b.parent) {
      const sib = children.get(b.parent)!.filter((s) => s !== id && cur.boxes.get(s)!.kind === "code").sort((p, q) => Math.hypot(cur.boxes.get(p)!.x - b.x, cur.boxes.get(p)!.y - b.y) - Math.hypot(cur.boxes.get(q)!.x - b.x, cur.boxes.get(q)!.y - b.y)).slice(0, 2);
      for (const s of sib) { const sb = cur.boxes.get(s)!; cands.push({ kind: "L2 swap", target: id, moves: [[id, sb.x - b.x, sb.y - b.y], [s, b.x - sb.x, b.y - sb.y]] }); }
      for (const dist of [32, 64]) {
        const right = children.get(b.parent)!.filter((s) => s !== id && cur.boxes.get(s)!.x >= b.x + b.w);
        if (right.length) cands.push({ kind: "L3 corridor", target: id, moves: right.map((s) => [s, dist, 0] as [string, number, number]) });
        const below = children.get(b.parent)!.filter((s) => s !== id && cur.boxes.get(s)!.y >= b.y + b.h);
        if (below.length) cands.push({ kind: "L3 corridor", target: id, moves: below.map((s) => [s, 0, dist] as [string, number, number]) });
      }
    }
    for (const [p] of [...(partners.get(id) ?? new Map())].sort((a, c) => c[1] - a[1]).slice(0, 3)) for (const dist of [32, 64, 128]) for (const [ux, uy] of dirs) cands.push({ kind: "L4 partner", target: id, moves: [[p, ux * dist, uy * dist]] });
  }
  let best: (typeof cands[number] & { r: ReturnType<typeof delta>; boxes: Map<string, LayoutBox> }) | null = null;
  for (const c of cands) {
    if (elapsed() >= HARD_STOP) break;
    mark();
    const s = shifted(cur.boxes, c.moves);
    if (!legal(s.boxes, s.moved)) { rejectedIllegal++; continue; }
    evaluated++;
    const r = delta(cur, s.boxes);
    if (validation.length < 12 && r.affected) { const tv = performance.now(); const f0 = full(cur.boxes, "R0").metrics, f1 = full(s.boxes, "R0").metrics; validation.push({ inc: { dThrough: r.dThrough, dCross: r.dCross }, fullDelta: { dThrough: f1.through - f0.through, dCross: f1.crossings - f0.crossings } }); validationMs += performance.now() - tv; }
    const ok = r.dThrough < 0 && r.dCross <= 0 && r.dLen <= 0.01 * cur.length;
    if (!ok) { rejectedPolicy++; continue; }
    if (!best || r.dThrough < best.r.dThrough || (r.dThrough === best.r.dThrough && r.dCross < best.r.dCross)) best = { ...c, r, boxes: s.boxes };
  }
  mark();
  if (!best) break;
  accepted.push({ round, kind: best.kind, target: best.target.slice(-60), moves: best.moves.map(([i, x, y]) => [i.slice(-60), x, y]), dThrough: best.r.dThrough, dCross: best.r.dCross, dLenPct: +(100 * best.r.dLen / cur.length).toFixed(2), atMs: Math.round(elapsed()) });
  cur = stateOf(best.boxes);
}
const searchMs = Math.round(elapsed());
for (const c of CHECKPOINTS) if (checkpoints[c] === undefined) checkpoints[c] = accepted.length;
const Lopt = cur.boxes;
const hard = { legalAll: legal(Lopt, [...Lopt.keys()].filter((k) => { const a = Lopt.get(k)!, b = B0.get(k)!; return a.x !== b.x || a.y !== b.y; })), sizesSame: [...Lopt].every(([k, b]) => b.w === B0.get(k)!.w && b.h === B0.get(k)!.h && b.parent === B0.get(k)!.parent), relationsSame: relIds(Lopt) === relIds(B0) };
const disp = [...Lopt].map(([k, b]) => Math.hypot(b.x - B0.get(k)!.x, b.y - B0.get(k)!.y)).filter((x) => x > 0);
const Lo = { R0: full(Lopt, "R0"), R3q: full(Lopt, "R3q") };
// SVGs for the playground (boxes, routes, moved boxes highlighted)
fs.mkdirSync(`${OUTDIR}/svg`, { recursive: true });
const svg = (boxes: Map<string, LayoutBox>, routes: RouteEnds[], file: string) => {
  const xs = [...boxes.values()]; const x0 = Math.min(...xs.map((b) => b.x)) - 40, y0 = Math.min(...xs.map((b) => b.y)) - 60, x1 = Math.max(...xs.map((b) => b.x + b.w)) + 40, y1 = Math.max(...xs.map((b) => b.y + b.h)) + 40;
  const moved = new Set([...boxes].filter(([k, b]) => b.x !== B0.get(k)!.x || b.y !== B0.get(k)!.y).map(([k]) => k));
  const rects = xs.map((b) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="6" fill="${b.kind === "code" ? (moved.has(b.id) ? "#3b2f0a" : "#1f2430") : "none"}" stroke="${moved.has(b.id) ? "#f5b301" : b.kind === "code" ? "#3a4252" : "#2b3140"}" stroke-dasharray="${b.kind === "code" ? "" : "8 6"}" stroke-width="${moved.has(b.id) ? 4 : 2}"/>`).join("");
  const paths = routes.map((e) => `<path d="${commandsToPath(e.cmds)}" fill="none" stroke="#7aa2f7" stroke-opacity="0.55" stroke-width="2"/>`).join("");
  fs.writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" style="background:#0f1115">${rects}${paths}</svg>`);
};
for (const [lk, boxes, res] of [["L0", B0, L0], ["Lopt", Lopt, Lo]] as const) for (const rk of ["R0", "R3q"] as const) svg(boxes, res[rk].routes, `${OUTDIR}/svg/${name}-${lk}-${rk}.svg`);
const out = { graph: name, role: d.role, edges: cur.ends.length, searchMs, evaluated, rejectedIllegal, rejectedPolicy, accepted, checkpoints, validation, hard, moved: disp.length, displacement: { mean: disp.length ? Math.round(disp.reduce((a, b) => a + b, 0) / disp.length) : 0, max: disp.length ? Math.round(Math.max(...disp)) : 0 },
  results: { "L0-R0": { ...L0.R0.metrics, ms: L0.R0.ms }, "L0-R3q": { ...L0.R3q.metrics, ms: L0.R3q.ms }, "Lopt-R0": { ...Lo.R0.metrics, ms: Lo.R0.ms }, "Lopt-R3q": { ...Lo.R3q.metrics, ms: Lo.R3q.ms } }, peakRssMB: Math.round(process.resourceUsage().maxRSS / 1024) };
fs.mkdirSync(OUTDIR, { recursive: true }); fs.writeFileSync(path.join(OUTDIR, `${name}.json`), JSON.stringify(out, null, 1));
const r = out.results;
console.log(`${name.padEnd(22)} moves ${accepted.length} (${disp.length} boxes, mean ${out.displacement.mean}px) eval ${evaluated} illegal ${rejectedIllegal} policy ${rejectedPolicy} search ${searchMs}ms | through L0R0 ${r["L0-R0"].through} L0R3q ${r["L0-R3q"].through} LoR0 ${r["Lopt-R0"].through} LoR3q ${r["Lopt-R3q"].through} | cross ${r["L0-R0"].crossings}/${r["L0-R3q"].crossings}/${r["Lopt-R0"].crossings}/${r["Lopt-R3q"].crossings} | hard ${JSON.stringify(hard)} | val ${JSON.stringify(validation.slice(0, 3))}`);
process.exit(0);
