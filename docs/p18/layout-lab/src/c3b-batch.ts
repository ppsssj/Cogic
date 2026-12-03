// P18-C3B Phase 1 lab check: the refiner in 8 ms slices (resumable select + nudge) gives exactly the synchronous
// routeBatch result on real graphs; slice / step durations and the time of the one swap.
import fs from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { ObstacleIndex, routeBatch, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { ROUTING_CONFIG, RouteRefiner, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import type { GraphPayload } from "../../../../src/shared/protocol";
const P = { aspect: 1.6, revision: 1 };
const rows: unknown[] = [];
for (const name of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph);
  const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
  const st = groupState(g, "symbol", d.workspaceRoot);
  const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, P));
  const ends: RouteEnds[] = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot).map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
  let t0 = performance.now();
  const sync = routeBatch(ends, new ObstacleIndex(routeObstaclesOf(boxes, rowsOf)), ROUTING_CONFIG.refined);
  const syncMs = performance.now() - t0;
  const r = new RouteRefiner(boxes, rowsOf, ROUTING_CONFIG.refined, () => performance.now());
  for (const e of ends) r.route(e.id, e.id, () => e.cmds, e.source, e.target, e.sameCard);
  const slices: number[] = []; t0 = performance.now(); let swaps = 0;
  while (r.pending) { const s = performance.now(); if (r.drain(8)) swaps++; slices.push(performance.now() - s); }
  const wall = performance.now() - t0;
  let diff = 0; for (const e of ends) if (JSON.stringify(r.route(e.id, e.id, () => e.cmds, e.source, e.target, e.sameCard).cmds) !== JSON.stringify(sync.final.get(e.id))) diff++;
  slices.sort((a, b) => a - b);
  const hash = createHash("sha256").update(JSON.stringify(ends.map((e) => [e.id, sync.final.get(e.id)]))).digest("hex").slice(0, 16);
  const row = { graph: name, hash, edges: ends.length, identical: diff === 0, differing: diff, swaps, syncMs: Math.round(syncMs), slicedWorkMs: Math.round(r.stats.refineMs + r.stats.batchWorkMs), slices: slices.length, sliceP50: +slices[Math.floor(slices.length / 2)].toFixed(1), sliceP99: +slices[Math.floor(slices.length * 0.99)].toFixed(1), sliceMax: +slices[slices.length - 1].toFixed(1), over8: slices.filter((x) => x > 8.5).length, over50: slices.filter((x) => x > 50).length, maxEdgeMs: +r.stats.maxEdgeMs.toFixed(1), maxStepMs: +r.stats.maxStepMs.toFixed(1), batchSlices: r.stats.batchSlices, wallMs: Math.round(wall) };
  rows.push(row); console.log(JSON.stringify(row));
}
fs.mkdirSync("raw-c3b", { recursive: true });
fs.mkdirSync(process.env.OUTDIR ?? "raw-c3b", { recursive: true }); fs.writeFileSync(path.join(process.env.OUTDIR ?? "raw-c3b", "batch.json"), JSON.stringify(rows, null, 1));
process.exit(0);
