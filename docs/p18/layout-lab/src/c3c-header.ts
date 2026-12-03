// P18-C3C Phase 1: does the header obstacle's width (upper bound vs an estimate of the drawn width) change refined
// routing? Metric obstacles use the estimated drawn width in both arms (closest to what is drawn).
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { measureGeometry, type Obstacle } from "../../../../src/shared/geometryMetrics";
import { ObstacleIndex, routeBatch, cornerMetrics, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { ROUTING_CONFIG, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import type { GraphPayload } from "../../../../src/shared/protocol";
/** drawn header width estimate, fitted on the typeorm live probe (13 folder headers, ±20 px): 90 + 6.5 px per name character */
const estimate = (id: string) => { const name = id.replace(/:0$/, "").split(/[\/]/).pop() ?? ""; return 90 + 6.5 * name.length; };
const rows: unknown[] = [];
for (const name of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph); const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
  const st = groupState(g, "symbol", d.workspaceRoot);
  const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, { aspect: 1.6, revision: 1 }));
  const ends: RouteEnds[] = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot).map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
  const metricObs: Obstacle[] = routeObstaclesOf(boxes, rowsOf, estimate).filter((x) => x.kind !== "group").map((x) => ({ id: x.id, box: x.box, owner: x.owner === x.id ? undefined : x.owner }));
  const row: Record<string, unknown> = { graph: name };
  for (const [arm, hw] of [["canonical", null], ["upper", undefined], ["estimate", estimate]] as const) {
    const t = performance.now();
    const fin = arm === "canonical" ? ends : (() => { const b = routeBatch(ends, new ObstacleIndex(routeObstaclesOf(boxes, rowsOf, hw ?? undefined)), ROUTING_CONFIG.refined); return ends.map((e) => ({ ...e, cmds: b.final.get(e.id)! })); })();
    const m = measureGeometry(fin.map((e) => ({ id: e.id, cmds: e.cmds, ends: [e.source, e.target] })), metricObs);
    let corners = 0; for (const e of fin) corners += cornerMetrics(e.cmds).directional;
    row[arm] = { through: m.intersectingEdges, crossings: m.crossings, overlap: Math.round(m.overlapLength), length: Math.round(m.totalLength), bends: m.bends, corners, ms: Math.round(performance.now() - t) };
  }
  rows.push(row); console.log(JSON.stringify(row));
}
fs.mkdirSync("raw-c3c", { recursive: true }); fs.writeFileSync("raw-c3c/header-width.json", JSON.stringify(rows, null, 1));
process.exit(0);
