// P18-C3C R4-D feasibility: which route pairs make the overlap? Overlap length on shared axis lines, split by whether
// the two relations share an endpoint (a fan: natural bundle candidates), connect the same pair of cards in opposite
// directions, or are unrelated (bundling would merge unrelated relations visually).
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { ObstacleIndex, routeBatch, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { flatten, type Cmd } from "../../../../src/shared/pathGeometry";
import { ROUTING_CONFIG, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import type { GraphPayload } from "../../../../src/shared/protocol";
const est = (id: string) => 90 + 6.5 * (id.replace(/:0$/, "").split(/[\/]/).pop() ?? "").length;
const rows: unknown[] = [];
for (const name of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph); const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
  const st = groupState(g, "symbol", d.workspaceRoot);
  const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, { aspect: 1.6, revision: 1 }));
  const ends: RouteEnds[] = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot).map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
  const byId = new Map(ends.map((e) => [e.id, e]));
  const index = new ObstacleIndex(routeObstaclesOf(boxes, rowsOf, est));
  const out: Record<string, unknown> = { graph: name };
  const run = (cfg: typeof ROUTING_CONFIG.refined & Record<string, unknown>) => { const b = routeBatch(ends, index, cfg); return ends.map((e) => ({ ...e, cmds: b.final.get(e.id)! })); };
  const R = { ...ROUTING_CONFIG.refined, policy: { ...ROUTING_CONFIG.refined.policy, spread: undefined } };
  for (const [arm, fin] of [["R0", ends], ["R3q", run(R)], ["A", run({ ...R, policy: { ...R.policy, spread: 4 } })], ["ABC", run({ ...R, policy: { ...R.policy, spread: 4 }, lanes: "width", border: true } as never)]] as const) {
    const lines = new Map<string, Array<[number, number, string]>>();
    for (const e of fin) { const pts = flatten(e.cmds as Cmd[], 8); for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k]; const h = Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 1, v = Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 1; if (!h && !v) continue; const key = h ? `h${Math.round(a.y)}` : `v${Math.round(a.x)}`; (lines.get(key) ?? lines.set(key, []).get(key)!).push(h ? [Math.min(a.x, b.x), Math.max(a.x, b.x), e.id] : [Math.min(a.y, b.y), Math.max(a.y, b.y), e.id]); } }
    const sum = { fan: 0, opposite: 0, unrelated: 0 };
    for (const l of lines.values()) {
      l.sort((p, q) => p[0] - q[0]);
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j][0] < l[i][1]; j++) {
        if (l[i][2] === l[j][2]) continue;
        const ov = Math.min(l[i][1], l[j][1]) - l[j][0]; if (ov <= 0) continue;
        const a = byId.get(l[i][2])!, b = byId.get(l[j][2])!;
        const kind = (a.source === b.target && a.target === b.source) ? "opposite" : (a.source === b.source || a.target === b.target) ? "fan" : "unrelated";
        sum[kind] += ov;
      }
    }
    const tot = sum.fan + sum.opposite + sum.unrelated;
    out[arm] = { total: Math.round(tot), unrelated: Math.round(sum.unrelated), fan: Math.round(sum.fan), fanPct: +(100 * sum.fan / tot).toFixed(1), oppositePct: +(100 * sum.opposite / tot).toFixed(1), unrelatedPct: +(100 * sum.unrelated / tot).toFixed(1) };
  }
  rows.push(out); console.log(JSON.stringify(out));
}
fs.writeFileSync(`raw-c3c/bundle-feasibility${process.env.TAG ?? ""}.json`, JSON.stringify(rows, null, 1));
process.exit(0);
