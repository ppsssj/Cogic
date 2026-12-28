// COMP-S3: Cold/Warm analysis time, v0.3.0 analyzer vs HEAD, same PC / projects / conditions. One fresh process per measurement series.
// Usage: node coldwarm.cjs <old|new> <job>   (prints one JSON line). The driver (coldwarm-run.sh) alternates old/new.
const fs = require("fs"), path = require("path");
const which = process.argv[2], job = process.argv[3];
const mod = require(which === "old" ? "C:/dev/cogic-v030/out/analyzer/analyze.js" : "C:/dev/Cogic/out/analyzer/analyze.js");
function listTs(dir, out = []) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (!/node_modules|\.git|dist|\.d\.ts/.test(e.name)) listTs(p, out); } else if (/\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(p); } return out; }
const J = { cookie: ["C:/dev/work/hono-w2", "src/helper/cookie/index.ts", 2], base: ["C:/dev/work/hono-w2", "src/hono-base.ts", 2], demo: ["C:/dev/Cogic/docs/demo-workspace", "src/app/checkout.ts", 3] }[job];
const [root, rel, depth] = J; const active = path.join(root, rel); const code = fs.readFileSync(active, "utf8");
const files = listTs(path.join(root, "src"));
const once = (cacheEnabled) => { const t0 = process.hrtime.bigint(); const r = mod.analyzeWithWorkspace({ active: { code, fileName: active, languageId: "typescript" }, workspaceRoot: root, filePaths: files, cacheEnabled, depth, maxDepth: depth }); const ms = Number(process.hrtime.bigint() - t0) / 1e6; return { ms, edges: r.graph.edges.length, bytes: JSON.stringify(r.graph).length }; };
if (mod.clearAnalyzerCaches) mod.clearAnalyzerCaches();
const cold = once(true), warm1 = once(true), warm2 = once(true), warm3 = once(true);
console.log(JSON.stringify({ which, job, cold: +cold.ms.toFixed(0), warm: +((warm1.ms + warm2.ms + warm3.ms) / 3).toFixed(0), edges: cold.edges, bytes: cold.bytes }));
