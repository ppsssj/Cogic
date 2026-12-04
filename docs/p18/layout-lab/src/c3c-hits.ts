// P18-C3C Phase 2 diagnosis: after the product refined batch, what kind of obstacle do the remaining hits touch, and
// how many are a route riding along an obstacle border (within the 2 px inset band) rather than crossing it?
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { ObstacleIndex, analyzeRoute, routeBatch, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { flatten, type Cmd } from "../../../../src/shared/pathGeometry";
import { ROUTING_CONFIG, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import type { GraphPayload } from "../../../../src/shared/protocol";
const est = (id: string) => 90 + 6.5 * (id.replace(/:0$/, "").split(/[\/]/).pop() ?? "").length;
for (const name of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph); const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
  const st = groupState(g, "symbol", d.workspaceRoot);
  const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, { aspect: 1.6, revision: 1 }));
  const ends: RouteEnds[] = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot).map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
  const index = new ObstacleIndex(routeObstaclesOf(boxes, rowsOf, est));
  for (const [arm, fin] of [["R0", ends], ["R3q", (() => { const b = routeBatch(ends, index, ROUTING_CONFIG.refined); return ends.map((e) => ({ ...e, cmds: b.final.get(e.id)! })); })()]] as const) {
    const kinds: Record<string, number> = {}; let border = 0, crossing = 0, routes = 0, ownCard = 0;
    for (const e of fin) {
      const pts = flatten(e.cmds as Cmd[], 8); const an = analyzeRoute(e, index, pts);
      const foreign = an.hits.filter((h) => !h.own); if (foreign.length) routes++;
      for (const h of an.hits) {
        const key = `${h.own ? "own" : "foreign"}-${h.kind}`; kinds[key] = (kinds[key] ?? 0) + 1;
        if (h.own) { ownCard++; continue; }
        // border-riding: the hit point lies within 6 px of the obstacle's border
        const o = index.byId.get(h.obstacle)!.box; const p = h.at;
        const dEdge = Math.min(Math.abs(p.x - o.x), Math.abs(p.x - o.x - o.w), Math.abs(p.y - o.y), Math.abs(p.y - o.y - o.h));
        if (dEdge <= 6) border++; else crossing++;
      }
    }
    console.log(name.padEnd(24), arm.padEnd(4), "routes with foreign hits", routes, "| foreign near border", border, "deep", crossing, "| own re-entry", ownCard, "|", JSON.stringify(kinds));
  }
}
process.exit(0);
