// P18-C3C Phase 1: per-unit step durations of the refined batch (which units exceed 8 ms, and why).
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { ObstacleIndex, refineRoute, selectAndNudgeSteps, type BatchOutput, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { ROUTING_CONFIG, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import type { GraphPayload } from "../../../../src/shared/protocol";
const rows: unknown[] = [];
for (const name of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph); const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
  const st = groupState(g, "symbol", d.workspaceRoot);
  const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, { aspect: 1.6, revision: 1 }));
  const ends: RouteEnds[] = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot).map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
  const index = new ObstacleIndex(routeObstaclesOf(boxes, rowsOf)); const cfg = ROUTING_CONFIG.refined;
  const refine: number[] = [];
  const items = ends.map((e) => { const t = performance.now(); const r = refineRoute(e, index, cfg.policy); refine.push(performance.now() - t); return { e, r }; });
  const out: BatchOutput = { decisions: [], outcomes: [], final: new Map() };
  const gen = selectAndNudgeSteps(items, index, cfg, out);
  const by = new Map<string, number[]>();
  let label: string | undefined = "start";
  for (;;) { const t = performance.now(); const n = gen.next(); const ms = performance.now() - t; (by.get(label ?? "?") ?? by.set(label ?? "?", []).get(label ?? "?")!).push(ms); if (n.done) break; label = n.value ?? "?"; }
  const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(2); };
  const row = { graph: name, edges: ends.length, refine: { n: refine.length, p99: q(refine, 0.99), max: q(refine, 1), over8: refine.filter((x) => x > 8).length }, steps: Object.fromEntries([...by].map(([k, a]) => [k, { n: a.length, total: Math.round(a.reduce((x, y) => x + y, 0)), p99: q(a, 0.99), max: q(a, 1), over8: a.filter((x) => x > 8).length }])) };
  rows.push(row); console.log(JSON.stringify(row));
}
fs.mkdirSync("raw-c3c", { recursive: true }); fs.writeFileSync(`raw-c3c/steps-${process.env.TAG ?? "before"}.json`, JSON.stringify(rows, null, 1));
process.exit(0);
