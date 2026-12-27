const { listTs, NEW } = require("./compare.cjs"); const fs = require("fs"), path = require("path");
const hono = "C:/dev/work/hono-w2", files = listTs(path.join(hono, "src")), active = path.join(hono, "src/helper/cookie/index.ts"), code = fs.readFileSync(active, "utf8");
const once = (cacheEnabled, session) => { const t0 = process.hrtime.bigint(); const r = NEW.analyzeWithWorkspace({ active: { code, fileName: active, languageId: "typescript" }, workspaceRoot: hono, filePaths: files, cacheEnabled, ...(session ? { session } : {}) }); return { g: JSON.stringify(r.graph.edges.map((e) => [e.id, e.kind, e.sources, e.sites, e.siteCount])), ms: Number(process.hrtime.bigint() - t0) / 1e6 }; };
NEW.clearAnalyzerCaches();
const off1 = once(false), off2 = once(false);
NEW.clearAnalyzerCaches();
const cold = once(true), warm = once(true), warm2 = once(true);
console.log(JSON.stringify({ offTwiceEqual: off1.g === off2.g, coldEqualsOff: cold.g === off1.g, warmEqualsCold: warm.g === cold.g, warm2Equal: warm2.g === cold.g, ms: { off: Math.round(off1.ms), cold: Math.round(cold.ms), warm: Math.round(warm.ms), warm2: Math.round(warm2.ms) } }));
