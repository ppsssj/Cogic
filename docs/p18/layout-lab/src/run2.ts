// P18-C2A2 runner: one process per (graph, family) so peak RSS is attributable. Usage:
//   node build/run2.mjs <graph> <family> [levels=symbol,file]
// families: c0 | c5lite | c4order | c4direct | wfact | c6 | c7
// Writes raw2/<graph>/<family>.json. Seeds and weight lists are fixed here BEFORE any validation run (pre-registered).
import fs from "node:fs";
import path from "node:path";
import { WEIGHT_PRESETS, prepareGraph, run, type CandidateConfig, type Level, type WeightOptions } from "./lab";
import { c5lite, compactDesired, compose, directForce, elkDesired, envOf, fcoseDesired, hardCheck, meanDisplacement, measure, rawBoxes, stageCardsLegal, type Env } from "./lab2";
import type { GraphPayload } from "../../../../src/shared/protocol";
import type { LayoutBox } from "../../../../src/shared/layoutTransition";

const [graphName, family, levelsArg] = process.argv.slice(2);
const levels = (levelsArg ?? "symbol,file").split(",") as Level[];
const PROFILE = { aspect: 1.6, revision: 1 };
const LARGE = new Set(["vite-server", "synthetic-650"]);
const SEEDS = LARGE.has(graphName) ? [1, 2, 3] : [1, 2, 3, 4, 5];
const TIME_CAP_MS = 120000;
const data = JSON.parse(fs.readFileSync(path.join("graphs", `${graphName}.json`), "utf8")) as { name: string; role: string; workspaceRoot: string; graph: GraphPayload };
const graph = prepareGraph(data.graph);
const rows: Record<string, unknown>[] = [];

const W = (k: string): WeightOptions => WEIGHT_PRESETS[k];
const SEMANTIC: Record<string, WeightOptions["weights"]> = { uniform: WEIGHT_PRESETS.uniform.weights, calls: WEIGHT_PRESETS.calls.weights, dataflow: WEIGHT_PRESETS.dataflow.weights, balanced: WEIGHT_PRESETS.balanced.weights };

function emit(env: Env, label: string, boxes: Map<string, LayoutBox>, extra: Record<string, unknown>, c0Ids?: string[]) {
  const t0 = performance.now();
  const m = measure(env, boxes);
  const hc = hardCheck(env.tree, boxes);
  const row = { graph: graphName, role: data.role, level: env.level, label, ...extra, metricMs: Math.round(performance.now() - t0), metrics: m.metrics, hard: hc, relations: m.relationIds.length, relationSetEqual: c0Ids ? m.relationIds.join() === c0Ids.join() : true,
    centers: Object.fromEntries([...boxes].filter(([, b]) => b.kind !== "code" || boxes.size < 3000).map(([id, b]) => [id, [Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h)]])) };
  rows.push(row);
  const x = m.metrics;
  console.log(`${graphName.padEnd(14)} ${env.level.padEnd(6)} ${label.padEnd(34)} cross ${String(x.crossings).padStart(8)} len ${String(Math.round(x.totalLength)).padStart(9)} thru ${String(x.intersectingEdges).padStart(5)} bends ${String(x.bends).padStart(5)} area ${(x.bboxArea / 1e6).toFixed(1).padStart(7)}M gap ${Math.round(x.minGap)} hard ${hc.ok ? "ok" : JSON.stringify(hc)} rel ${row.relationSetEqual ? "=" : "DIFF"} ${extra.layoutMs ?? ""}ms`);
  if (Number(extra.layoutMs ?? 0) > TIME_CAP_MS) console.log(`  !! over ${TIME_CAP_MS} ms`);
  return m;
}

