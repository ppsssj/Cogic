// P18-B, headless (layers A/B): relation counts through the projection of one build's compiled output (REPO/out).
// The analyzer runs as the panel does (Depth DEPTH, FILE active); the display graph applies the external-duplicate
// resolution when the build has it. Reports: analyzed relations; external nodes / duplicates resolved / ambiguous;
// drawn members, internal, excluded by reason; partition problems; member -> own class relations drawn.
// Usage: REPO=<repo with out/> node projection-counts.mjs <workspaceRoot> <activeFile> [depth]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const repo = path.resolve(process.env.REPO);
const { analyzeWorkspaceDepth } = require(path.join(repo, "out/analyzer/depth.js"));
const proj = require(path.join(repo, "out/shared/semanticProjection.js"));
const root = path.resolve(process.argv[2]);
const active = path.join(root, process.argv[3]);
const depth = Number(process.argv[4] ?? 2);
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === "node_modules" || e.name.startsWith(".")) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(e.name) && !/\.d\.ts$/.test(e.name)) files.push(p); } };
walk(path.join(root, "src"));
const r = await analyzeWorkspaceDepth({ code: fs.readFileSync(active, "utf8"), fileName: active, languageId: "typescript", traceMode: false, graphDepth: depth, traceScope: "current-depth", workspaceRoot: root, filePaths: files, cacheEnabled: false, readFile: async (p) => fs.readFileSync(p, "utf8") });
const raw = r.graph ?? r;
const resolved = proj.resolveExternalDuplicates ? proj.resolveExternalDuplicates(raw) : { graph: raw, resolution: null };
const g = resolved.graph;
const p = proj.projectEdges(g, new Set(), new Set(), root);
const byId = new Map(raw.nodes.map((n) => [n.id, n]));
const excluded = p.excluded.reduce((m, x) => ((m[x.reason] = (m[x.reason] ?? 0) + 1), m), {});
const ownClass = p.drawn.flatMap((d) => d.members).filter((m) => { const s = byId.get(m.source), t = byId.get(m.target); return (s?.parentId && s.parentId === m.target) || (t?.parentId && t.parentId === m.source); }).length;
const externalsWithAnalyzedTwin = raw.nodes.filter((n) => n.kind === "external" && raw.nodes.some((k) => k.kind !== "external" && k.kind !== "file" && k.id.slice(k.id.indexOf(":")) === n.id.slice(n.id.indexOf(":")))).length;
console.log(JSON.stringify({
  build: path.basename(repo), workspace: path.basename(root), active: process.argv[3], depth,
  relations: new Set(raw.edges.map((e) => e.id)).size, nodes: raw.nodes.length, externalNodes: raw.nodes.filter((n) => n.kind === "external").length,
  externalsWithAnalyzedTwinById: externalsWithAnalyzedTwin,
  duplicatesResolved: resolved.resolution ? resolved.resolution.aliases.size : 0, ambiguous: resolved.resolution ? resolved.resolution.ambiguous.length : 0,
  drawnEdges: p.drawn.length, drawnMembers: p.drawn.reduce((s, d) => s + d.members.length, 0), internal: p.internal.length, excluded,
  memberOwnClassDrawn: ownClass,
  partitionProblems: proj.checkEdgePartition(g, p).length, kindProblems: proj.checkDrawnEdgeKinds(g, p.drawn).length,
}));
