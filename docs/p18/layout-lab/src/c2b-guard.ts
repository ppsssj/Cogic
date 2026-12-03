// P18-C2B guard validation: the product module (src/shared/relationOrder.ts) with G0 and G1 on one graph, levels
// Symbol / File / Folder, stage timings (performance.now), peak RSS. Writes raw-c2b/<graph>.json.
// Usage: node build/c2b-guard.mjs <graph> [--ignore-budget]
import fs from "node:fs";
import path from "node:path";
import { prepareGraph } from "./lab";
import { computeRelationOrders, type GuardPolicy } from "../../../../src/shared/relationOrder";
import type { GraphPayload } from "../../../../src/shared/protocol";

const [name, flag] = process.argv.slice(2);
const PROFILE = { aspect: 1.6, revision: 1 };
const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { role: string; workspaceRoot: string; graph: GraphPayload };
const graph = prepareGraph(d.graph);
const out: Record<string, unknown> = { graph: name, role: d.role, nodes: graph.nodes.length, relations: graph.edges.length, runs: [] as unknown[] };
for (const policy of ["G0", "G1"] as GuardPolicy[]) for (const mode of ["guarded", "cards"] as const) {
  const t0 = performance.now();
  const r = computeRelationOrders({ graph, root: d.workspaceRoot, profile: PROFILE, mode, policy, now: () => performance.now(), ignoreBudget: flag === "--ignore-budget", exhaustive: true });
  const totalMs = performance.now() - t0;
  const q = Object.fromEntries(Object.entries(r.quality).map(([lv, v]) => [lv, Object.fromEntries(Object.entries(v!).map(([c, m]) => [c, { ...m, relationIds: m.relationIds.length }]))]));
  (out.runs as unknown[]).push({ policy, mode, decision: r.decision, reason: r.reason, failures: r.failures, rejectedContainers: r.rejectedContainers, quality: q, timings: Object.fromEntries(Object.entries(r.timings).map(([k, v]) => [k, Math.round(v)])), totalMs: Math.round(totalMs) });
  console.log(name, policy, mode, r.decision, r.reason, Math.round(totalMs) + "ms", r.failures.map((f) => `${f.level}/${f.candidate}/${f.gate} ${Math.round(f.value)}>${Math.round(f.limit)}`).join("; "));
}
out.peakRssMB = Math.round(process.resourceUsage().maxRSS / 1024);
fs.mkdirSync("raw-c2b", { recursive: true });
fs.writeFileSync(path.join("raw-c2b", `${name}${flag ? "-nobudget" : ""}.json`), JSON.stringify(out, null, 1));
console.log("## peak RSS", out.peakRssMB, "MB");
