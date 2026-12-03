// P18-C3A2 routing lab: the same C0 layout, anchors and canonical routes as P18-C3A; the product batch
// (src/shared/obstacleRoute.ts routeBatch: refine → crossing-aware selection → validated nudging) in ablations.
// Usage: node build/c3a2-route.mjs <graph> [levels] [--tune]  → raw-c3a2/<graph>.json
//
// G2 tuning rule (fixed BEFORE any run; tuning graphs demo-d1, demo-d2, synthetic-650 only):
//   grid rate ∈ {0.5, 1, 2} × cap ∈ {1, 3, 6} on R3 + G2 (no nudging, no simplification);
//   keep the configs whose mean through-node-edge reduction is ≥ 75 % of G0's (mean over the tuning graphs, Symbol);
//   among them choose the lowest mean crossings change vs R0; ties → the smaller cap, then the smaller rate.
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith, type Level } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { measureGeometry, type Obstacle } from "../../../../src/shared/geometryMetrics";
import { flatten, type Cmd } from "../../../../src/shared/pathGeometry";
import { HYBRID, ChannelUse, ObstacleIndex, analyzeRoute, cornerMetrics, evaluateRoutes, routeBatch, type BatchConfig, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import type { GraphPayload } from "../../../../src/shared/protocol";

const [name, levelsArg, flag] = process.argv.slice(2);
const levels = (levelsArg ?? "symbol,file").split(",") as Level[];
const PROFILE = { aspect: 1.6, revision: 1 };
const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { role: string; workspaceRoot: string; graph: GraphPayload };
const graph = prepareGraph(d.graph);
const ids = new Set(graph.nodes.map((n) => n.id));
const rowsOf = new Map<string, number>();
for (const n of graph.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);

const S = { ...HYBRID, simplify: true };
const VARIANTS: Array<[string, BatchConfig | null]> = flag === "--tune"
  ? [["R0", null], ["R3", { policy: HYBRID, guard: "G0", nudge: false }], ...[0.5, 1, 2].flatMap((rate) => [1, 3, 6].map((cap): [string, BatchConfig] => [`R3+G2 rate${rate} cap${cap}`, { policy: HYBRID, guard: "G2", nudge: false, rate, cap }]))]
  : [
    ["R0", null],
    ["R3", { policy: HYBRID, guard: "G0", nudge: false }],
    ["R3+simplify", { policy: S, guard: "G0", nudge: false }],
    ["R3+G1", { policy: HYBRID, guard: "G1", nudge: false }],
    ["R3+G2", { policy: HYBRID, guard: "G2", nudge: false }],
    ["R3n (nudge)", { policy: HYBRID, guard: "G0", nudge: true }],
    ["R3q (simplify+G2+nudge)", { policy: S, guard: "G2", nudge: true }],
    ["R3q-G1 (simplify+G1+nudge)", { policy: S, guard: "G1", nudge: true }],
    ["R3q-G0 (simplify+nudge, no guard)", { policy: S, guard: "G0", nudge: true }],
    ["R3q reverse order", { policy: S, guard: "G2", nudge: true, reverse: true }],
  ];
const asMetric = (o: ReturnType<typeof routeObstaclesOf>): Obstacle[] => o.filter((x) => x.kind !== "group").map((x) => ({ id: x.id, box: x.box, owner: x.owner === x.id ? undefined : x.owner }));
const q = (xs: number[], f: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))] : 0; };
const rows: unknown[] = [];
for (const level of levels) {
  const st = groupState(graph, level, d.workspaceRoot);
  const boxes = canvasLayoutBoxes(graph, layoutWith(graph, st.files, st.folders, d.workspaceRoot, PROFILE));
  const routes = drawnRoutes(graph, boxes, st.files, st.folders, d.workspaceRoot);
  const obstacles = routeObstaclesOf(boxes, rowsOf);
  const index = new ObstacleIndex(obstacles);
  const ends: RouteEnds[] = routes.map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
  const canonLen = new Map(ends.map((e) => [e.id, analyzeRoute(e, index).length]));
  for (const [label, cfg] of VARIANTS) {
    const t0 = performance.now();
    const b = cfg ? routeBatch(ends, index, cfg) : null;
    const ms = performance.now() - t0;
    const out: RouteEnds[] = b ? ends.map((e) => ({ ...e, cmds: b.final.get(e.id)! })) : ends;
    const ev = evaluateRoutes(out, index);
    const m = measureGeometry(out.map((e) => ({ id: e.id, cmds: e.cmds, ends: [e.source, e.target] })), asMetric(obstacles));
    let directional = 0, rounded = 0, waypoints = 0;
    const ratios: number[] = [];
    for (const e of out) { const c = cornerMetrics(e.cmds); directional += c.directional; rounded += c.rounded; waypoints += c.waypoints; const l0 = canonLen.get(e.id)!; if (l0 > 0) ratios.push(analyzeRoute(e, index).length / l0); }
    const methods: Record<string, number> = {};
    for (const it of b?.items ?? []) methods[it.r.method] = (methods[it.r.method] ?? 0) + 1;
    const rejected = (b?.decisions ?? []).filter((x) => !x.accepted);
    const nudgeReasons: Record<string, number> = {};
    for (const o of b?.outcomes ?? []) { const k = o.applied ? "applied" : o.reason ?? "?"; nudgeReasons[k] = (nudgeReasons[k] ?? 0) + 1; }
    const anchorsKept = out.every((e, i) => { const a = e.cmds[0].p, z = e.cmds[e.cmds.length - 1].p, a0 = ends[i].cmds[0].p, z0 = ends[i].cmds[ends[i].cmds.length - 1].p; return a[0] === a0[0] && a[1] === a0[1] && z[z.length - 2] === z0[z0.length - 2] && z[z.length - 1] === z0[z0.length - 1]; });
    const row: Record<string, unknown> = {
      graph: name, role: d.role, level, variant: label, edges: out.length, ms: +ms.toFixed(1),
      through: m.intersectingEdges, hits: ev.hits, crossings: m.crossings, overlap: Math.round(m.overlapLength),
      length: { total: Math.round(m.totalLength), median: Math.round(ev.length.median), p95: Math.round(ev.length.p95) }, bends: m.bends,
      corners: { directional, rounded, waypoints }, detourRatio: { median: +q(ratios, 0.5).toFixed(3), p95: +q(ratios, 0.95).toFixed(3) },
      methods, guard: { evaluated: b?.decisions.length ?? 0, rejected: rejected.length, lostHitReduction: rejected.reduce((s, x) => s + x.deltaHits, 0), avoidedCrossings: rejected.reduce((s, x) => s + x.deltaCross, 0) },
      nudge: nudgeReasons, anchorsKept, nanFree: out.every((e) => e.cmds.every((c) => c.p.every(Number.isFinite))),
    };
    if (label.startsWith("R3q (")) {
      // C3B inputs: which obstacles block which edges, the extra length / corners of the edges they force around,
      // congested channels, fallback hot spots (512 px cells)
      const block = new Map<string, { edges: number; extraLength: number; extraCorners: number }>();
      for (const e of ends) {
        const an = analyzeRoute(e, index);
        const fin = out.find((x) => x.id === e.id)!;
        const extra = analyzeRoute(fin, index).length - an.length, extraC = cornerMetrics(fin.cmds).directional - cornerMetrics(e.cmds).directional;
        for (const o of an.blockers) { const v = block.get(o) ?? { edges: 0, extraLength: 0, extraCorners: 0 }; v.edges++; v.extraLength += extra / an.blockers.length; v.extraCorners += extraC / an.blockers.length; block.set(o, v); }
      }
      row.topBlockers = [...block].sort((a, b) => b[1].edges - a[1].edges).slice(0, 12).map(([id, v]) => ({ id: id.slice(-70), edges: v.edges, extraLength: Math.round(v.extraLength), extraCorners: +v.extraCorners.toFixed(1) }));
      const use = new ChannelUse(); const chan = new Map<string, number>();
      for (const e of out) { const pts = flatten(e.cmds as Cmd[], 8); for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], c = pts[k]; if (Math.abs(a.y - c.y) < 0.5 && Math.abs(a.x - c.x) > 30) chan.set(`h${Math.round(a.y)}`, (chan.get(`h${Math.round(a.y)}`) ?? 0) + 1); else if (Math.abs(a.x - c.x) < 0.5 && Math.abs(a.y - c.y) > 30) chan.set(`v${Math.round(a.x)}`, (chan.get(`v${Math.round(a.x)}`) ?? 0) + 1); } }
      void use;
      row.congestedChannels = [...chan].sort((a, b) => b[1] - a[1]).slice(0, 8);
      const hot = new Map<string, number>();
      for (const it of b!.items) if (it.r.method === "fallback") { const p = analyzeRoute(it.e, index).hits[0]?.at; if (p) { const k = `${Math.floor(p.x / 512)},${Math.floor(p.y / 512)}`; hot.set(k, (hot.get(k) ?? 0) + 1); } }
      row.fallbackHotspots = [...hot].sort((a, b) => b[1] - a[1]).slice(0, 8);
    }
    rows.push(row);
    const g = row.guard as { rejected: number; lostHitReduction: number };
    console.log(`${name.padEnd(22)} ${level.padEnd(6)} ${label.padEnd(30)} thru ${String(m.intersectingEdges).padStart(5)} cross ${String(m.crossings).padStart(8)} overlap ${String(Math.round(m.overlapLength)).padStart(9)} len ${String(Math.round(m.totalLength)).padStart(9)} bends ${String(m.bends).padStart(5)} corners ${String(directional).padStart(5)} rej ${g.rejected} (-${g.lostHitReduction} hits) nudge ${JSON.stringify(nudgeReasons)} ${ms.toFixed(0)}ms`);
  }
}
fs.mkdirSync("raw-c3a2", { recursive: true });
fs.writeFileSync(path.join("raw-c3a2", `${name}${flag === "--tune" ? "-tune" : ""}.json`), JSON.stringify({ graph: name, role: d.role, peakRssMB: Math.round(process.resourceUsage().maxRSS / 1024), rows }, null, 1));
process.exit(0);
