import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { ObstacleIndex, analyzeRoute, routeBatch, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { flatten, type Cmd } from "../../../../src/shared/pathGeometry";
import { ROUTING_CONFIG, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import type { GraphPayload } from "../../../../src/shared/protocol";
const est = (id: string) => 90 + 6.5 * (id.replace(/:0$/, "").split(/[\/]/).pop() ?? "").length;
const name = process.argv[2];
const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
const g = prepareGraph(d.graph); const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
const st = groupState(g, "symbol", d.workspaceRoot);
const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, { aspect: 1.6, revision: 1 }));
const ends: RouteEnds[] = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot).map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
const index = new ObstacleIndex(routeObstaclesOf(boxes, rowsOf, est));
const b = routeBatch(ends, index, ROUTING_CONFIG.refined);
const stat: Record<string, number> = {};
let shown = 0;
for (const e of ends) {
  const cmds = b.final.get(e.id)!; const pts = flatten(cmds, 8); const an = analyzeRoute({ ...e, cmds }, index, pts);
  for (const h of an.hits.filter((x) => !x.own)) {
    const o = index.byId.get(h.obstacle)!.box; const p = h.at;
    const dEdge = Math.min(Math.abs(p.x - o.x), Math.abs(p.x - o.x - o.w), Math.abs(p.y - o.y), Math.abs(p.y - o.y - o.h));
    if (dEdge > 6) { stat.deep = (stat.deep ?? 0) + 1; continue; }
    // segment at the hit
    let k = 1, bd = Infinity; for (let i = 1; i < pts.length; i++) { const m = { x: (pts[i - 1].x + pts[i].x) / 2, y: (pts[i - 1].y + pts[i].y) / 2 }; const dd = Math.hypot(m.x - p.x, m.y - p.y); if (dd < bd) { bd = dd; k = i; } }
    const a = pts[k - 1], c = pts[k]; const axis = Math.abs(a.x - c.x) < 0.5 ? "v" : Math.abs(a.y - c.y) < 0.5 ? "h" : "diag";
    const interior = k > an.head && k <= an.tail ? "interior" : "stub";
    const key = `${h.kind}-${axis}-${interior}-${cmds === e.cmds ? "canonical" : "refined"}`; stat[key] = (stat[key] ?? 0) + 1;
    if (shown < 3 && axis === "diag") { shown++; console.log("diag sample", h.kind, JSON.stringify(cmds.slice(0, 6))); }
  }
}
console.log(name, JSON.stringify(stat));
process.exit(0);
