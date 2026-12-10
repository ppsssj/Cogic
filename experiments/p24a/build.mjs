// P24-A experiment (NOT product code): can a standalone HTML Analysis Report be produced from the same graph + layout modules
// the canvas uses, without a renderer, safely, and at what size/time? Usage: node build.mjs <outDir>
// Reads the compiled extension modules in ../../out (run `npm run compile` first). Example data below is labelled as example.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
const { analyzeWithWorkspace } = require(path.join(REPO, "out", "analyzer", "analyze.js"));
const { computeCanvasLayout, canvasLayoutBoxes } = require(path.join(REPO, "out", "shared", "canvasLayout.js"));
const OUT = path.resolve(process.argv[2] ?? path.join(HERE, "out")); fs.mkdirSync(OUT, { recursive: true });

// ---- 1. Real analysis of the e2e fixture ------------------------------------------------------------------------------------
const fixture = path.join(REPO, "e2e", "aggregate-inspector", "fixture");
const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name)) files.push(p); } })(path.join(fixture, "src"));
const main = path.join(fixture, "src", "main.ts");
const t0 = performance.now();
const analysis = analyzeWithWorkspace({ active: { code: fs.readFileSync(main, "utf8"), fileName: main, languageId: "typescript" }, workspaceRoot: fixture, filePaths: files });
const analyzeMs = performance.now() - t0;

// ---- 2. Snapshot model (experiment): repo-relative paths only, layout from the shared canvas layout, no renderer ---------------
const rel = (p) => (p && path.isAbsolute(p) ? path.relative(fixture, p).split(path.sep).join("/") : p);
function snapshotFrom(graph, meta) {
  const layout = computeCanvasLayout(graph, new Set(), new Set(), meta.root);
  const boxes = canvasLayoutBoxes(graph, layout);
  const idMap = new Map(); // ids embed absolute paths: rewrite every occurrence of the workspace root (any slash form)
  const rootFwd = meta.root.split(path.sep).join("/");
  const rid = (id) => { if (!idMap.has(id)) idMap.set(id, id.split("\\").join("/").split(rootFwd + "/").join("").split(rootFwd).join("")); return idMap.get(id); };
  return {
    schemaVersion: "p24a-experiment-1",
    metadata: { title: meta.title, exampleData: Boolean(meta.example), analyzer: "analyzeWithWorkspace", generatedBy: "experiments/p24a/build.mjs" },
    provenance: { repository: { status: "unavailable", reason: meta.example ? "synthetic example" : "fixture is not a git checkout" } },
    graph: {
      nodes: graph.nodes.map((n) => ({ id: rid(n.id), kind: n.kind, name: n.name, file: rel(n.file), parent: n.parentId ? rid(n.parentId) : null, signature: n.signature ?? null, range: n.range })),
      edges: graph.edges.map((e) => ({ id: rid(e.id), kind: e.kind, source: rid(e.source), target: rid(e.target), label: e.label ?? null })),
    },
    presentation: { boxes: [...boxes.values()].map((b) => ({ id: rid(b.id), parent: b.parent ? rid(b.parent) : null, kind: b.kind, x: b.x, y: b.y, w: b.w, h: b.h })) },
    limitations: ["Experiment: straight relation lines, no route refinement", "Static analysis only: possible calls, not executions"],
  };
}

// ---- 3. HTML writer with safe embedding -------------------------------------------------------------------------------------
const safeJson = (o) => JSON.stringify(o).replace(/[<>&\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
const VIEWER_JS = fs.readFileSync(path.join(HERE, "viewer.js"), "utf8");
const CSS = fs.readFileSync(path.join(HERE, "viewer.css"), "utf8");
function html(snapshot) {
  const hash = "sha256-" + crypto.createHash("sha256").update(VIEWER_JS).digest("base64");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src '${hash}'; img-src data:">
<title>${snapshot.metadata.title.replace(/[<>&"]/g, "")}</title><style>${CSS}</style></head><body>
<header><h1 id="title"></h1><p id="scope"></p></header><main><svg id="graph" role="img" aria-label="Graph"></svg><aside id="side"><div id="filters"></div><div id="detail">Select a node.</div><div id="limits"></div></aside></main>
<script type="application/json" id="data">${safeJson(snapshot)}</script><script>${VIEWER_JS}</script></body></html>`;
}

// ---- 4. Outputs ------------------------------------------------------------------------------------------------------------
const results = [];
function emit(name, snapshot) {
  const t = performance.now(); const text = html(snapshot); const ms = performance.now() - t;
  fs.writeFileSync(path.join(OUT, name + ".html"), text);
  results.push({ name, nodes: snapshot.graph.nodes.length, edges: snapshot.graph.edges.length, htmlBytes: Buffer.byteLength(text), jsonBytes: Buffer.byteLength(safeJson(snapshot)), serializeMs: +ms.toFixed(1) });
}
emit("fixture-real", snapshotFrom(analysis.graph, { title: "Fixture analysis (real analyzer output, example project)", root: fixture }));
// hostile names: must never execute or break the page
const hostile = JSON.parse(JSON.stringify(analysis.graph));
const victim = hostile.nodes.find((n) => n.kind === "function");
victim.name = '</script><img src=x onerror="window.__pwned=1">';
victim.signature = '"><svg onload="window.__pwned=2"> \u2028 </style>';
emit("fixture-hostile", snapshotFrom(hostile, { title: "Hostile names </title><script>window.__pwned=3</script>", root: fixture }));
// synthetic scale graphs (example data): files of 8 functions, calls inside and across files
function synthetic(nodesTarget) {
  const nodes = [], edges = []; const perFile = 8; const fileCount = Math.ceil(nodesTarget / (perFile + 1));
  for (let f = 0; f < fileCount; f++) {
    const dir = `pkg${Math.floor(f / 10)}`; const file = path.join(fixture, "src", dir, `m${f}.ts`);
    const fid = `file:${file}`; nodes.push({ id: fid, kind: "file", name: `m${f}.ts`, file, range: { start: { line: 0, character: 0 }, end: { line: 100, character: 0 } } });
    for (let i = 0; i < perFile; i++) nodes.push({ id: `${file}#fn${i}`, kind: "function", name: `fn${f}_${i}`, file, parentId: fid, signature: `(a: number) => number`, range: { start: { line: i * 4, character: 0 }, end: { line: i * 4 + 3, character: 1 } } });
  }
  const fns = nodes.filter((n) => n.kind === "function");
  for (let i = 0; i < fns.length; i++) for (const k of [1, 7]) { const t = fns[(i * k + 3) % fns.length]; if (t.id !== fns[i].id) edges.push({ id: `e${i}_${k}`, kind: "calls", source: fns[i].id, target: t.id }); }
  return { nodes, edges };
}
for (const n of [650, 2000]) emit(`synthetic-${n}`, snapshotFrom(synthetic(n), { title: `Synthetic example, ${n} nodes (example data)`, root: fixture, example: true }));
fs.writeFileSync(path.join(OUT, "build-results.json"), JSON.stringify({ analyzeMs: +analyzeMs.toFixed(1), results }, null, 2));
console.log(JSON.stringify({ analyzeMs: +analyzeMs.toFixed(1), results }, null, 1));
