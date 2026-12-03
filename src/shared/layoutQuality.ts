/**
 * P18-C2B: headless readability measure of one layout state, for the guarded relation order (relationOrder.ts).
 *
 * The same pipeline as the P18-C2A / C2A2 layout lab (docs/p18/layout-lab/src/lab.ts drawnRoutes / obstaclesOf /
 * layoutMetrics), moved here unchanged so the product guard and the lab measure the same thing:
 *   boxes → projection (projectEdges, the level's group state) → P18-B anchors and port order (the rules of
 *   toReactFlowEdges / handleAnchor, from the size spec) → P18-C1 canonical routes (routeEdgeCommands) →
 *   P18-C1 measureGeometry (crossings, edges through unrelated boxes, bends, length).
 * It is a headless reproduction: absolute values are lab values, not live VS Code values (those come from the webview's
 * own routes). The guard only compares two layouts of the same state with the same measure.
 */
import type { GraphEdge, GraphPayload } from "./protocol";
import type { LayoutBox } from "./layoutTransition";
import { CLASS_HEADER_ANCHOR_Y, CLASS_ROWS } from "./graphSizeSpec";
import { projectEdges } from "./semanticProjection";
import { exitXFor, portOffset, routeEdgeCommands, sameCardXFor, type RouteEnd, type Side } from "./edgeRoute";
import { BEND_DEGREES, FLATTEN_STEP, segmentHitsBox, segmentsCross, type MetricEdge, type Obstacle } from "./geometryMetrics";
import { flatten, type Cmd, type Pt } from "./pathGeometry";

/** Member row insets measured in P18-A (world px): rows start 42 px from the card's left, end 13 px from its right. */
const ROW_LEFT = 42, ROW_RIGHT = 13, HANDLE = 4;
const GROUP_HEADER_W = 220, GROUP_HEADER_H = 46;

export type DrawnRoute = { id: string; source: string; target: string; kind: GraphEdge["kind"]; members: string[]; cmds: Cmd[] };

