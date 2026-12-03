// P18-C3A routing lab: the product layout (C0, unchanged) and the P18-B anchors / P18-C1 canonical routes of every
// drawn relation; then R0 (canonical), R1 (local detour only), R2 (bounded orthogonal search only), R3 (hybrid policy)
// from src/shared/obstacleRoute.ts. Metrics: obstacle hits by kind (card / row / header / collapsed group; own re-entry
// apart), the P18-C1 measureGeometry numbers, crossings, overlap, length, bends, method counts, time.
// Usage: node build/c3-route.mjs <graph> [levels]  → raw-c3/<graph>.json
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith, type Level } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { CLASS_ROWS } from "../../../../src/shared/graphSizeSpec";
import { measureGeometry, type Obstacle } from "../../../../src/shared/geometryMetrics";
import { ChannelUse, ObstacleIndex, evaluateRoutes, nudgeChannels, refineRoute, type RouteObstacle, type RouteEnds, type RoutePolicy } from "../../../../src/shared/obstacleRoute";
import type { GraphPayload } from "../../../../src/shared/protocol";
import type { LayoutBox } from "../../../../src/shared/layoutTransition";

const [name, levelsArg] = process.argv.slice(2);
const levels = (levelsArg ?? "symbol,file").split(",") as Level[];
const PROFILE = { aspect: 1.6, revision: 1 };
const ROW_LEFT = 42, ROW_RIGHT = 13, HEADER_W = 220, HEADER_H = 46;
const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { role: string; workspaceRoot: string; graph: GraphPayload };
const graph = prepareGraph(d.graph);

/** The routing obstacles of a box set (OBSTACLE-MODEL.md): cards, rows, headers, collapsed group bodies. */
export function routeObstacles(boxes: Map<string, LayoutBox>, g: GraphPayload): RouteObstacle[] {
  const ids = new Set(g.nodes.map((n) => n.id));
  const rows = new Map<string, number>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rows.set(n.parentId, (rows.get(n.parentId) ?? 0) + 1);
  const hasChild = new Set([...boxes.values()].map((b) => b.parent).filter(Boolean) as string[]);
  const out: RouteObstacle[] = [];
  for (const [id, b] of boxes) {
    if (b.kind === "code") {
      out.push({ id, owner: id, kind: "card", box: { x: b.x, y: b.y, w: b.w, h: b.h } });
      for (let i = 0; i < (rows.get(id) ?? 0); i++) out.push({ id: `row:${id}:${i}`, owner: id, kind: "row", box: { x: b.x + ROW_LEFT, y: b.y + CLASS_ROWS.firstTop + i * CLASS_ROWS.pitch, w: b.w - ROW_LEFT - ROW_RIGHT, h: CLASS_ROWS.rowHeight } });
    } else {
      out.push({ id: `header:${id}`, owner: id, kind: "header", box: { x: b.x + b.w / 2 - HEADER_W / 2, y: b.y - HEADER_H * 0.46, w: HEADER_W, h: HEADER_H } });
      if (!hasChild.has(id)) out.push({ id, owner: id, kind: "group", box: { x: b.x, y: b.y + HEADER_H * 0.54, w: b.w, h: Math.max(0, b.h - HEADER_H * 0.54) } });
    }
  }
  return out;
}
const asMetric = (o: RouteObstacle[]): Obstacle[] => o.filter((x) => x.kind !== "group").map((x) => ({ id: x.id, box: x.box, owner: x.owner === x.id ? undefined : x.owner }));

