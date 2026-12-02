// P18-A, layers A (analyzer) and B (semantic projection) for the anchor fixture, without VS Code.
// Runs the v0.1.0 analyzer (out/, compiled from this worktree with `npx tsc -p ./`) the way the panel does at
// Depth 1 with src/shapes.ts active, then projects the relations for three group states and reports, per relation:
// kind, original endpoints (name / kind / parent), the drawn endpoints and the handle each end uses, and where the
// end will be anchored (member row, class header, file header, group, plain card).
// Usage: node docs/p18/tools/anchor-layers.mjs [fixtureDir] [activeFile] > raw/anchor-layers.json
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..", "..");
const { analyzeWorkspaceDepth } = require(path.join(repo, "out/analyzer/depth.js"));
const { projectEdges, normalizePath } = require(path.join(repo, "out/shared/semanticProjection.js"));

const fixture = path.resolve(process.argv[2] ?? path.join(repo, "docs/p18/fixtures/anchor-fixture"));
const active = path.join(fixture, process.argv[3] ?? "src/shapes.ts");
const files = fs.readdirSync(path.join(fixture, "src")).filter((f) => f.endsWith(".ts")).map((f) => path.join(fixture, "src", f));
const result = await analyzeWorkspaceDepth({
  code: fs.readFileSync(active, "utf8"), fileName: active, languageId: "typescript",
  traceMode: false, graphDepth: Number(process.env.DEPTH ?? 1), traceScope: "current-depth",
  workspaceRoot: fixture, filePaths: files, cacheEnabled: false,
  readFile: async (p) => fs.readFileSync(p, "utf8"),
});
const graph = result.graph ?? result;
const byId = new Map(graph.nodes.map((n) => [n.id, n]));
const name = (id) => { const n = byId.get(id); return n ? `${n.name} [${n.kind}${n.parentId ? " in " + (byId.get(n.parentId)?.name ?? "?") : ""}]` : `? ${id}`; };
const anchorOf = (visibleId, handle, originalId) => {
  if (handle?.startsWith("out-child-") || handle?.startsWith("in-child-")) return "member row";
  if (handle === "out-module" || handle === "out-module-dataflow") return "file header (module code)";
  if (visibleId.startsWith("folder:")) return "folder group";
  const v = byId.get(visibleId);
  if (!v) return visibleId.startsWith("file:") || /\.ts$/.test(visibleId) ? "file group" : `? ${visibleId}`;
  if (v.kind === "file") return "file group";
  if (v.kind === "class") return visibleId === originalId ? "class header (class's own relation)" : "class header (REPRESENTATIVE of a member)";
  return `${v.kind} card`;
};
const fileKeys = [...new Set(graph.nodes.map((n) => normalizePath(n.file)))];
const states = {
  expanded: { files: new Set(), folders: new Set() },
  "logger.ts+util.ts collapsed": { files: new Set(fileKeys.filter((f) => /logger\.ts$|util\.ts$/.test(f))), folders: new Set() },
};
const out = {
  fixture, active: path.relative(fixture, active), depth: Number(process.env.DEPTH ?? 1),
  nodes: graph.nodes.map((n) => ({ id: n.id.replace(normalizePath(fixture), "<fx>"), name: n.name, kind: n.kind, parent: n.parentId ? byId.get(n.parentId)?.name ?? n.parentId : null })),
  relations: graph.edges.map((e) => ({ id: e.id.replace(new RegExp(normalizePath(fixture).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), "<fx>"), kind: e.kind, label: e.label ?? null, source: name(e.source), target: name(e.target) })),
  projections: {},
};
for (const [label, st] of Object.entries(states)) {
  const p = projectEdges(graph, st.files, st.folders, fixture);
  out.projections[label] = {
    drawn: p.drawn.flatMap((d) => d.members.map((m) => {
      const e = graph.edges.find((x) => x.id === m.id);
      return {
        kind: d.kind, relation: `${name(m.source)} -> ${name(m.target)}`, label: m.label ?? null,
        drawnAs: `${name(d.source)} -> ${name(d.target)}`, aggregate: d.aggregated ? d.members.length : 1,
        sourceHandle: d.sourceHandleId ?? "(default)", targetHandle: d.targetHandleId ?? "(default)",
        sourceAnchor: anchorOf(d.source, d.sourceHandleId, e?.source), targetAnchor: anchorOf(d.target, d.targetHandleId, e?.target),
      };
    })),
    internal: p.internal.map((i) => ({ kind: i.kind, relation: `${name(i.source)} -> ${name(i.target)}`, group: i.group.replace(normalizePath(fixture), "<fx>") })),
    excluded: p.excluded.map((x) => { const e = graph.edges.find((y) => y.id === x.id); return { kind: x.kind, reason: x.reason, relation: e ? `${name(e.source)} -> ${name(e.target)}` : x.id }; }),
  };
}
console.log(JSON.stringify(out, null, 1));
