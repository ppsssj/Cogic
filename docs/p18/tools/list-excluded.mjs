// P18-B: the excluded relations of one projection, with their real endpoints (name, kind, parent).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const repo = path.resolve(process.env.REPO);
const { analyzeWorkspaceDepth } = require(path.join(repo, "out/analyzer/depth.js"));
const proj = require(path.join(repo, "out/shared/semanticProjection.js"));
const root = path.resolve(process.argv[2]); const active = path.join(root, process.argv[3]); const depth = Number(process.argv[4] ?? 2);
const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === "node_modules" || e.name.startsWith(".")) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(e.name) && !/\.d\.ts$/.test(e.name)) files.push(p); } };
walk(path.join(root, "src"));
const r = await analyzeWorkspaceDepth({ code: fs.readFileSync(active, "utf8"), fileName: active, languageId: "typescript", traceMode: false, graphDepth: depth, traceScope: "current-depth", workspaceRoot: root, filePaths: files, cacheEnabled: false, readFile: async (p) => fs.readFileSync(p, "utf8") });
const raw = r.graph ?? r; const g = proj.resolveExternalDuplicates ? proj.resolveExternalDuplicates(raw).graph : raw;
const byId = new Map(g.nodes.map((n) => [n.id, n]));
const d = (id) => { const n = byId.get(id); return n ? `${n.name} [${n.kind}${n.parentId ? " in " + (byId.get(n.parentId)?.name ?? n.parentId.replace(/^.*\//, "")) + (byId.get(n.parentId)?.parentId ? " (nested)" : "") : ""}]` : id; };
const p = proj.projectEdges(g, new Set(), new Set(), root);
for (const x of p.excluded) { const e = g.edges.find((y) => y.id === x.id); console.log(x.reason.padEnd(24), x.kind.padEnd(10), d(e.source), "->", d(e.target)); }
