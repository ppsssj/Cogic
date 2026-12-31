// Q2 Cold / Warm analysis time, base (dfb4b3e) against this build, same PC, same projects, same conditions. One fresh process per measurement series (cold = the first call after
// clearing the analyzer caches, warm = the mean of calls 2 to 4 with the cache on), alternating base / new so that drift hits both the same way.
// Usage: node coldwarm.cjs <base|new> <job>   (prints one JSON line); the driver is run-coldwarm.sh. This measures time; equality of the payload is a different check (regression.cjs).
const fs = require("fs"), path = require("path");
const which = process.argv[2], job = process.argv[3];
const mod = require(which === "base" ? "C:/dev/cogic-q2base/out/analyzer/analyze.js" : "C:/dev/Cogic/out/analyzer/analyze.js");
function listTs(dir, out = []) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (!/node_modules|\.git|dist/.test(e.name)) listTs(p, out); } else if (/\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(p); } return out; }
const J = {
  demo: ["C:/dev/Cogic/docs/demo-workspace", "src/app/checkout.ts", 3],
  cookie: ["C:/dev/work/hono-w2", "src/helper/cookie/index.ts", 2],
  base: ["C:/dev/work/hono-w2", "src/hono-base.ts", 2],
  context: ["C:/dev/work/hono-w2", "src/context.ts", 2],
  ctor: ["C:/dev/Cogic/e2e/screens/fixtures/ctor", "src/complex.ts", 3],
}[job];
const [root, rel, depth] = J; const active = path.join(root, rel); const code = fs.readFileSync(active, "utf8");
const files = listTs(root);
const once = (cacheEnabled) => { const t0 = process.hrtime.bigint(); const r = mod.analyzeWithWorkspace({ active: { code, fileName: active, languageId: "typescript" }, workspaceRoot: root, filePaths: files, cacheEnabled, depth, maxDepth: depth }); const ms = Number(process.hrtime.bigint() - t0) / 1e6; return { ms, nodes: r.graph.nodes.length, edges: r.graph.edges.length, bytes: JSON.stringify(r.graph).length }; };
mod.clearAnalyzerCaches?.();
const cold = once(true), w1 = once(true), w2 = once(true), w3 = once(true);
console.log(JSON.stringify({ which, job, cold: +cold.ms.toFixed(0), warm: +((w1.ms + w2.ms + w3.ms) / 3).toFixed(0), nodes: cold.nodes, edges: cold.edges, bytes: cold.bytes }));
