// P18-C2B performance, product path (G0, non-exhaustive, budget on), measured ALONE (no other batch running):
// 1 warm-up + 5 runs per graph; median per stage. Also the time to apply stored orders to a layout (cache path).
import fs from "node:fs";
import path from "node:path";
import { prepareGraph } from "./lab";
import { computeRelationOrders, levelState } from "../../../../src/shared/relationOrder";
import { canvasLayoutBoxes, computeCanvasLayout } from "../../../../src/shared/canvasLayout";
import type { GraphPayload } from "../../../../src/shared/protocol";

const P = { aspect: 1.6, revision: 1 };
const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return +s[Math.floor(s.length / 2)].toFixed(1); };
const rows: unknown[] = [];
for (const name of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
  const graph = prepareGraph(d.graph);
  const runs: Array<{ total: number; timings: Record<string, number>; decision: string; reason: string }> = [];
  let last = null as ReturnType<typeof computeRelationOrders> | null;
  for (let i = 0; i < 6; i++) {
    const t0 = performance.now();
    const r = computeRelationOrders({ graph, root: d.workspaceRoot, profile: P, mode: "guarded", now: () => performance.now() });
    const total = performance.now() - t0;
    if (i > 0) runs.push({ total, timings: r.timings, decision: r.decision, reason: r.reason });
    last = r;
  }
  const stages = [...new Set(runs.flatMap((r) => Object.keys(r.timings)))];
  const st = levelState(graph, "symbol", d.workspaceRoot);
  const apply: number[] = [], base: number[] = [];
  for (let i = 0; i < 6; i++) {
    let t = performance.now(); canvasLayoutBoxes(graph, computeCanvasLayout(graph, st.files, st.folders, d.workspaceRoot, P)); base.push(performance.now() - t);
    t = performance.now(); canvasLayoutBoxes(graph, computeCanvasLayout(graph, st.files, st.folders, d.workspaceRoot, P, last?.orders ?? last?.candidates?.c5lite ?? null)); apply.push(performance.now() - t);
  }
  const row = { graph: name, nodes: graph.nodes.length, relations: graph.edges.length, decision: runs[0].decision, reason: runs[0].reason, totalMedianMs: med(runs.map((r) => r.total)), totalMinMs: +Math.min(...runs.map((r) => r.total)).toFixed(1), totalMaxMs: +Math.max(...runs.map((r) => r.total)).toFixed(1), stagesMedianMs: Object.fromEntries(stages.map((k) => [k, med(runs.map((r) => r.timings[k] ?? 0))])), layoutSymbolMs: { original: med(base.slice(1)), withOrders: med(apply.slice(1)) }, peakRssMB: Math.round(process.resourceUsage().maxRSS / 1024) };
  rows.push(row);
  console.log(JSON.stringify(row));
}
fs.mkdirSync("raw-c2b", { recursive: true });
fs.writeFileSync(path.join("raw-c2b", "perf.json"), JSON.stringify(rows, null, 1));
