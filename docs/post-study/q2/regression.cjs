// Q2 regression, intended changes separated from regressions.
// BASE = the analyzer of the base build (default C:/dev/cogic-q2base at dfb4b3e); NEW = the build under test. Same projects, same options.
// The intended change: a declared constructor becomes a node (kind "method", role "constructor", parent = its class); relations written in it move from the class to it;
// the arguments of `new` / `super(...)` end at it. So the check is exact and has two parts:
//  1. NODES: every base node is in NEW unchanged (all fields); the only NEW-only nodes are role "constructor" nodes (one per class that declares a constructor with a body).
//  2. EDGES: collapse every constructor node into its class (an endpoint or an id mentioning the constructor node becomes the class; edges with the same id merge, sites united and
//     sorted). The collapsed NEW edges must equal the BASE edges exactly (ids, kinds, endpoints, labels, sites, jsx, every field). Then nothing but the class <-> constructor move
//     differs. The moves themselves are counted by kind and by direction (source moved / target moved), and every moved edge must touch a constructor node.
//     One more intended move is separated out: an INHERITED constructor. `new Derived(a)` where Derived declares none runs the base class's constructor, so its argument
//     edges now end at `Base.constructor` (collapsed: Base) instead of `Derived`. These pairs (base edge to Derived, new edge to Base's constructor, with a `constructs` edge from the
//     same source to Derived) are matched explicitly and counted as `inheritedRetarget`; every other residual difference stays a failure.
//  3. Also: NEW twice gives the same bytes; cache cold = warm.
// Usage: node regression.cjs [baseAnalyzer.js] [newAnalyzer.js]. Read-only.
const fs = require("fs"), path = require("path");
const BASE = require(process.argv[2] ?? "C:/dev/cogic-q2base/out/analyzer/analyze.js");
const NEW = require(process.argv[3] ?? "C:/dev/Cogic/out/analyzer/analyze.js");
function listTs(dir, out = []) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (!/node_modules|\.git|dist/.test(e.name)) listTs(p, out); } else if (/\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(p); } return out; }
const JOBS = [
  ["demo-checkout", "C:/dev/Cogic/docs/demo-workspace", "src/app/checkout.ts", 3],
  ["hono-cookie", "C:/dev/work/hono-w2", "src/helper/cookie/index.ts", 2],
  ["hono-base", "C:/dev/work/hono-w2", "src/hono-base.ts", 2],
  ["hono-context", "C:/dev/work/hono-w2", "src/context.ts", 2],
  ["hono-compose", "C:/dev/work/hono-w2", "src/compose.ts", 2],
  ["fixture-650", "C:/dev/work/fixture-650", "src/main.ts", 3],
  ["ctor-notebook", "C:/dev/Cogic/e2e/screens/fixtures/ctor", "src/notebook.ts", 3],
  ["ctor-complex", "C:/dev/Cogic/e2e/screens/fixtures/ctor", "src/complex.ts", 3],
  ["ctor-shop", "C:/dev/Cogic/e2e/screens/fixtures/ctor", "src/shop.ts", 3],
];
const run = (mod, root, active, depth, cacheEnabled) => {
  const files = listTs(root);
  const t0 = process.hrtime.bigint();
  const r = mod.analyzeWithWorkspace({ active: { code: fs.readFileSync(active, "utf8"), fileName: active, languageId: "typescript" }, workspaceRoot: root, filePaths: files, cacheEnabled, depth, maxDepth: depth });
  return { g: r.graph, ms: Number(process.hrtime.bigint() - t0) / 1e6 };
};
const cmp = (a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || a.column - b.column);
const canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
function collapse(g) {
  const ctorToClass = new Map(g.nodes.filter((n) => n.role === "constructor").map((n) => [n.id, n.parentId]));
  const swap = (s) => { let out = s; for (const [c, k] of ctorToClass) out = out.split(c).join(k); return out; };
  const nodes = g.nodes.filter((n) => !ctorToClass.has(n.id));
  const merged = new Map();
  for (const e of g.edges) {
    const id = swap(e.id), copy = { ...e, id, source: swap(e.source), target: swap(e.target) };
    delete copy.ctorTarget;   // the one optional field added for constructor calls across files: not part of the comparison, counted below
    const prev = merged.get(id);
    if (!prev) { merged.set(id, copy); continue; }
    const sites = new Map([...(prev.sites ?? []), ...(e.sites ?? [])].map((s) => [`${s.file} ${s.line} ${s.column}`, s]));
    if (sites.size) prev.sites = [...sites.values()].sort(cmp);
    if (e.jsx) prev.jsx = { sites: [...(prev.jsx?.sites ?? []), ...e.jsx.sites] };
  }
  return { nodes, edges: [...merged.values()], ctorToClass };
}
const out = [];
for (const [name, root, rel, depth] of JOBS) {
  const active = path.join(root, rel);
  if (!fs.existsSync(active)) { out.push({ name, skipped: "missing " + rel }); continue; }
  try {
    BASE.clearAnalyzerCaches?.();
    const b = run(BASE, root, active, depth, false);
    NEW.clearAnalyzerCaches?.();
    const n1 = run(NEW, root, active, depth, false), n2 = run(NEW, root, active, depth, false);
    NEW.clearAnalyzerCaches?.();
    const cold = run(NEW, root, active, depth, true), warm = run(NEW, root, active, depth, true);
    const c = collapse(n1.g);
    // 1. nodes
    const baseNodes = new Map(b.g.nodes.map((n) => [n.id, canon(n)]));
    const newOnly = n1.g.nodes.filter((n) => !baseNodes.has(n.id));
    const baseOnly = b.g.nodes.filter((n) => !n1.g.nodes.some((m) => m.id === n.id));
    const changedNodes = n1.g.nodes.filter((n) => baseNodes.has(n.id) && baseNodes.get(n.id) !== canon(n)).length;
    const nodesOk = newOnly.every((n) => n.role === "constructor" && n.kind === "method") && baseOnly.length === 0 && changedNodes === 0;
    // 2. edges after collapsing
    const baseEdges = new Map(b.g.edges.map((e) => [e.id, canon(e)]));
    const colEdges = new Map(c.edges.map((e) => [e.id, canon(e)]));
    const missing = [...baseEdges.keys()].filter((k) => !colEdges.has(k)), extra = [...colEdges.keys()].filter((k) => !baseEdges.has(k));
    const fieldDiff = [...baseEdges].filter(([k, v]) => colEdges.has(k) && colEdges.get(k) !== v).map(([k]) => k);
    // inherited constructor: pair a base-only id (target X) with a collapsed-only id (target A, the ancestor whose constructor runs), X having a `constructs` edge from the same source
    const constructsFrom = new Set(n1.g.edges.filter((e) => e.kind === "constructs").map((e) => `${e.source}->${e.target}`));
    const classIds = n1.g.nodes.filter((n) => n.kind === "class").map((n) => n.id);
    const explained = new Set(), explainedBase = new Set();
    for (const x of extra) {
      const m = /^(dataflow|calls):(.*?)->(.*?)@@(.*)$/.exec(x);
      if (!m) continue;
      for (const X of classIds) {
        if (X === m[3]) continue;
        const candidate = `${m[1]}:${m[2]}->${X}@@${m[4]}`;
        if (missing.includes(candidate) && constructsFrom.has(`${m[2]}->${X}`)) { explained.add(x); explainedBase.add(candidate); break; }
      }
    }
    const inheritedRetarget = explained.size;
    const edgesOk = !missing.some((k) => !explainedBase.has(k)) && !extra.some((k) => !explained.has(k)) && !fieldDiff.length;
    // moves: new edges (by id) not present in BASE as is
    const baseIds = new Set(b.g.edges.map((e) => e.id));
    const moved = n1.g.edges.filter((e) => !baseIds.has(e.id));
    const unchanged = n1.g.edges.length - moved.length;
    const touchesCtor = (e) => c.ctorToClass.has(e.source) || c.ctorToClass.has(e.target);
    const kinds = {}; for (const e of moved) { const k = `${e.kind}:${c.ctorToClass.has(e.source) ? "source" : ""}${c.ctorToClass.has(e.source) && c.ctorToClass.has(e.target) ? "+" : ""}${c.ctorToClass.has(e.target) ? "target" : ""}`; kinds[k] = (kinds[k] ?? 0) + 1; }
    const movedOk = moved.every(touchesCtor);
    out.push({
      name, files: listTs(root).length, nodesBase: b.g.nodes.length, nodesNew: n1.g.nodes.length, ctorNodes: newOnly.length, nodesOk,
      ctorTargetEdges: n1.g.edges.filter((e) => e.ctorTarget).length,
      edgesBase: b.g.edges.length, edgesNew: n1.g.edges.length, edgesUnchanged: unchanged, edgesMoved: moved.length, movedBy: kinds, movedAllTouchConstructor: movedOk,
      collapsedEqualsBase: edgesOk, inheritedRetarget, missing: missing.slice(0, 3), extra: extra.slice(0, 3), fieldDiff: fieldDiff.slice(0, 3),
      deterministic: JSON.stringify(n1.g) === JSON.stringify(n2.g), coldEqualsWarm: JSON.stringify(cold.g) === JSON.stringify(warm.g),
      bytesBase: JSON.stringify(b.g).length, bytesNew: JSON.stringify(n1.g).length,
    });
  } catch (e) { out.push({ name, error: String(e.stack ?? e).slice(0, 300) }); }
}
for (const r of out) console.log(JSON.stringify(r));
const bad = out.filter((r) => r.error || r.nodesOk === false || r.collapsedEqualsBase === false || r.movedAllTouchConstructor === false || r.deterministic === false || r.coldEqualsWarm === false);
console.log(bad.length ? "FAIL " + bad.map((r) => r.name).join(",") : "ONLY THE INTENDED CONSTRUCTOR CHANGES");
