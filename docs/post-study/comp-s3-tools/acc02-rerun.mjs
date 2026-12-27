// Post-study re-run of the ACC-02 cases against a given build (same analyzer call and scorer as the frozen v0.3 run; the freeze runner itself is not used or changed).
// Usage: node run.mjs BUILD_OUT OUT_DIR
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
import { aggregateV03 } from "./v03/scorer/score-v03.mjs";
const [, , BUILD, OUT] = process.argv; const ACC = "C:/dev/FSE-comp03/comparison-study/acc02";
const require = createRequire(import.meta.url);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const spec = JSON.parse(fs.readFileSync(path.join(ACC, "spec/spec-v01.json"), "utf8"));
const { analyzeWorkspaceDepth } = require(path.join(BUILD, "analyzer", "depth.js"));
fs.mkdirSync(OUT, { recursive: true }); const outcomes = [];
for (const c of spec.cases) {
  const dir = path.join(ACC, "fixtures", c.id), file = path.join(dir, c.activeFile), filePaths = walk(dir).filter((f) => f.endsWith(".ts"));
  let rec; const t0 = Date.now();
  try { const res = await analyzeWorkspaceDepth({ code: fs.readFileSync(file, "utf8"), fileName: file, languageId: "typescript", traceMode: false, graphDepth: c.depth, traceScope: "current-depth", workspaceRoot: dir, filePaths, cacheEnabled: false, readFile: async (p) => fs.readFileSync(p, "utf8") }); rec = { status: "OK", graph: { nodes: res.graph.nodes, edges: res.graph.edges } }; }
  catch (e) { rec = { status: "RUN_FAILED", error: String(e && e.stack || e) }; }
  rec.ms = Date.now() - t0; fs.writeFileSync(path.join(OUT, c.id + ".raw.json"), JSON.stringify(rec)); outcomes.push({ id: c.id, status: rec.status, graph: rec.graph, error: rec.error });
}
const agg = aggregateV03(spec, outcomes, (c) => path.join(ACC, "fixtures", c.id)); fs.writeFileSync(path.join(OUT, "score.json"), JSON.stringify(agg, null, 1));
console.log(JSON.stringify({ planned: agg.plannedCases, scored: agg.scoredCases, coverage: agg.coverage, exact: agg.exactRelationSetCases, strict: agg.strictPassCases, plannedRecall: agg.plannedRecall, relationKinds: Object.keys(agg) }));
