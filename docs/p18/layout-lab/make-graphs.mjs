// P18-C2A: real analyzer graphs for the layout experiment (the panel's own analysis, compiled out/ of this branch).
// Writes docs/p18/layout-lab/graphs/<name>.json = { name, role, workspaceRoot, active, depth, graph } (raw analyzer
// payload; the lab applies the display-graph steps itself, as the product does).
// Usage: node docs/p18/layout-lab/make-graphs.mjs [names...]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const repo = path.resolve(here, "..", "..", "..");
const { analyzeWorkspaceDepth } = require(path.join(repo, "out/analyzer/depth.js"));
const { makeFixture } = await import(new URL("../../../e2e/dataflow-motion/make-fixture.mjs", import.meta.url));

const fixture650 = "C:/dev/p13/p18-data/fixture-650";
if (!fs.existsSync(path.join(fixture650, "src/main.ts"))) makeFixture(fixture650);

const CASES = [
  { name: "demo-d1", role: "tuning", root: path.join(repo, "docs/demo-workspace"), src: "src", active: "src/app/checkout.ts", depth: 1 },
  { name: "demo-d2", role: "tuning", root: path.join(repo, "docs/demo-workspace"), src: "src", active: "src/app/checkout.ts", depth: 2 },
  { name: "synthetic-650", role: "tuning", root: fixture650, src: "src", active: "src/main.ts", depth: 3 },
  { name: "anchor-fixture", role: "validation", root: path.join(repo, "docs/p18/fixtures/anchor-fixture"), src: "src", active: "src/shapes.ts", depth: 2 },
  { name: "hono-context", role: "validation", root: "C:/dev/p11/projects/hono", src: "src", active: "src/context.ts", depth: 2 },
  { name: "vite-server", role: "validation", root: "C:/dev/p11/projects/vite/packages/vite", src: "src", active: "src/node/server/index.ts", depth: 2 },
  // P18-C2A2 final holdout, fixed before any C2A2 run and never used for tuning
  { name: "query-client", role: "holdout", root: "C:/dev/p11/projects/query/packages/query-core", src: "src", active: "src/queryClient.ts", depth: 2 },
  // P18-C2B holdout (fixed before any C2B run; recorded in PR #93), reused by P18-C3A as an independent graph
  // P18-C3A2 holdout, fixed before any C3A2 run: typeorm EntityManager.ts, depth 1. Never used for tuning.
  // P18-C3D.1: class-centric holdout from a repository never used before (pixi.js, the published ES modules of the
  // version the webview depends on), fixed before any C3D.1 run.
  { name: "pixi-graphics", role: "holdout-c3d1", root: path.join(repo, "webview-ui/node_modules/pixi.js/lib"), src: ".", active: "scene/graphics/shared/GraphicsContext.mjs", depth: 1, ext: /\.mjs$/, lang: "javascript" },
  // P18-C3D: the orientation fixture (tuning) and the holdout fixed before any C3D run (excalidraw's main package,
  // history.ts, depth 2: a package and subgraph never used before).
  { name: "orientation-fixture", role: "tuning-c3d", root: path.join(repo, "docs/p18/fixtures/orientation-fixture"), src: "src", active: "src/main.ts", depth: 3 },
  { name: "excalidraw-history", role: "holdout-c3d", root: "C:/dev/p11/projects/excalidraw/packages/excalidraw", src: ".", active: "history.ts", depth: 2 },
  // P18-C3C: holdout fixed before any C3C Phase 2 run (date-fns: a repository never used before), and the Phase 3
  // class-geometry subject typeorm DataSource.ts (depth 1).
  { name: "datefns-format", role: "holdout-c3c", root: "C:/dev/p11/projects/date-fns/pkgs/core", src: "src", active: "src/format/index.ts", depth: 2 },
  { name: "typeorm-data-source", role: "phase3", root: "C:/dev/p11/projects/typeorm/packages/typeorm", src: "src", active: "src/data-source/DataSource.ts", depth: 1 },
  // P18-C3B holdout, fixed before any C3B run: typeorm SelectQueryBuilder.ts, depth 1 (same repository as the C3A2
  // holdout, a different subgraph). Never used for tuning.
  { name: "typeorm-select-qb", role: "holdout-c3b", root: "C:/dev/p11/projects/typeorm/packages/typeorm", src: "src", active: "src/query-builder/SelectQueryBuilder.ts", depth: 1 },
  { name: "typeorm-entity-manager", role: "holdout-c3a2", root: "C:/dev/p11/projects/typeorm/packages/typeorm", src: "src", active: "src/entity-manager/EntityManager.ts", depth: 1 },
  { name: "excalidraw-scene", role: "holdout-c2b", root: "C:/dev/p11/projects/excalidraw/packages/element", src: "src", active: "src/Scene.ts", depth: 2 },
];
const only = new Set(process.argv.slice(2));
const outDir = path.join(here, "graphs");
fs.mkdirSync(outDir, { recursive: true });
for (const c of CASES) {
  if (only.size && !only.has(c.name)) continue;
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === "node_modules" || e.name.startsWith(".") || e.name === "__tests__" || e.name === "__tests_dts__") continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (c.ext ? c.ext.test(e.name) : /\.(ts|tsx)$/.test(e.name) && !/\.d\.ts$/.test(e.name)) files.push(p); } };
  walk(path.join(c.root, c.src));
  const active = path.join(c.root, c.active);
  const t0 = performance.now();
  const r = await analyzeWorkspaceDepth({ code: fs.readFileSync(active, "utf8"), fileName: active, languageId: c.lang ?? "typescript", traceMode: false, graphDepth: c.depth, traceScope: "current-depth", workspaceRoot: c.root, filePaths: files, cacheEnabled: false, readFile: async (p) => fs.readFileSync(p, "utf8") });
  const graph = r.graph ?? r;
  const ms = Math.round(performance.now() - t0);
  fs.writeFileSync(path.join(outDir, `${c.name}.json`), JSON.stringify({ name: c.name, role: c.role, workspaceRoot: c.root.replace(/\\/g, "/"), active: c.active, depth: c.depth, graph }));
  console.log(JSON.stringify({ name: c.name, role: c.role, files: files.length, nodes: graph.nodes.length, relations: graph.edges.length, analysisMs: ms }));
}
