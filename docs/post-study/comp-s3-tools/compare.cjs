// COMP-S3 post-study: relation set before/after (v0.3.0 analyzer vs HEAD) and the recovered call sites. Read-only; writes only to stdout/JSON beside this file.
const fs = require("fs"), path = require("path");
const OLD = require("C:/dev/cogic-v030/out/analyzer/analyze.js");
const NEW = require("C:/dev/Cogic/out/analyzer/analyze.js");
function listTs(dir, out = []) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (!/node_modules|\.git|dist|\.d\.ts/.test(e.name)) listTs(p, out); } else if (/\.(ts|tsx)$/.test(e.name) && !/\.d\.ts$/.test(e.name) && !/\.test\.|\.spec\./.test(e.name)) out.push(p); } return out; }
function run(mod, root, files, active) {
  const code = fs.readFileSync(active, "utf8");
  const t0 = process.hrtime.bigint();
  const r = mod.analyzeWithWorkspace({ active: { code, fileName: active, languageId: active.endsWith("x") ? "typescriptreact" : "typescript" }, workspaceRoot: root, filePaths: files, cacheEnabled: false });
  return { graph: r.graph, ms: Number(process.hrtime.bigint() - t0) / 1e6 };
}
const strip = (e) => { const { sites, siteCount, ...rest } = e; return rest; };
function compare(name, root, files, active) {
  const o = run(OLD, root, files, active), n = run(NEW, root, files, active);
  const oi = new Map(o.graph.edges.map((e) => [e.id, e])), ni = new Map(n.graph.edges.map((e) => [e.id, e]));
  const onlyOld = [...oi.keys()].filter((k) => !ni.has(k)), onlyNew = [...ni.keys()].filter((k) => !oi.has(k));
  let fieldDiff = 0; for (const [k, e] of ni) { const p = oi.get(k); if (p && JSON.stringify(strip(e)) !== JSON.stringify(p)) fieldDiff++; }
  const orderSame = JSON.stringify(o.graph.edges.map((e) => e.id)) === JSON.stringify(n.graph.edges.map((e) => e.id));
  const nodesSame = JSON.stringify(o.graph.nodes) === JSON.stringify(n.graph.nodes);
  const withSites = n.graph.edges.filter((e) => e.sites?.length);
  const multi = n.graph.edges.filter((e) => (e.sites?.length ?? 0) > 1);
  const kinds = {}; for (const e of withSites) kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
  const sitesBytes = JSON.stringify(n.graph.edges.map((e) => [e.sites, e.siteCount])).length;
  const fullOld = JSON.stringify(o.graph).length, fullNew = JSON.stringify(n.graph).length;
  const sitesOnRefs = n.graph.edges.filter((e) => (e.kind === "references" || e.kind === "updates") && e.sites).length;
  return { name, files: files.length, edgesOld: o.graph.edges.length, edgesNew: n.graph.edges.length, onlyOld: onlyOld.length, onlyNew: onlyNew.length, fieldDiff, edgeOrderSame: orderSame, nodesSame, edgesWithSites: withSites.length, edgesWithManySites: multi.length, siteKinds: kinds, sitesOnRefsOrUpdates: sitesOnRefs, payloadBytes: { old: fullOld, new: fullNew, growthPct: +(100 * (fullNew - fullOld) / fullOld).toFixed(2) }, msOld: Math.round(o.ms), msNew: Math.round(n.ms), _new: n.graph };
}
module.exports = { compare, listTs, run, OLD, NEW };
if (require.main === module) {
  const out = [];
  const hono = "C:/dev/work/hono-w2";
  const honoSrc = listTs(path.join(hono, "src"));
  const cookie = path.join(hono, "src/helper/cookie/index.ts");
  const demo = "C:/dev/Cogic/docs/demo-workspace";
  const jobs = [
    ["demo-workspace/checkout", demo, listTs(path.join(demo, "src")), path.join(demo, "src/app/checkout.ts")],
    ["hono/helper/cookie (index.ts)", hono, honoSrc, cookie],
    ["hono/hono-base.ts", hono, honoSrc, path.join(hono, "src/hono-base.ts")],
  ];
  for (const [name, root, files, active] of jobs) { const r = compare(name, root, files, active); const g = r._new; delete r._new; console.log(JSON.stringify(r)); out.push(r); if (name.includes("cookie")) fs.writeFileSync(path.join(__dirname, "cookie-edges.json"), JSON.stringify(g.edges.filter((e) => /cookie[\/]index\.ts/.test(e.source) || /cookie[\/]index\.ts/.test(e.target)), null, 1)); }
  fs.writeFileSync(path.join(__dirname, "compare.json"), JSON.stringify(out, null, 1));
}
