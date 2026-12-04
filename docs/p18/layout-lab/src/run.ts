// P18-C2A batch runner (Node): every candidate on every graph, Symbol and File levels, the same pipeline.
// Writes raw/<graph>.json (all metrics per run) and prints one summary line per run.
import fs from "node:fs";
import path from "node:path";
import { WEIGHT_PRESETS, baselineIdentity, groupState, prepareGraph, run, type CandidateConfig, type Level } from "./lab";
import type { GraphPayload } from "../../../../src/shared/protocol";
import type { LayoutProfile } from "../../../../src/shared/canvasLayout";

const dir = process.env.GRAPHS ?? "graphs";
const out = process.env.OUT ?? "raw";
fs.mkdirSync(out, { recursive: true });
const PROFILE: LayoutProfile = { aspect: Number(process.env.ASPECT ?? 1.6), revision: 1 };
const only = process.argv.slice(2);
const TIME_CAP_MS = 120000;

const configs: Array<{ label: string; cfg: CandidateConfig }> = [
  { label: "C0 baseline", cfg: { id: "baseline", weights: WEIGHT_PRESETS.uniform, iterations: 0, seed: 1, swap: false } },
  { label: "C2 barycenter", cfg: { id: "barycenter", weights: WEIGHT_PRESETS.uniform, iterations: 4, seed: 1, swap: false } },
  { label: "C2 barycenter+swap", cfg: { id: "barycenter", weights: WEIGHT_PRESETS.uniform, iterations: 4, seed: 1, swap: true } },
  { label: "C1 layered", cfg: { id: "layered", weights: WEIGHT_PRESETS.uniform, iterations: 1, seed: 1, swap: false } },
  ...[1, 2, 3, 4, 5].map((seed) => ({ label: `C3 force seed${seed}`, cfg: { id: "force" as const, weights: WEIGHT_PRESETS.uniform, iterations: 3, seed, swap: false } })),
  ...Object.keys(WEIGHT_PRESETS).filter((k) => k !== "uniform").map((k) => ({ label: `C4 force ${k}`, cfg: { id: "force" as const, weights: WEIGHT_PRESETS[k], iterations: 3, seed: 1, swap: false } })),
  ...[0.25, 1, 4].map((c) => ({ label: `C4 sens calls=${c}`, cfg: { id: "force" as const, weights: { ...WEIGHT_PRESETS.balanced, weights: { ...WEIGHT_PRESETS.balanced.weights, calls: c } }, iterations: 3, seed: 1, swap: false } })),
  { label: "C5 hybrid balanced", cfg: { id: "hybrid", weights: WEIGHT_PRESETS.balanced, iterations: 4, seed: 1, swap: true } },
  { label: "C5 hybrid uniform", cfg: { id: "hybrid", weights: WEIGHT_PRESETS.uniform, iterations: 4, seed: 1, swap: true } },
];

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as { name: string; role: string; workspaceRoot: string; graph: GraphPayload };
  if (only.length && !only.includes(data.name)) continue;
  const graph = prepareGraph(data.graph);
  const root = data.workspaceRoot;
  const result: Record<string, unknown> = { name: data.name, role: data.role, profile: PROFILE, identity: {}, runs: [] as unknown[] };
  for (const level of ["symbol", "file"] as Level[]) {
    const st = groupState(graph, level, root);
    (result.identity as Record<string, string[]>)[level] = baselineIdentity(graph, root, PROFILE, st.files, st.folders);
  }
  for (const level of ["symbol", "file"] as Level[]) {
    for (const { label, cfg } of configs) {
      if (level === "file" && /force seed[2-5]|C4/.test(label)) continue; // File level: base candidates only
      const heap0 = process.memoryUsage().heapUsed;
      const t0 = performance.now();
      const r = run(graph, root, cfg, level, PROFILE);
      const ms = performance.now() - t0;
      const heapMB = Math.round((process.memoryUsage().heapUsed - heap0) / 1048576);
      const row = { graph: data.name, role: data.role, level, label, layoutMs: Math.round(r.layoutMs), totalMs: Math.round(ms), heapDeltaMB: heapMB, metrics: r.metrics, relations: r.relationIds.length, centers: Object.fromEntries([...r.boxes].filter(([, b]) => b.kind === "code").map(([id, b]) => [id, [Math.round(b.x + b.w / 2), Math.round(b.y + b.h / 2)]])) };
      (result.runs as unknown[]).push(row);
      const m = r.metrics;
      console.log(`${data.name.padEnd(15)} ${level.padEnd(6)} ${label.padEnd(24)} cross ${String(m.crossings).padStart(6)} len ${String(Math.round(m.totalLength)).padStart(8)} p95 ${String(Math.round(m.p95Length)).padStart(5)} hit ${String(m.intersectingEdges).padStart(4)} ovl ${String(Math.round(m.overlapLength)).padStart(7)} area ${(m.bboxArea / 1e6).toFixed(1).padStart(6)}M aspMiss ${m.aspectMiss.toFixed(2)} nodeOv ${m.nodeOverlaps} grpOv ${m.groupOverlaps} rel ${r.relationIds.length} ${Math.round(ms)}ms`);
      if (ms > TIME_CAP_MS) console.log(`  !! ${label} over the ${TIME_CAP_MS} ms cap`);
    }
  }
  fs.writeFileSync(path.join(out, `${data.name}.json`), JSON.stringify(result));
}
