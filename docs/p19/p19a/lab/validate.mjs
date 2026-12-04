// P19-A: validation on a whole-project graph (EXPERIMENT-PROTOCOL R1-R4, P1).
// Oracle: the import graph from the TypeScript compiler API (preprocess + resolveModuleName with the project's
// tsconfig), with a re-export closure. Run with --expose-gc for the heap measure.
// Usage: node --expose-gc validate.mjs <name>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");
const ts = require(path.join(repo, "node_modules/typescript"));
const { analyzeArchitecture, analyzeLevel, POLICIES } = require(path.join(repo, "out/architecture/architectureMetrics.js"));
const name = process.argv[2];
const d = JSON.parse(fs.readFileSync(path.join(here, "graphs", `${name}.json`), "utf8"));
const root = d.root, rootL = root.toLowerCase().replace(/\/+$/, "") + "/";
const rel = (f) => { const n = f.split(String.fromCharCode(92)).join("/"); return n.toLowerCase().startsWith(rootL) ? n.slice(rootL.length) : null; };
const fileSet = new Set(d.files.map(rel));
// ---- oracle
const cfgPath = ts.findConfigFile(path.join(root, d.src), ts.sys.fileExists) ?? ts.findConfigFile(root, ts.sys.fileExists);
let options = { allowJs: true, moduleResolution: ts.ModuleResolutionKind.Bundler ?? ts.ModuleResolutionKind.NodeJs, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 };
if (cfgPath) { const cfg = ts.readConfigFile(cfgPath, ts.sys.readFile); const parsed = ts.parseJsonConfigFileContent(cfg.config, ts.sys, path.dirname(cfgPath)); options = { ...options, ...parsed.options }; }
const direct = new Map(), reexp = new Map(), typeOnlyEdge = new Set();
let unresolved = 0, specs = 0;
const t0 = performance.now();
for (const abs of d.files) {
  const a = rel(abs); const text = fs.readFileSync(abs, "utf8");
  const sf = ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true);
  const add = (spec, isRe, typeOnly) => {
    specs++;
    const r = ts.resolveModuleName(spec, abs, options, ts.sys).resolvedModule;
    // any resolved file inside the workspace (not node_modules), .d.ts included: the analyzer resolves to such files too
    const t = r && rel(r.resolvedFileName);
    const tt = t && !t.includes("node_modules/") ? t : null;
    if (!r || r.isExternalLibraryImport) return;
    if (!tt) { unresolved++; return; }
    if (tt === a) return;
    (direct.get(a) ?? direct.set(a, new Set()).get(a)).add(tt);
    if (typeOnly) typeOnlyEdge.add(`${a}|${tt}`);
    if (isRe) (reexp.get(a) ?? reexp.set(a, new Set()).get(a)).add(tt);
  };
  const visit = (n) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) add(n.moduleSpecifier.text, false, Boolean(n.importClause?.isTypeOnly));
    else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) add(n.moduleSpecifier.text, true, Boolean(n.isTypeOnly));
    else if (ts.isImportEqualsDeclaration(n) && ts.isExternalModuleReference(n.moduleReference) && ts.isStringLiteral(n.moduleReference.expression)) add(n.moduleReference.expression.text, false, false);
    else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) add(n.arguments[0].text, false, false);
    else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteral(n.argument.literal)) add(n.argument.literal.text, false, true);
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
const oracleMs = performance.now() - t0;
const reClosure = new Map();
const closureOf = (f) => { if (reClosure.has(f)) return reClosure.get(f); const out = new Set([f]); reClosure.set(f, out); for (const t of reexp.get(f) ?? []) for (const x of closureOf(t)) out.add(x); return out; };
const explained = (a, b) => { for (const t of direct.get(a) ?? []) if (closureOf(t).has(b)) return true; return false; };
// ---- module (timed; heap)
global.gc?.(); const h0 = process.memoryUsage().heapUsed; const tm = performance.now();
const rep = analyzeArchitecture({ graph: d.graph, root });
const metricMs = performance.now() - tm; const heapMB = (process.memoryUsage().heapUsed - h0) / 1048576;
const rep2 = analyzeArchitecture({ graph: d.graph, root });
const deterministic = JSON.stringify(rep) === JSON.stringify(rep2);
// ---- R1 precision, R2 recall
const fileEdges = rep.file.edgeList;
const unexplained = fileEdges.filter(([a, b]) => !explained(a, b));
// post-hoc categorisation (not R1): is an unexplained target reachable through the import graph (any path length)?
const reach = (a) => { const seen = new Set([a]); const q = [a]; for (let i = 0; i < q.length; i++) for (const t of direct.get(q[i]) ?? []) if (!seen.has(t)) { seen.add(t); q.push(t); } return seen; };
const unexplainedReachable = unexplained.filter(([a, b]) => reach(a).has(b)).length;
const has = new Map(); for (const [a, b] of fileEdges) (has.get(a) ?? has.set(a, new Set()).get(a)).add(b);
let directEdges = 0, covered = 0; const missed = [];
for (const [a, ts2] of direct) for (const t of ts2) { if (!fileSet.has(a)) continue; directEdges++; const c = [...closureOf(t)].some((x) => has.get(a)?.has(x)); if (c) covered++; else missed.push([a, t, typeOnlyEdge.has(`${a}|${t}`)]); }
// ---- R3 cycles
const ids = [...fileSet].sort(); const idx = new Map(ids.map((f, i) => [f, i]));
const adj = ids.map((f) => [...(direct.get(f) ?? [])].filter((t) => idx.has(t)).map((t) => idx.get(t)));
const { tarjan } = require(path.join(repo, "out/architecture/architectureMetrics.js"));
const comp = tarjan(ids.length, adj); const sizes = new Map(); comp.forEach((c) => sizes.set(c, (sizes.get(c) ?? 0) + 1));
const importCyclic = new Set(ids.filter((f, i) => sizes.get(comp[i]) > 1));
const cogicCyclic = new Set(rep.file.sccs.flatMap((s) => s.units));
const inter = [...importCyclic].filter((f) => cogicCyclic.has(f)).length, union = new Set([...importCyclic, ...cogicCyclic]).size;
// categorisation: import cycles that remain without re-export edges, and without re-export and type-only edges
const cyclicWith = (keep) => { const ad = ids.map((f) => [...(direct.get(f) ?? [])].filter((t) => idx.has(t) && keep(f, t)).map((t) => idx.get(t))); const cp = tarjan(ids.length, ad); const sz = new Map(); cp.forEach((c) => sz.set(c, (sz.get(c) ?? 0) + 1)); return new Set(ids.filter((f, i) => sz.get(cp[i]) > 1)); };
const noRe = cyclicWith((f, t) => !reexp.get(f)?.has(t));
const valueOnly = cyclicWith((f, t) => !reexp.get(f)?.has(t) && !typeOnlyEdge.has(`${f}|${t}`));
const onlyImportFiles = [...importCyclic].filter((f) => !cogicCyclic.has(f));
// ---- policy variants
const variants = Object.fromEntries(["value", "type", "withDataflow"].map((p) => { const r = analyzeLevel({ graph: d.graph, root, policy: POLICIES[p] }, "file"); return [p, { edges: r.edges, relations: r.relations, sccs: r.sccs.length, unitsInCycles: r.unitsInCycles }]; }));
const summary = {
  name, files: d.files.length, nodes: d.graph.nodes.length, relations: d.graph.edges.length, buildMs: d.buildMs, analysisFailures: d.failed,
  levels: Object.fromEntries(Object.entries(rep).map(([k, r]) => [k, { units: r.units, edges: r.edges, relations: r.relations, internal: r.internal, selfLoops: r.selfLoops, externalRelations: r.externalRelations, sccs: r.sccs.length, unitsInCycles: r.unitsInCycles, largestScc: Math.max(0, ...r.sccs.map((s) => s.units.length)), fanIn: r.fanIn, fanOut: r.fanOut }])),
  R1: { fileEdges: fileEdges.length, explained: fileEdges.length - unexplained.length, precision: +(1 - unexplained.length / Math.max(1, fileEdges.length)).toFixed(4), unexplained: unexplained.slice(0, 40), unexplainedTransitivelyImported: unexplainedReachable, posthocTransitivePrecision: +(1 - (unexplained.length - unexplainedReachable) / Math.max(1, fileEdges.length)).toFixed(4) },
  R2: { missedReexport: missed.filter((m) => reexp.get(m[0])?.has(m[1])).length, missedTypeOnlyNotReexport: missed.filter((m) => m[2] && !reexp.get(m[0])?.has(m[1])).length, missedOtherSample: missed.filter((m) => !m[2] && !reexp.get(m[0])?.has(m[1])).slice(0, 25), directImportEdges: directEdges, covered, recall: +(covered / Math.max(1, directEdges)).toFixed(4), missedTypeOnly: missed.filter((m) => m[2]).length, missedSample: missed.slice(0, 40) },
  R3: { onlyImportExplainedByReexport: onlyImportFiles.filter((f) => !noRe.has(f)).length, onlyImportExplainedByReexportOrTypeOnly: onlyImportFiles.filter((f) => !valueOnly.has(f)).length, onlyImportUnexplained: onlyImportFiles.filter((f) => valueOnly.has(f)).slice(0, 30), cogicCyclicNotInValueImportCycles: [...cogicCyclic].filter((f) => !valueOnly.has(f)).length, importCyclicFiles: importCyclic.size, cogicCyclicFiles: cogicCyclic.size, both: inter, jaccard: +(inter / Math.max(1, union)).toFixed(4), onlyImport: [...importCyclic].filter((f) => !cogicCyclic.has(f)).slice(0, 30), onlyCogic: [...cogicCyclic].filter((f) => !importCyclic.has(f)).slice(0, 30) },
  R4: { deterministic },
  P1: { metricMs: Math.round(metricMs), heapMB: +heapMB.toFixed(1), oracleMs: Math.round(oracleMs), tsconfig: cfgPath ? cfgPath.split(String.fromCharCode(92)).join("/") : null, specifiers: specs, unresolvedInWorkspace: unresolved },
  variants,
};
fs.mkdirSync(path.join(here, "../raw"), { recursive: true });
fs.writeFileSync(path.join(here, "../raw", `validate-${name}.json`), JSON.stringify(summary, null, 1));
fs.writeFileSync(path.join(here, "../raw", `metrics-${name}.json`), JSON.stringify(rep));
console.log(JSON.stringify({ name, files: summary.files, R1: summary.R1.precision, unexplained: unexplained.length, unexplReach: unexplainedReachable, R2: summary.R2.recall, R3: summary.R3.jaccard, importCyc: importCyclic.size, cogicCyc: cogicCyclic.size, R4: deterministic, metricMs: summary.P1.metricMs, heapMB: summary.P1.heapMB, buildMs: d.buildMs }));