export function drawnRoutes(graph: GraphPayload, boxes: ReadonlyMap<string, LayoutBox>, files: ReadonlySet<string>, folders: ReadonlySet<string>, root: string | null | undefined): DrawnRoute[] {
  const proj = projectEdges(graph, files, folders, root);
  const rows = new Map<string, { card: string; index: number }>();
  const childCount = new Map<string, number>();
  const ids = new Set(graph.nodes.map((n) => n.id));
  for (const n of graph.nodes) {
    if (n.parentId && ids.has(n.parentId)) {
      const i = childCount.get(n.parentId) ?? 0;
      rows.set(n.id, { card: n.parentId, index: i });
      childCount.set(n.parentId, i + 1);
    }
  }
  const hasRows = (id: string) => (childCount.get(id) ?? 0) > 0;
  const ends = proj.drawn.map((e) => {
    const isDf = e.kind === "dataflow";
    const sameCard = e.source === e.target;
    const sHandle = e.sourceHandleId ?? (sameCard || !isDf || hasRows(e.source) ? "out-control" : "out-dataflow");
    const tHandle = sameCard
      ? (e.targetHandleId?.startsWith("in-child-") ? `in-child-right-${e.targetHandleId.slice(9)}` : "in-control-right")
      : (e.targetHandleId ?? (isDf && !hasRows(e.target) ? "in-dataflow" : "in-control"));
    return { e, sHandle, tHandle, sameCard };
  });
  const point = (nodeId: string, handle: string): (RouteEnd & { member: boolean }) | null => {
    const b = boxes.get(nodeId);
    if (!b) {return null;}
    const m = handle.match(/^(in|out)-child-(right-)?(.+)$/);
    if (m) {
      const r = rows.get(m[3]);
      if (!r) {return null;}
      const y = b.y + CLASS_ROWS.firstTop + r.index * CLASS_ROWS.pitch + CLASS_ROWS.rowHeight / 2;
      const right = m[1] === "out" || Boolean(m[2]);
      return { x: right ? b.x + b.w - ROW_RIGHT + HANDLE : b.x + ROW_LEFT - HANDLE, y, pos: right ? "right" : "left", member: true };
    }
    const isGroup = b.kind === "fileGroup" || b.kind === "folderGroup";
    const headerMid = b.y + GROUP_HEADER_H * 0.04;
    if (handle === "out-module") {return { x: b.x + b.w / 2 + GROUP_HEADER_W / 2, y: headerMid, pos: "right", member: false };}
    if (handle === "out-module-dataflow") {return { x: b.x + b.w / 2, y: b.y + GROUP_HEADER_H * 0.54, pos: "bottom", member: false };}
    const cy = isGroup ? headerMid : hasRows(nodeId) ? b.y + CLASS_HEADER_ANCHOR_Y : b.y + b.h / 2;
    if (handle === "in-control") {return { x: b.x - HANDLE, y: cy, pos: "left", member: false };}
    if (handle === "out-control" || handle === "in-control-right") {return { x: b.x + b.w + HANDLE, y: cy, pos: "right", member: false };}
    if (handle === "in-dataflow") {return { x: b.x + b.w / 2, y: b.y - HANDLE, pos: "top", member: false };}
    return { x: b.x + b.w / 2, y: b.y + b.h + HANDLE, pos: "bottom", member: false };
  };
  // ports (toReactFlowEdges rules): ends on one segment ordered by the other end's y, then id
  const sideOf = (h: string) => {
    const m = h.match(/^(in|out)-child-(right-)?(.+)$/);
    if (m) {return `row:${m[3]}:${m[1] === "out" || m[2] ? "right" : "left"}`;}
    if (h === "out-control" || h === "in-control-right") {return "card:right";}
    if (h === "in-control") {return "card:left";}
    return null;
  };
  const seg = new Map<string, Array<{ i: number; end: "s" | "t"; key: number; id: string }>>();
  ends.forEach(({ e, sHandle, tHandle }, i) => {
    for (const [end, node, h, other, oh] of [["s", e.source, sHandle, e.target, tHandle], ["t", e.target, tHandle, e.source, sHandle]] as const) {
      const s = sideOf(h);
      if (!s) {continue;}
      const k = `${node}|${s}`;
      const list = seg.get(k) ?? [];
      list.push({ i, end, key: point(other, oh)?.y ?? 0, id: e.id });
      seg.set(k, list);
    }
  });
  const dy = ends.map(() => ({ s: 0, t: 0 }));
  for (const l of seg.values()) {
    l.sort((a, b) => a.key - b.key || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.end < b.end ? -1 : 1));
    l.forEach((x, k) => { dy[x.i][x.end] = portOffset(k, l.length); });
  }
  const lane = new Map<number, number>();
  const byCard = new Map<string, number[]>();
  ends.forEach(({ e, sameCard }, i) => {
    if (!sameCard) {return;}
    const list = byCard.get(e.source) ?? [];
    list.push(i);
    byCard.set(e.source, list);
  });
  const span = (i: number) => Math.abs((point(ends[i].e.source, ends[i].sHandle)?.y ?? 0) - (point(ends[i].e.target, ends[i].tHandle)?.y ?? 0));
  for (const idx of byCard.values()) {idx.sort((a, b) => span(a) - span(b) || (ends[a].e.id < ends[b].e.id ? -1 : 1)).forEach((i, k) => lane.set(i, k));}
  const out: DrawnRoute[] = [];
  ends.forEach(({ e, sHandle, tHandle, sameCard }, i) => {
    const s = point(e.source, sHandle), t = point(e.target, tHandle);
    if (!s || !t) {return;}
    const sb = boxes.get(e.source)!, tb = boxes.get(e.target)!;
    const se: RouteEnd = { x: s.x, y: s.y, pos: s.pos as Side, dy: dy[i].s || undefined, exitX: !sameCard && s.member ? exitXFor(sb.x, sb.w, s.pos as Side) : undefined };
    const te: RouteEnd = { x: t.x, y: t.y, pos: t.pos as Side, dy: dy[i].t || undefined, exitX: !sameCard && t.member ? exitXFor(tb.x, tb.w, t.pos as Side) : undefined };
    const r = routeEdgeCommands(se, te, { kind: e.kind === "dataflow" ? "smoothstep" : "bezier", lane: 0, sameCardX: lane.has(i) ? sameCardXFor(sb.x, sb.w, lane.get(i)!) : undefined });
    out.push({ id: e.id, source: e.source, target: e.target, kind: e.kind, members: e.members.map((m) => m.id), cmds: r.cmds });
  });
  return out;
}

