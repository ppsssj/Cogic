// P18-C3C Phase 2: congestion-aware routing arms (raw-c3c/PREREGISTRATION.md) on the product pipeline.
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { measureGeometry, type Obstacle } from "../../../../src/shared/geometryMetrics";
import { ObstacleIndex, routeBatch, cornerMetrics, evaluateRoutes, type BatchConfig, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { flatten, type Cmd } from "../../../../src/shared/pathGeometry";
import { ROUTING_CONFIG, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import type { GraphPayload } from "../../../../src/shared/protocol";
export const est = (id: string) => 90 + 6.5 * (id.replace(/:0$/, "").split(/[\\/]/).pop() ?? "").length;
// the C3A2 refined batch (before C3C adopted R4-A into ROUTING_CONFIG.refined)
const base: BatchConfig = { ...ROUTING_CONFIG.refined, policy: { ...ROUTING_CONFIG.refined.policy, spread: undefined } };
const ARMS: Record<string, BatchConfig | null> = {
  R0: null, R3q: { ...base }, A: { ...base, policy: { ...base.policy, spread: 4 } }, B: { ...base, lanes: "width" }, C: { ...base, border: true },
  ABC: { ...base, policy: { ...base.policy, spread: 4 }, lanes: "width", border: true },
};
/** channels: axis-aligned interior runs on the same rounded line; congested = a line where ≥ 4 distinct routes overlap at one point */
function congestion(fin: RouteEnds[]) {
  const lines = new Map<string, Array<[number, number, string]>>();
  for (const e of fin) {
    const pts = flatten(e.cmds as Cmd[], 8);
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k];
      const h = Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 8, v = Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 8;
      if (!h && !v) continue;
      const key = h ? `h${Math.round(a.y)}` : `v${Math.round(a.x)}`;
      (lines.get(key) ?? lines.set(key, []).get(key)!).push(h ? [Math.min(a.x, b.x), Math.max(a.x, b.x), e.id] : [Math.min(a.y, b.y), Math.max(a.y, b.y), e.id]);
    }
  }
  let congested = 0, maxShare = 0;
  for (const l of lines.values()) {
    const ev: Array<[number, number, string]> = []; for (const [lo, hi, id] of l) { ev.push([lo, 1, id]); ev.push([hi, -1, id]); }
    ev.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const live = new Map<string, number>(); let peak = 0;
    for (const [, d, id] of ev) { live.set(id, (live.get(id) ?? 0) + d); if (!live.get(id)) live.delete(id); peak = Math.max(peak, live.size); }
    if (peak >= 4) congested++; maxShare = Math.max(maxShare, peak);
  }
  return { congested, maxShare };
}
const rows: Record<string, unknown>[] = [];
for (const name of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { role: string; workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph); const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
  const st = groupState(g, "symbol", d.workspaceRoot);
  const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, { aspect: 1.6, revision: 1 }));
  const ends: RouteEnds[] = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot).map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
  const obstacles = routeObstaclesOf(boxes, rowsOf, est); const index = new ObstacleIndex(obstacles);
  const metricObs: Obstacle[] = obstacles.filter((x) => x.kind !== "group").map((x) => ({ id: x.id, box: x.box, owner: x.owner === x.id ? undefined : x.owner }));
  const row: Record<string, unknown> = { graph: name, role: d.role, edges: ends.length };
  for (const [arm, cfg] of Object.entries(ARMS)) {
    const t = performance.now();
    const b = cfg ? routeBatch(ends, index, cfg) : null;
    const ms = Math.round(performance.now() - t);
    const fin = b ? ends.map((e) => ({ ...e, cmds: b.final.get(e.id)! })) : ends;
    const m = measureGeometry(fin.map((e) => ({ id: e.id, cmds: e.cmds, ends: [e.source, e.target] })), metricObs);
    const ev = evaluateRoutes(fin, index);
    let corners = 0; for (const e of fin) corners += cornerMetrics(e.cmds).directional;
    row[arm] = { through: m.intersectingEdges, intersections: m.intersections, crossings: m.crossings, overlap: Math.round(m.overlapLength), length: Math.round(m.totalLength), p95: Math.round(ev.length.p95), corners, bends: m.bends, ...congestion(fin),
      fallback: b ? b.items.filter((i) => i.r.method === "fallback").length : 0, nudged: b ? b.outcomes.filter((o) => o.applied).length : 0, border: b ? b.border.filter((o) => o.applied).length : 0, ms };
    if (process.env.SVG) { fs.mkdirSync("raw-c3c/svg", { recursive: true }); fs.writeFileSync(`raw-c3c/svg/${name}-${arm}.json`, JSON.stringify(fin.map((e) => e.cmds))); }
  }
  rows.push(row);
  const r = row as Record<string, Record<string, number>>;
  console.log(name.padEnd(24), Object.keys(ARMS).map((k) => `${k}: thr ${r[k].through} x ${r[k].crossings} ov ${r[k].overlap} len ${r[k].length} cor ${r[k].corners} cg ${r[k].congested} ${r[k].ms}ms`).join(" | "));
}
fs.mkdirSync("raw-c3c", { recursive: true }); fs.writeFileSync(`raw-c3c/route-${process.env.TAG ?? "main"}.json`, JSON.stringify(rows, null, 1));
process.exit(0);