/** Stages of a coordinate candidate: S1 simulation, S2 cards legalized, S3 groups contained, S4 final. */
function stages(env: Env, desired: Map<string, { x: number; y: number }>) {
  const finalC = compose(env.tree, desired);
  const s1 = rawBoxes(env.tree, desired);
  const s2 = stageCardsLegal(env.tree, desired, finalC);
  const s3 = compose(env.tree, desired, { legalizeRoot: false }).boxes;
  const out: Record<string, unknown> = {};
  const tc = performance.now();
  const compacted = compose(env.tree, compactDesired(env.tree, desired));
  const compactMs = Math.round(performance.now() - tc);
  const list: Array<[string, Map<string, LayoutBox>]> = [["S1 simulation", s1], ["S2 cards legalized", s2], ["S3 groups contained", s3], ["S4 final", finalC.boxes], ["S5 compacted", compacted.boxes]];
  let prev: Map<string, LayoutBox> | null = null;
  for (const [name, b] of list) {
    const m = measure(env, b).metrics;
    out[name] = { crossings: m.crossings, totalLength: Math.round(m.totalLength), through: m.intersectingEdges, nodeOverlaps: m.nodeOverlaps, groupOverlaps: m.groupOverlaps, area: Math.round(m.bboxArea), dispFromPrev: prev ? Math.round(meanDisplacement(prev, b)) : 0 };
    prev = b;
  }
  return { final: finalC, compacted, compactMs, stages: out };
}