/** Obstacles of the P18-C1 metric: code cards, their member rows (owned by the card) and group headers. */
export function layoutObstacles(boxes: ReadonlyMap<string, LayoutBox>, graph: GraphPayload): Obstacle[] {
  const ids = new Set(graph.nodes.map((n) => n.id));
  const rowsOf = new Map<string, number>();
  for (const n of graph.nodes) {if (n.parentId && ids.has(n.parentId)) {rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);}}
  const out: Obstacle[] = [];
  for (const [id, b] of boxes) {
    if (b.kind === "code") {
      out.push({ id, box: { x: b.x, y: b.y, w: b.w, h: b.h } });
      for (let i = 0; i < (rowsOf.get(id) ?? 0); i++) {
        out.push({ id: `row:${id}:${i}`, owner: id, box: { x: b.x + ROW_LEFT, y: b.y + CLASS_ROWS.firstTop + i * CLASS_ROWS.pitch, w: b.w - ROW_LEFT - ROW_RIGHT, h: CLASS_ROWS.rowHeight } });
      }
    } else {
      out.push({ id: `header:${id}`, owner: id, box: { x: b.x + b.w / 2 - GROUP_HEADER_W / 2, y: b.y - GROUP_HEADER_H * 0.46, w: GROUP_HEADER_W, h: GROUP_HEADER_H } });
    }
  }
  return out;
}

export type LayoutQuality = {
  edges: number;
  crossings: number;
  /** edges that pass through at least one unrelated card, member row or group header */
  throughEdges: number;
  bends: number;
  totalLength: number;
  bboxArea: number;
  aspect: number;
  /** relation ids carried by the drawn routes (sorted); the guard checks the set is unchanged */
  relationIds: string[];
};

const CELL = 128, INSET = 2, OFF = 1 << 20, SPAN = 1 << 21;

/**
 * The guard's subset of measureGeometry (crossings, edges through unrelated obstacles, bends, length) with the same
 * definitions and the same arithmetic, faster: numeric grid keys, a bounding-box test before each segment pair, and an
 * early exit once an edge hits an obstacle (only whether it hits counts here). A pair of routes crosses when any two of
 * their segments properly cross, which does not depend on the grid. Equality with measureGeometry is tested
 * (src/test/p18c2bLayoutOrder.test.ts) and checked on the lab graphs.
 */