const VARIANTS: Array<[string, RoutePolicy | null, boolean]> = [["R0 canonical", null, false], ["R1 local detour", { detour: true, search: false }, false], ["R2 orthogonal search", { detour: false, search: true }, false], ["R2s search + channel share cost", { detour: false, search: true }, true], ["R3 hybrid", { detour: true, search: true }, false], ["R3s hybrid + channel share cost", { detour: true, search: true }, true], ["R3n hybrid + channel nudging", { detour: true, search: true }, false], ["R2n search + channel nudging", { detour: false, search: true }, false]];
const rows: unknown[] = [];
for (const level of levels) {
  const st = groupState(graph, level, d.workspaceRoot);
  const boxes = canvasLayoutBoxes(graph, layoutWith(graph, st.files, st.folders, d.workspaceRoot, PROFILE));
  const routes = drawnRoutes(graph, boxes, st.files, st.folders, d.workspaceRoot);
  const obstacles = routeObstacles(boxes, graph);
  const index = new ObstacleIndex(obstacles);
  const ends: RouteEnds[] = routes.map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
  for (const [label, policy, share] of VARIANTS) {
    const t0 = performance.now();
    const use = share ? new ChannelUse() : undefined;
    const refined = policy ? ends.map((e) => refineRoute(e, index, policy, use)) : null;
    const ms = performance.now() - t0;
    const nudged = refined && label.includes("nudging") ? nudgeChannels(ends.map((e, i) => ({ e, r: refined[i] })), index) : null;
    const ms2 = performance.now() - t0;
    const out: RouteEnds[] = refined ? ends.map((e, i) => ({ ...e, cmds: nudged?.get(e.id) ?? refined[i].cmds })) : ends;
    const q = evaluateRoutes(out, index);
    const m = measureGeometry(out.map((e) => ({ id: e.id, cmds: e.cmds, ends: [e.source, e.target] })), asMetric(obstacles));
    const methods: Record<string, number> = {};
    const reasons: Record<string, number> = {};
    for (const r of refined ?? []) { methods[r.method] = (methods[r.method] ?? 0) + 1; if (r.reason) { const k = r.reason.replace(/\d+/g, "#"); reasons[k] = (reasons[k] ?? 0) + 1; } }
    const nanFree = out.every((e) => e.cmds.every((c) => c.p.every(Number.isFinite)));
    const anchorsKept = out.every((e, i) => { const a = e.cmds[0].p, b = ends[i].cmds[0].p, z = e.cmds[e.cmds.length - 1].p, y = ends[i].cmds[ends[i].cmds.length - 1].p; return a[0] === b[0] && a[1] === b[1] && z[z.length - 2] === y[y.length - 2] && z[z.length - 1] === y[y.length - 1]; });
    const row = {
      graph: name, role: d.role, level, variant: label, edges: out.length, ms: +ms2.toFixed(1), refineMs: +ms.toFixed(1), msPerEdge: +(ms / Math.max(1, out.length)).toFixed(3),
      methods, reasons, visitedMax: Math.max(0, ...(refined ?? []).map((r) => r.visited)),
      hitEdges: q.hitEdges, hits: q.hits, crossings: q.crossings, length: { total: Math.round(q.length.total), median: Math.round(q.length.median), p95: Math.round(q.length.p95) }, bends: q.bends,
      c1: { intersectingEdges: m.intersectingEdges, intersections: m.intersections, crossings: m.crossings, overlapLength: Math.round(m.overlapLength), bends: m.bends, totalLength: Math.round(m.totalLength) },
      nanFree, anchorsKept, relationIds: routes.flatMap((r) => r.members).length,
    };
    rows.push(row);
    console.log(`${name.padEnd(16)} ${level.padEnd(6)} ${label.padEnd(22)} hitEdges ${String(q.hitEdges).padStart(5)} card ${String(q.hits.card).padStart(5)} row ${String(q.hits.row).padStart(5)} hdr ${String(q.hits.header).padStart(4)} grp ${String(q.hits.group).padStart(4)} own ${String(q.hits.own).padStart(4)} | C1 thru ${String(m.intersectingEdges).padStart(5)} cross ${String(m.crossings).padStart(7)} overlap ${String(Math.round(m.overlapLength)).padStart(8)} len ${String(Math.round(m.totalLength)).padStart(9)} bends ${String(m.bends).padStart(5)} | ${ms2.toFixed(0)} ms ${JSON.stringify(methods)}`);
  }
}
fs.mkdirSync("raw-c3", { recursive: true });
fs.writeFileSync(path.join("raw-c3", `${name}.json`), JSON.stringify({ graph: name, role: d.role, peakRssMB: Math.round(process.resourceUsage().maxRSS / 1024), rows }, null, 1));
process.exit(0);
