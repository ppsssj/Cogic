// Q2 payload growth, by cause. Compares the base payload with this build's: bytes of the new constructor nodes, bytes added by longer / moved edge ids and endpoints, and the edges that split in two.
// Usage: node payload.cjs   (read only)
const fs = require("fs"), path = require("path");
const BASE = require("C:/dev/cogic-q2base/out/analyzer/analyze.js"), NEW = require("C:/dev/Cogic/out/analyzer/analyze.js");
function listTs(dir, out = []) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (!/node_modules|\.git|dist/.test(e.name)) listTs(p, out); } else if (/\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(p); } return out; }
const JOBS = [["demo-checkout", "C:/dev/Cogic/docs/demo-workspace", "src/app/checkout.ts", 3], ["hono-base", "C:/dev/work/hono-w2", "src/hono-base.ts", 2], ["hono-context", "C:/dev/work/hono-w2", "src/context.ts", 2], ["ctor-complex", "C:/dev/Cogic/e2e/screens/fixtures/ctor", "src/complex.ts", 3]];
const run = (m, root, active, depth) => m.analyzeWithWorkspace({ active: { code: fs.readFileSync(active, "utf8"), fileName: active, languageId: "typescript" }, workspaceRoot: root, filePaths: listTs(root), cacheEnabled: false, depth, maxDepth: depth }).graph;
const len = (o) => JSON.stringify(o).length;
for (const [name, root, rel, depth] of JOBS) {
  const b = run(BASE, root, path.join(root, rel), depth), n = run(NEW, root, path.join(root, rel), depth);
  const ctorIds = new Set(n.nodes.filter((x) => x.role === "constructor").map((x) => x.id));
  const baseIds = new Set(b.edges.map((e) => e.id)), newIds = new Set(n.edges.map((e) => e.id));
  const moved = n.edges.filter((e) => !baseIds.has(e.id)), gone = b.edges.filter((e) => !newIds.has(e.id));
  const touch = (e) => ctorIds.has(e.source) || ctorIds.has(e.target);
  const total = len(n) - len(b), nodesBytes = n.nodes.filter((x) => ctorIds.has(x.id)).reduce((s, x) => s + len(x) + 1, 0);
  const edgeBytes = n.edges.reduce((s, e) => s + len(e) + 1, 0) - b.edges.reduce((s, e) => s + len(e) + 1, 0);
  console.log(JSON.stringify({ name, bytesBase: len(b), bytesNew: len(n), deltaBytes: total, deltaPct: +((100 * total) / len(b)).toFixed(2), ctorNodes: ctorIds.size, ctorNodeBytes: nodesBytes, edgeBytesDelta: edgeBytes, edgesBase: b.edges.length, edgesNew: n.edges.length, edgesMoved: moved.length, edgesGone: gone.length, movedTouchConstructor: moved.every(touch), avgIdLenBase: Math.round(b.edges.reduce((s, e) => s + e.id.length, 0) / b.edges.length), avgIdLenNew: Math.round(n.edges.reduce((s, e) => s + e.id.length, 0) / n.edges.length) }));
}