export function guardGeometry(edges: readonly MetricEdge[], obstacles: readonly Obstacle[]) {
  const lines: Pt[][] = edges.map((e) => flatten(e.cmds as Cmd[], FLATTEN_STEP));
  const cosLimit = Math.cos((BEND_DEGREES * Math.PI) / 180);
  let totalLength = 0, bends = 0;
  for (const pts of lines) {
    let length = 0;
    for (let k = 1; k < pts.length; k++) {length += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);}
    totalLength += length;
    let prev: Pt | null = null;
    for (let k = 1; k < pts.length; k++) {
      const dx = pts[k].x - pts[k - 1].x, dy = pts[k].y - pts[k - 1].y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) {continue;}
      const dir = { x: dx / len, y: dy / len };
      if (prev && prev.x * dir.x + prev.y * dir.y < cosLimit) {bends++;}
      prev = dir;
    }
  }
  const cells = (x0: number, y0: number, x1: number, y1: number, visit: (k: number) => void) => {
    const ax = Math.floor(Math.min(x0, x1) / CELL), bx = Math.floor(Math.max(x0, x1) / CELL);
    const ay = Math.floor(Math.min(y0, y1) / CELL), by = Math.floor(Math.max(y0, y1) / CELL);
    for (let cx = ax; cx <= bx; cx++) {for (let cy = ay; cy <= by; cy++) {visit((cx + OFF) * SPAN + (cy + OFF));}}
  };
  const obstacleGrid = new Map<number, number[]>();
  obstacles.forEach((o, i) => cells(o.box.x, o.box.y, o.box.x + o.box.w, o.box.y + o.box.h, (k) => {
    const l = obstacleGrid.get(k);
    if (l) {l.push(i);} else {obstacleGrid.set(k, [i]);}
  }));
  const inset = obstacles.map((o) => ({ x: o.box.x + INSET, y: o.box.y + INSET, w: Math.max(0, o.box.w - 2 * INSET), h: Math.max(0, o.box.h - 2 * INSET) }));
  let throughEdges = 0;
  edges.forEach((e, i) => {
    const own = new Set(e.ends);
    const pts = lines[i];
    let hit = false;
    for (let k = 1; k < pts.length && !hit; k++) {
      cells(pts[k - 1].x, pts[k - 1].y, pts[k].x, pts[k].y, (c) => {
        if (hit) {return;}
        for (const oi of obstacleGrid.get(c) ?? []) {
          const o = obstacles[oi];
          if (own.has(o.id) || (o.owner && own.has(o.owner))) {continue;}
          if (segmentHitsBox(pts[k - 1], pts[k], inset[oi])) { hit = true; return; }
        }
      });
    }
    if (hit) {throughEdges++;}
  });
  // segments: flat arrays (edge, a, b, bounding box), bucketed by grid cell
  const segE: number[] = [], segA: Pt[] = [], segB: Pt[] = [], minX: number[] = [], maxX: number[] = [], minY: number[] = [], maxY: number[] = [];
  const grid = new Map<number, number[]>();
  lines.forEach((pts, e) => {
    for (let k = 1; k < pts.length; k++) {
      const s = segE.length, a = pts[k - 1], b = pts[k];
      segE.push(e); segA.push(a); segB.push(b);
      minX.push(Math.min(a.x, b.x)); maxX.push(Math.max(a.x, b.x)); minY.push(Math.min(a.y, b.y)); maxY.push(Math.max(a.y, b.y));
      cells(a.x, a.y, b.x, b.y, (c) => { const l = grid.get(c); if (l) {l.push(s);} else {grid.set(c, [s]);} });
    }
  });
  const n = edges.length;
  const crossed = new Set<number>();
  for (const list of grid.values()) {
    for (let i = 0; i < list.length; i++) {
      const s = list[i], es = segE[s];
      for (let j = i + 1; j < list.length; j++) {
        const t = list[j], et = segE[t];
        if (es === et) {continue;}
        if (maxX[s] < minX[t] || maxX[t] < minX[s] || maxY[s] < minY[t] || maxY[t] < minY[s]) {continue;}
        const pair = es < et ? es * n + et : et * n + es;
        if (crossed.has(pair)) {continue;}
        if (segmentsCross(segA[s], segB[s], segA[t], segB[t])) {crossed.add(pair);}
      }
    }
  }
  return { crossings: crossed.size, throughEdges, bends, totalLength };
}

/** The guard's measure of one layout state. */
export function measureLayoutQuality(graph: GraphPayload, boxes: ReadonlyMap<string, LayoutBox>, files: ReadonlySet<string>, folders: ReadonlySet<string>, root: string | null | undefined): LayoutQuality {
  const routes = drawnRoutes(graph, boxes, files, folders, root);
  const m = guardGeometry(routes.map((r): MetricEdge => ({ id: r.id, cmds: r.cmds, ends: [r.source, r.target] })), layoutObstacles(boxes, graph));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes.values()) {
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
  }
  const w = boxes.size ? x1 - x0 : 0, h = boxes.size ? y1 - y0 : 0;
  return {
    edges: routes.length,
    crossings: m.crossings,
    throughEdges: m.throughEdges,
    bends: m.bends,
    totalLength: m.totalLength,
    bboxArea: w * h,
    aspect: w / Math.max(1, h),
    relationIds: routes.flatMap((r) => r.members).sort(),
  };
}
