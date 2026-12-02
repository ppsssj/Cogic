// P18-C2A ablation: where does a candidate's effect come from — card order inside files, or group order (file groups /
// sub-folders in folders, top folders)? Runs the candidate, then keeps only one part of its orders.
import fs from "node:fs";
import path from "node:path";
import { WEIGHT_PRESETS, candidateOrders, drawnRoutes, groupState, layoutMetrics, layoutWith, makeCtx, prepareGraph, type CandidateConfig, type Orders } from "./lab";
import { canvasLayoutBoxes, type LayoutProfile } from "../../../../src/shared/canvasLayout";
import type { GraphPayload } from "../../../../src/shared/protocol";

const P: LayoutProfile = { aspect: 1.6, revision: 1 };
const cands: Array<[string, CandidateConfig]> = [
  ["C5 hybrid balanced", { id: "hybrid", weights: WEIGHT_PRESETS.balanced, iterations: 4, seed: 1, swap: true }],
  ["C4 force rawSum", { id: "force", weights: WEIGHT_PRESETS.rawSum, iterations: 3, seed: 1, swap: false }],
  ["C2 barycenter+swap", { id: "barycenter", weights: WEIGHT_PRESETS.uniform, iterations: 4, seed: 1, swap: true }],
];
const out: unknown[] = [];
for (const name of (process.argv.slice(2).length ? process.argv.slice(2) : ["anchor-fixture", "demo-d1", "demo-d2", "synthetic-650", "hono-context"])) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph), root = d.workspaceRoot;
  const st = groupState(g, "symbol", root);
  const measure = (orders: Orders) => { const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, root, P, orders)); return layoutMetrics(g, boxes, drawnRoutes(g, boxes, st.files, st.folders, root), P.aspect); };
  const base = measure({});
  for (const [label, cfg] of cands) {
    const { orders } = candidateOrders(makeCtx(g, root), cfg, P, st.files, st.folders);
    for (const [part, o] of [["full", orders], ["cards only", { cards: orders.cards }], ["groups only", { folderItems: orders.folderItems, tops: orders.tops }]] as Array<[string, Orders]>) {
      const m = measure(o);
      const pc = (k: keyof typeof m) => (base[k] ? (((m[k] as number) - (base[k] as number)) / (base[k] as number)) * 100 : 0);
      const row = { graph: name, candidate: label, part, crossings: +pc("crossings").toFixed(1), length: +pc("totalLength").toFixed(1), through: +pc("intersectingEdges").toFixed(1), area: +pc("bboxArea").toFixed(1) };
      out.push(row);
      console.log(`${name.padEnd(15)} ${label.padEnd(20)} ${part.padEnd(12)} cross ${String(row.crossings).padStart(6)}%  len ${String(row.length).padStart(6)}%  thru ${String(row.through).padStart(6)}%  area ${String(row.area).padStart(6)}%`);
    }
  }
}
fs.writeFileSync("raw/ablation.json", JSON.stringify(out, null, 1));
