// P19-A: a whole-project graph from the EXISTING analyzer (unchanged): every source file is analysed with
// analyzeWithWorkspace (one shared session, as the Depth traversal does) and the per-file graphs are merged with
// mergeGraphPayload. Test files are excluded. Writes graphs/<name>.json = { name, root, files, graph, buildMs }.
// Usage: node build-graph.mjs <name> <workspaceRoot> <srcDir relative> [ext regex]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");
const { analyzeWithWorkspace, createAnalysisSession } = require(path.join(repo, "out/analyzer/analyze.js"));
const { mergeGraphPayload, guessLanguageId } = require(path.join(repo, "out/analyzer/depth.js"));
const [name, root, src, extArg] = process.argv.slice(2);
const ext = new RegExp(extArg ?? "[.](ts|tsx)$");
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === "node_modules" || e.name.startsWith(".") || e.name === "__tests__" || e.name === "__tests_dts__" || e.name === "__mocks__" || e.name === "test" || e.name === "tests") continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (ext.test(e.name) && !/\.d\.ts$/.test(e.name) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(e.name)) files.push(p); } };
walk(path.join(root, src));
files.sort();
const session = createAnalysisSession();
const t0 = performance.now();
let graph;
let failed = 0;
for (const f of files) {
  try {
    const r = analyzeWithWorkspace({ active: { code: fs.readFileSync(f, "utf8"), fileName: f, languageId: guessLanguageId(f) }, workspaceRoot: root, filePaths: files, cacheEnabled: true, session });
    graph = mergeGraphPayload(graph, r.graph);
  } catch (e) { failed++; console.error("analysis failed", f, String(e).slice(0, 120)); }
}
const buildMs = Math.round(performance.now() - t0);
fs.mkdirSync(path.join(here, "graphs"), { recursive: true });
fs.writeFileSync(path.join(here, "graphs", `${name}.json`), JSON.stringify({ name, root: root.split(String.fromCharCode(92)).join("/"), src, files: files.map((f) => f.split(String.fromCharCode(92)).join("/")), graph, buildMs, failed }));
console.log(JSON.stringify({ name, files: files.length, nodes: graph?.nodes.length ?? 0, relations: graph?.edges.length ?? 0, buildMs, failed }));