const main = async () => {
  for (const level of levels) {
    const env = envOf(graph, data.workspaceRoot, level, PROFILE);
    const c0 = measure(env, env.boxes0);
    const c0Ids = c0.relationIds;
    if (family === "c0") emit(env, "C0 baseline", env.boxes0, { layoutMs: 0 }, c0Ids);
    if (family === "c5lite") {
      const t0 = performance.now(); const r = c5lite(env); const ms = Math.round(performance.now() - t0);
      const full = emit(env, "C5-lite (local guard)", r.boxes, { layoutMs: ms, rejectedContainers: r.rejected.length }, c0Ids).metrics;
      const cards = emit(env, "B card order only", r.boxesCardsOnly, { layoutMs: ms }, c0Ids).metrics;
      // global guard: no worse than C0 in crossings AND through-node edges, else B, else C0
      const ok = (m: typeof full) => m.crossings <= c0.metrics.crossings && m.intersectingEdges <= c0.metrics.intersectingEdges;
      const pick = ok(full) ? "C5-lite" : ok(cards) ? "B card order only" : "C0 (fallback)";
      const boxes = pick === "C5-lite" ? r.boxes : pick === "C0 (fallback)" ? env.boxes0 : r.boxesCardsOnly;
      emit(env, "C5-lite guarded (global)", boxes, { layoutMs: ms, chosen: pick }, c0Ids);
    }
    if (family === "c4order" || family === "c4direct") {
      const cfgs: Array<[string, WeightOptions, number, number]> = [];
      for (const w of ["uniform", "rawSum"]) for (const s of SEEDS) cfgs.push([`${w} seed${s}`, W(w), 3, s]);
      for (const w of ["uniform", "rawSum"]) cfgs.push([`${w} seed1 it1`, W(w), 1, 1]);
      if (level === "file") cfgs.splice(0, cfgs.length, ...cfgs.filter(([l]) => /seed1$|seed2$|seed3$|it1/.test(l)));
      for (const [label, weights, iterations, seed] of cfgs) {
        const t0 = performance.now();
        if (family === "c4order") {
          const cfg: CandidateConfig = { id: "force", weights, iterations, seed, swap: false };
          const r = run(graph, data.workspaceRoot, cfg, level, PROFILE);
          emit(env, `C4-Order ${label}`, r.boxes, { layoutMs: Math.round(performance.now() - t0), seed, weights: label.split(" ")[0], iterations }, c0Ids);
        } else {
          const r = directForce(env, { weights, iterations, seed });
          const ms = Math.round(performance.now() - t0);
          const st = stages(env, r.desired);
          emit(env, `C4-Direct ${label}`, st.final.boxes, { layoutMs: ms, seed, weights: label.split(" ")[0], iterations, stages: st.stages }, c0Ids);
          emit(env, `C4-Direct+compact ${label}`, st.compacted.boxes, { layoutMs: ms + st.compactMs, seed, weights: label.split(" ")[0], iterations }, c0Ids);
        }
      }
    }
    if (family === "wfact" && level === "symbol") {
      const seeds = SEEDS.slice(0, 3);
      for (const mult of ["pair", "sum", "log"] as const) for (const dn of [false, true]) for (const [sn, sw] of Object.entries(SEMANTIC)) for (const s of seeds) {
        const t0 = performance.now(); const r = directForce(env, { weights: { weights: sw, multiplicity: mult, degreeNormalize: dn }, iterations: 3, seed: s });
        emit(env, `WF ${mult}${dn ? "+dn" : ""} ${sn} seed${s}`, compose(env.tree, compactDesired(env.tree, r.desired)).boxes, { layoutMs: Math.round(performance.now() - t0), mult, degNorm: dn, semantic: sn, seed: s }, c0Ids);
      }
      for (const cap of [2, 4]) for (const s of seeds) {
        const t0 = performance.now(); const r = directForce(env, { weights: { weights: SEMANTIC.uniform, multiplicity: "sum", degreeNormalize: false, cap }, iterations: 3, seed: s });
        emit(env, `WF sum cap${cap} uniform seed${s}`, compose(env.tree, compactDesired(env.tree, r.desired)).boxes, { layoutMs: Math.round(performance.now() - t0), mult: `sum cap${cap}`, degNorm: false, semantic: "uniform", seed: s }, c0Ids);
      }
    }
    if (family === "c6") {
      for (const s of SEEDS.slice(0, level === "file" ? 3 : SEEDS.length)) {
        const t0 = performance.now();
        const r = await fcoseDesired(env, s, W("uniform"));
        const ms = Math.round(performance.now() - t0);
        const st = stages(env, r.desired);
        emit(env, `C6 fCoSE seed${s}`, st.final.boxes, { layoutMs: ms, libMs: Math.round(r.libMs), seed: s, stages: st.stages }, c0Ids);
        emit(env, `C6 fCoSE+compact seed${s}`, st.compacted.boxes, { layoutMs: ms + st.compactMs, libMs: Math.round(r.libMs), seed: s }, c0Ids);
      }
      // reproducibility: same seed twice
      const a = await fcoseDesired(env, 1, W("uniform")), b = await fcoseDesired(env, 1, W("uniform"));
      rows.push({ graph: graphName, level, label: "C6 reproducibility seed1 x2", maxDelta: Math.max(...[...a.desired].map(([id, p]) => Math.hypot(p.x - b.desired.get(id)!.x, p.y - b.desired.get(id)!.y))) });
    }
    if (family === "c7") {
      for (const [label, o] of [["C7 ELK layered RIGHT", {}], ["C7 ELK layered RIGHT no model order", { modelOrder: false }], ["C7 ELK layered DOWN", { direction: "DOWN" }]] as Array<[string, { direction?: string; modelOrder?: boolean }]>) {
        const t0 = performance.now();
        try {
          const r = await elkDesired(env, o);
          const ms = Math.round(performance.now() - t0);
          const st = stages(env, r.desired);
          emit(env, label, st.final.boxes, { layoutMs: ms, libMs: Math.round(r.libMs), elkEdges: r.elkEdges, stages: st.stages }, c0Ids);
          emit(env, `${label} +compact`, st.compacted.boxes, { layoutMs: ms + st.compactMs, libMs: Math.round(r.libMs) }, c0Ids);
        } catch (e) { rows.push({ graph: graphName, level, label, error: String(e).slice(0, 400) }); console.log(`${label} ERROR ${String(e).slice(0, 200)}`); }
      }
      const a = await elkDesired(env, {}), b = await elkDesired(env, {});
      rows.push({ graph: graphName, level, label: "C7 reproducibility x2", maxDelta: Math.max(...[...a.desired].map(([id, p]) => Math.hypot(p.x - b.desired.get(id)!.x, p.y - b.desired.get(id)!.y))) });
    }
  }
  const ru = process.resourceUsage();
  const outDir = path.join("raw2", graphName); fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${family}.json`), JSON.stringify({ graph: graphName, role: data.role, family, peakRssMB: Math.round(ru.maxRSS / 1024), rows }));
  console.log(`## ${graphName} ${family} peak RSS ${Math.round(ru.maxRSS / 1024)} MB`);
};
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); }); // cytoscape keeps a timer alive
