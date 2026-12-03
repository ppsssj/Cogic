// P18-C3D: node port orientation (lab). Policies O0 (product) / O1 (left-right swap) / O2 (opposite sides, 4) /
// O3 (distinct sides, ≤ 12), optionally with member-row orientation (left-right only). Positions and sizes never change.
// Decision: per node, the candidate with the least estimated cost over its incident drawn relations (stub-to-stub
// Manhattan distance + a wrap-around penalty when a stub points away from its partner), partners at their current
// orientation; deterministic sweeps in node-id order (≤ SWEEPS), with hysteresis. Evaluation: real canonical routes
// (and the product refined batch for the chosen policies) over the whole graph.
// Usage: node build/c3d-orient.mjs <graph...>   env: ARMS=O0,O1,... REFINE=O0,O2m ... SVG=1
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith, type Drawn, type Orientation } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { CLASS_HEADER_ANCHOR_Y, CLASS_ROWS } from "../../../../src/shared/graphSizeSpec";
import { measureGeometry, segmentHitsBox, type Obstacle } from "../../../../src/shared/geometryMetrics";
import { ObstacleIndex, bboxOf, analyzeRoute, cornerMetrics, evaluateRoutes, routeBatch, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { flatten, type Cmd } from "../../../../src/shared/pathGeometry";
import { ROUTING_CONFIG, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import { commandsToPath, type Side } from "../../../../src/shared/edgeRoute";
import type { LayoutBox } from "../../../../src/shared/layoutTransition";
import type { GraphNode, GraphPayload } from "../../../../src/shared/protocol";
import { adaptiveWide, sizeFor, shapeObstacles } from "./c3c-shape";

export const PARAMS = { stub: 30, sweeps: 3, minGainPx: 40, minGainFrac: 0.05 } as const;
const ROW_LEFT = 42, ROW_RIGHT = 13, HANDLE = 4, GROUP_HEADER_H = 46;
const est = (id: string) => 90 + 6.5 * (id.replace(/:0$/, "").split(/[\\/]/).pop() ?? "").length;
type Pair = { in: Side; out: Side };
const N = (s: Side) => (s === "left" ? { x: -1, y: 0 } : s === "right" ? { x: 1, y: 0 } : s === "top" ? { x: 0, y: -1 } : { x: 0, y: 1 });
const ALL: Side[] = ["left", "right", "top", "bottom"];
const DEFAULT: Pair = { in: "left", out: "right" };
export type PolicyId = "O0" | "O1" | "O2" | "O3";
function pairs(policy: PolicyId, allowed: Side[]): Pair[] {
  const ok = (p: Pair) => allowed.includes(p.in) && allowed.includes(p.out) && p.in !== p.out;
  const base: Pair[] = policy === "O0" ? [DEFAULT]
    : policy === "O1" ? [DEFAULT, { in: "right", out: "left" }]
    : policy === "O2" ? [DEFAULT, { in: "right", out: "left" }, { in: "top", out: "bottom" }, { in: "bottom", out: "top" }]
    : ALL.flatMap((i) => ALL.filter((o) => o !== i).map((o) => ({ in: i, out: o })));
  return base.filter(ok);
}

export type Geometry = { aspect: number; twoCol: "none" | "all"; tag: string };
export function runGraph(name: string, arms: string[], refineArms: string[], svg: boolean, geo: Geometry = { aspect: 1.6, twoCol: "none", tag: "" }, o4Limits = { candidates: 60, ms: 180000 }) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { role: string; workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph); const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
  const rowIndex = new Map<string, { card: string; index: number }>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) { const i = rowsOf.get(n.parentId) ?? 0; rowIndex.set(n.id, { card: n.parentId, index: i }); rowsOf.set(n.parentId, i + 1); }
  const st = groupState(g, "symbol", d.workspaceRoot);
  // P18-C3D §9: optional C3C two-column geometry (S1: every class with ≥ 2 members), same layout code as c3c-shape
  const two = new Set<string>(geo.twoCol === "all" ? [...rowsOf].filter(([, m]) => m >= 2).map(([id]) => id) : []);
  const sizeOf2 = (n: GraphNode) => sizeFor(rowsOf.get(n.id) ?? 0, two.has(n.id));
  const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, { aspect: geo.aspect, revision: 1 }, geo.twoCol === "all" ? { cards: (_f, children, _s, tgt) => adaptiveWide(children, g, sizeOf2, tgt) } : {}));
  for (const id of two) { const b = boxes.get(id); if (b) boxes.set(id, { ...b, ...sizeFor(rowsOf.get(id) ?? 0, true) }); }
  const hasChild = new Set<string>(); for (const b of boxes.values()) if (b.parent) hasChild.add(b.parent);
  const obstacles = two.size ? shapeObstacles(boxes, rowsOf, two) : routeObstaclesOf(boxes, rowsOf, est); const index = new ObstacleIndex(obstacles);
  const metricObs: Obstacle[] = obstacles.filter((x) => x.kind !== "group").map((x) => ({ id: x.id, box: x.box, owner: x.owner === x.id ? undefined : x.owner }));
  const twoArg = two.size ? two : undefined;
  const base = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot, twoArg);
  // ---- orientable units and their allowed sides (PORT-CONSTRAINTS.md)
  const nodeAllowed = (id: string): Side[] => {
    const b = boxes.get(id)!;
    if (b.kind === "code") return (rowsOf.get(id) ?? 0) > 0 ? ["left", "right", "top"] : ALL; // class: bottom would cross its rows
    return hasChild.has(id) ? ["left", "right", "top"] : ALL; // expanded group: bottom would cross its content
  };
  // anchor of a drawn end under an orientation (mirror of lab drawnRoutes' point(); ports ignored for the estimate)
  const anchor = (nodeId: string, handle: string, o: Orientation) => {
    const b = boxes.get(nodeId)!;
    const m = handle.match(/^(in|out)-child-(right-)?(.+)$/);
    if (m) {
      const r = rowIndex.get(m[3])!;
      if (two.has(nodeId)) { const half = Math.ceil((rowsOf.get(nodeId) ?? 0) / 2), col = r.index < half ? 0 : 1, ri = col ? r.index - half : r.index; const y2 = b.y + CLASS_ROWS.firstTop + ri * CLASS_ROWS.pitch + CLASS_ROWS.rowHeight / 2; return { x: col ? b.x + b.w - ROW_RIGHT + HANDLE : b.x + ROW_LEFT - HANDLE, y: y2, pos: (col ? "right" : "left") as Side, box: b }; }
      const y = b.y + CLASS_ROWS.firstTop + r.index * CLASS_ROWS.pitch + CLASS_ROWS.rowHeight / 2;
      const mo = !m[2] ? o.member.get(m[3]) : undefined;
      const right = mo ? (m[1] === "out" ? mo.out : mo.in) === "right" : m[1] === "out" || Boolean(m[2]);
      return { x: right ? b.x + b.w - ROW_RIGHT + HANDLE : b.x + ROW_LEFT - HANDLE, y, pos: (right ? "right" : "left") as Side, box: b };
    }
    const isGroup = b.kind !== "code";
    const cy = isGroup ? b.y + GROUP_HEADER_H * 0.04 : (rowsOf.get(nodeId) ?? 0) > 0 ? b.y + CLASS_HEADER_ANCHOR_Y : b.y + b.h / 2;
    let side: Side;
    const no = o.node.get(nodeId);
    if (handle === "in-control") side = no?.in ?? "left";
    else if (handle === "out-control" || handle === "in-control-right") side = handle === "out-control" ? no?.out ?? "right" : "right";
    else if (handle === "in-dataflow") side = "top";
    else if (handle === "out-module") return { x: b.x + b.w / 2 + 110, y: cy, pos: "right" as Side, box: b };
    else side = "bottom";
    const x = side === "left" ? b.x - HANDLE : side === "right" ? b.x + b.w + HANDLE : b.x + b.w / 2;
    const y = side === "top" ? b.y - HANDLE : side === "bottom" ? b.y + b.h + HANDLE : cy;
    return { x, y, pos: side, box: b };
  };
  type A = ReturnType<typeof anchor>;
  const wrap = (a: A, toward: { x: number; y: number }) => {
    const n = N(a.pos); const s = { x: a.x + n.x * PARAMS.stub, y: a.y + n.y * PARAMS.stub };
    return n.x * (toward.x - s.x) + n.y * (toward.y - s.y) < 0 ? (n.x ? a.box.h / 2 : a.box.w / 2) + 2 * PARAMS.stub : 0;
  };
  const edgeCost = (a: A, b: A) => {
    const na = N(a.pos), nb = N(b.pos);
    const sa = { x: a.x + na.x * PARAMS.stub, y: a.y + na.y * PARAMS.stub }, sb = { x: b.x + nb.x * PARAMS.stub, y: b.y + nb.y * PARAMS.stub };
    return Math.abs(sa.x - sb.x) + Math.abs(sa.y - sb.y) + wrap(a, sb) + wrap(b, sa);
  };
  // incident control / member ends per unit
  const control = (h: string) => h === "in-control" || h === "out-control";
  const memberH = (h: string) => /^(in|out)-child-(?!right-)/.test(h);
  const incident = new Map<string, Drawn[]>();
  for (const r of base) {
    if (r.source === r.target) continue; // same-card brackets keep their policy
    for (const [node, h] of [[r.source, r.sourceHandle], [r.target, r.targetHandle]] as const) {
      const key = control(h) ? `n:${node}` : memberH(h) && !two.has(node) ? `m:${h.replace(/^(in|out)-child-/, "")}` : null;
      if (key) (incident.get(key) ?? incident.set(key, []).get(key)!).push(r);
    }
  }
  const unitCost = (rs: Drawn[], o: Orientation) => rs.reduce((s, r) => s + edgeCost(anchor(r.source, r.sourceHandle, o), anchor(r.target, r.targetHandle, o)), 0);
  const decide = (policy: PolicyId, members: boolean) => {
    const t0 = performance.now();
    const node = new Map<string, Pair>(), member = new Map<string, { in: "left" | "right"; out: "left" | "right" }>();
    const o: Orientation = { node, member };
    const units = [...incident.keys()].sort();
    let changes = 0, sweeps = 0, evaluated = 0;
    for (; sweeps < PARAMS.sweeps; sweeps++) {
      let changed = 0;
      for (const u of units) {
        const rs = incident.get(u)!;
        const isNode = u.startsWith("n:"), id = u.slice(2);
        if (!isNode && !members) continue;
        const cands: Pair[] = isNode ? pairs(policy, nodeAllowed(id)) : [DEFAULT, { in: "right", out: "left" }];
        if (cands.length < 2) continue;
        const cur = isNode ? node.get(id) ?? DEFAULT : member.get(id) ?? DEFAULT;
        const set = (p: Pair) => { if (isNode) { if (p.in === "left" && p.out === "right") node.delete(id); else node.set(id, p); } else { if (p.in === "left" && p.out === "right") member.delete(id); else member.set(id, p as { in: "left" | "right"; out: "left" | "right" }); } };
        const curCost = unitCost(rs, o);
        let best = cur, bestCost = curCost;
        for (const p of cands) { set(p); evaluated++; const c = unitCost(rs, o); if (c < bestCost - 1e-9) { best = p; bestCost = c; } }
        const gain = curCost - bestCost;
        set(gain > Math.max(PARAMS.minGainPx, PARAMS.minGainFrac * curCost) ? best : cur);
        if ((best.in !== cur.in || best.out !== cur.out) && gain > Math.max(PARAMS.minGainPx, PARAMS.minGainFrac * curCost)) changed++;
      }
      changes += changed;
      if (!changed) { sweeps++; break; }
    }
    return { o, ms: performance.now() - t0, changes, sweeps, evaluated, units: units.length };
  };
  // ---- evaluation
  const unrelatedOverlap = (fin: RouteEnds[]) => {
    const lines = new Map<string, Array<[number, number, string]>>(); const byId = new Map(fin.map((e) => [e.id, e]));
    for (const e of fin) { const pts = flatten(e.cmds as Cmd[], 8); for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k]; const h = Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 1, v = Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 1; if (!h && !v) continue; const key = h ? `h${Math.round(a.y)}` : `v${Math.round(a.x)}`; (lines.get(key) ?? lines.set(key, []).get(key)!).push(h ? [Math.min(a.x, b.x), Math.max(a.x, b.x), e.id] : [Math.min(a.y, b.y), Math.max(a.y, b.y), e.id]); } }
    let fan = 0, unrel = 0;
    for (const l of lines.values()) { l.sort((p, q) => p[0] - q[0]); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j][0] < l[i][1]; j++) { if (l[i][2] === l[j][2]) continue; const ov = Math.min(l[i][1], l[j][1]) - l[j][0]; if (ov <= 0) continue; const a = byId.get(l[i][2])!, b = byId.get(l[j][2])!; if (a.source === b.source || a.target === b.target || (a.source === b.target && a.target === b.source)) fan += ov; else unrel += ov; } }
    return { fan: Math.round(fan), unrelated: Math.round(unrel) };
  };
  const centre = (id: string) => { const b = boxes.get(id)!; return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
  const measure = (routes: Drawn[], routing: "R0" | "R3q") => {
    const ends: RouteEnds[] = routes.map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
    const t = performance.now();
    const fin = routing === "R0" ? ends : (() => { const b = routeBatch(ends, index, ROUTING_CONFIG.refined); return ends.map((e) => ({ ...e, cmds: b.final.get(e.id)! })); })();
    const routeMs = performance.now() - t;
    const m = measureGeometry(fin.map((e) => ({ id: e.id, cmds: e.cmds, ends: [e.source, e.target] })), metricObs);
    const ev = evaluateRoutes(fin, index);
    let corners = 0, ownRow = 0; const ratios: number[] = [];
    m.perEdge.forEach((pe, i) => { const e = fin[i]; if (e.source !== e.target) { const a = centre(e.source), b = centre(e.target); ratios.push(pe.length / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))); } });
    for (const e of fin) { corners += cornerMetrics(e.cmds).directional; ownRow += analyzeRoute(e, index, flatten(e.cmds as Cmd[], 8)).hits.filter((h) => h.own && h.kind === "row").length; }
    ratios.sort((a, b) => a - b);
    // port congestion: ends per (node, side) at the route's first / last point direction
    const ports = new Map<string, number>();
    for (const r of routes) { const c = r.cmds; const p0 = c[0].p, p1 = c[c.length - 1].p; const pe = [p1[p1.length - 2], p1[p1.length - 1]]; for (const [node, pt] of [[r.source, p0], [r.target, pe]] as const) { const b = boxes.get(node)!; const side = Math.abs(pt[0] - b.x) <= 6 ? "l" : Math.abs(pt[0] - b.x - b.w) <= 6 ? "r" : pt[1] <= b.y + 6 ? "t" : pt[1] >= b.y + b.h - 6 ? "b" : "in"; const k = `${node}|${side}`; ports.set(k, (ports.get(k) ?? 0) + 1); } }
    const lens = m.perEdge.map((e) => e.length).sort((a, b) => a - b);
    return { through: m.intersectingEdges, intersections: m.intersections, crossings: m.crossings, overlap: Math.round(m.overlapLength), ...unrelatedOverlap(fin), length: Math.round(m.totalLength), median: Math.round(lens[Math.floor(lens.length / 2)] ?? 0), p95: Math.round(ev.length.p95), detourMedian: +(ratios[Math.floor(ratios.length / 2)] ?? 0).toFixed(3), detourP95: +(ratios[Math.floor(ratios.length * 0.95)] ?? 0).toFixed(3), bends: m.bends, corners, ownRow, portMax: Math.max(0, ...ports.values()), routeMs: Math.round(routeMs), fin };
  };
  const arr0 = [...boxes.values()]; const W = Math.max(...arr0.map((b) => b.x + b.w)) - Math.min(...arr0.map((b) => b.x)), H = Math.max(...arr0.map((b) => b.y + b.h)) - Math.min(...arr0.map((b) => b.y));
  const out: Record<string, unknown> = { graph: name, role: d.role, edges: base.length, units: incident.size, geometry: { ...geo, twoColumn: two.size, width: Math.round(W), height: Math.round(H), fitZoom: +Math.min(1600 / W, 1600 / geo.aspect / H).toFixed(4) } };
  const armDefs: Record<string, [PolicyId, boolean]> = { O0: ["O0", false], O1: ["O1", false], O2: ["O2", false], O3: ["O3", false], O0m: ["O0", true], O1m: ["O1", true], O2m: ["O2", true], O3m: ["O3", true] };
  const r0 = measure(base, "R0");
  const baseLen = new Map(r0.fin.map((e) => [e.id, 0]));
  void baseLen;
  const baseLenById = new Map(measureGeometry(r0.fin.map((e) => ({ id: e.id, cmds: e.cmds, ends: [e.source, e.target] })), metricObs).perEdge.map((p) => [p.id, p.length]));
  // O4: route-aware verification of O3m's switches, one at a time, whole-graph canonical metrics (PREREGISTRATION addendum)
  const o4 = () => {
    const t0 = performance.now();
    const proposal = decide("O3", true).o;
    const O0o: Orientation = { node: new Map(), member: new Map() };
    const units = [...incident.keys()].filter((u) => (u.startsWith("n:") ? proposal.node.has(u.slice(2)) : proposal.member.has(u.slice(2))));
    const gainOf = (u: string) => { const rs = incident.get(u)!; const one: Orientation = { node: new Map(u.startsWith("n:") ? [[u.slice(2), proposal.node.get(u.slice(2))!]] : []), member: new Map(u.startsWith("m:") ? [[u.slice(2), proposal.member.get(u.slice(2))!]] : []) }; return unitCost(rs, O0o) - unitCost(rs, one); };
    units.sort((a, b) => gainOf(b) - gainOf(a) || (a < b ? -1 : 1));
    const node = new Map<string, Pair>(), member = new Map<string, { in: "left" | "right"; out: "left" | "right" }>();
    const o: Orientation = { node, member };
    let cur = r0 as unknown as Record<string, number>; let tried = 0, kept = 0;
    for (const u of units.slice(0, o4Limits.candidates)) {
      if (performance.now() - t0 > o4Limits.ms) break;
      tried++;
      const id = u.slice(2);
      if (u.startsWith("n:")) node.set(id, proposal.node.get(id)!); else member.set(id, proposal.member.get(id)!);
      const m = measure(drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot, twoArg, o), "R0") as unknown as Record<string, number>;
      if (m.length < cur.length && m.through <= cur.through && m.crossings <= cur.crossings && m.ownRow <= cur.ownRow && m.unrelated <= cur.unrelated) { cur = m; kept++; }
      else if (u.startsWith("n:")) node.delete(id); else member.delete(id);
    }
    return { o, ms: performance.now() - t0, changes: kept, sweeps: tried, evaluated: tried, units: units.length };
  };
  // P18-C3D.1 M2: M1 (member rows only) + cheap safety checks on straight stub-to-stub segments (PREREGISTRATION)
  const M2 = { minGainPx: 80, minGainFrac: 0.15, budgetMs: 50 } as const;
  const stubOf = (a: A, member: boolean) => member ? { x: a.pos === "right" ? a.box.x + a.box.w + 14 : a.box.x - 14, y: a.y } : { x: a.x + N(a.pos).x * PARAMS.stub, y: a.y + N(a.pos).y * PARAMS.stub };
  const segHits = (p: { x: number; y: number }, q: { x: number; y: number }, ownCard: string, ends: [string, string]) => {
    let foreign = 0, own = 0;
    for (const ob of index.query(bboxOf([p, q], 2))) {
      const b = { x: ob.box.x + 2, y: ob.box.y + 2, w: Math.max(0, ob.box.w - 4), h: Math.max(0, ob.box.h - 4) };
      if (!segmentHitsBox(p, q, b)) continue;
      if (ob.owner === ownCard) own++; else if (ob.owner !== ends[0] && ob.owner !== ends[1]) foreign++;
    }
    return { foreign, own };
  };
  const rowHits = (memberId: string, rs: Drawn[], o: Orientation) => {
    const card = rowIndex.get(memberId)!.card; let foreign = 0, own = 0;
    for (const r of rs) {
      const a = anchor(r.source, r.sourceHandle, o), b = anchor(r.target, r.targetHandle, o);
      const h = segHits(stubOf(a, memberH(r.sourceHandle)), stubOf(b, memberH(r.targetHandle)), card, [r.source, r.target]);
      foreign += h.foreign; own += h.own;
    }
    return { foreign, own };
  };
  const m2 = () => {
    const t0 = performance.now();
    const m1 = decide("O0", true);
    const member = new Map(m1.o.member); const o: Orientation = { node: m1.o.node, member };
    const dropped: Record<string, number> = { gain: 0, foreign: 0, own: 0 };
    for (const id of [...member.keys()].sort()) {
      const rs = incident.get(`m:${id}`)!; const side = member.get(id)!;
      const withCost = unitCost(rs, o), withHits = rowHits(id, rs, o);
      member.delete(id);
      const withoutCost = unitCost(rs, o), withoutHits = rowHits(id, rs, o);
      const gain = withoutCost - withCost;
      if (gain < Math.max(M2.minGainPx, M2.minGainFrac * withoutCost)) { dropped.gain++; continue; }
      if (withHits.foreign > withoutHits.foreign) { dropped.foreign++; continue; }
      if (withHits.own > withoutHits.own) { dropped.own++; continue; }
      member.set(id, side);
    }
    const ms = performance.now() - t0;
    const over = ms > M2.budgetMs;
    return { o: over ? { node: new Map(), member: new Map() } as Orientation : o, ms, changes: member.size, sweeps: m1.sweeps, evaluated: m1.evaluated, units: m1.units, dropped, m1Switches: m1.o.member.size, budgetExceeded: over };
  };
  for (const arm of arms) {
    const [pol, mem] = arm === "O4" ? (["O3", true] as [PolicyId, boolean]) : arm === "M0" ? (["O0", false] as [PolicyId, boolean]) : arm === "M1" || arm === "M2" ? (["O0", true] as [PolicyId, boolean]) : armDefs[arm];
    const dec = arm === "O4" ? o4() : arm === "M2" ? m2() : decide(pol, mem);
    const tr = performance.now();
    const routes = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot, twoArg, dec.o);
    const drawMs = performance.now() - tr;
    const R0 = arm === "O0" ? r0 : measure(routes, "R0");
    // estimate vs real: per re-oriented unit, estimated gain vs the real canonical length change of its incident relations
    const lenById = new Map(measureGeometry(R0.fin.map((e) => ({ id: e.id, cmds: e.cmds, ends: [e.source, e.target] })), metricObs).perEdge.map((p) => [p.id, p.length]));
    const pairsEst: Array<[number, number]> = [];
    const O0o: Orientation = { node: new Map(), member: new Map() };
    for (const [u, rs] of incident) {
      const id = u.slice(2); const flipped = u.startsWith("n:") ? dec.o.node.has(id) : dec.o.member.has(id);
      if (!flipped) continue;
      const estGain = unitCost(rs, O0o) - unitCost(rs, dec.o);
      const realGain = rs.reduce((s, r) => s + (baseLenById.get(r.id) ?? 0) - (lenById.get(r.id) ?? 0), 0);
      pairsEst.push([estGain, realGain]);
    }
    const rank = (v: number[]) => { const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]); const r = new Array(v.length); o.forEach(([, i], k) => (r[i as number] = k)); return r as number[]; };
    const spearman = (() => { if (pairsEst.length < 3) return null; const a = rank(pairsEst.map((p) => p[0])), b = rank(pairsEst.map((p) => p[1])); const n = a.length; const ma = (n - 1) / 2; let num = 0, da = 0, db = 0; for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - ma); da += (a[i] - ma) ** 2; db += (b[i] - ma) ** 2; } return +(num / Math.sqrt(da * db)).toFixed(3); })();
    const flips: Record<string, number> = {};
    for (const p of dec.o.node.values()) { const k = `${p.in}/${p.out}`; flips[k] = (flips[k] ?? 0) + 1; }
    const res: Record<string, unknown> = { ...("dropped" in dec ? { m2: { dropped: (dec as { dropped: unknown }).dropped, m1Switches: (dec as { m1Switches: number }).m1Switches, budgetExceeded: (dec as { budgetExceeded: boolean }).budgetExceeded } } : {}), decideMs: +dec.ms.toFixed(2), drawMs: Math.round(drawMs), sweeps: dec.sweeps, evaluated: dec.evaluated, nodesReoriented: dec.o.node.size, membersReoriented: dec.o.member.size, flips, estVsReal: { n: pairsEst.length, spearman, realGainPositive: pairsEst.filter((p) => p[1] > 0).length, estTotal: Math.round(pairsEst.reduce((s, p) => s + p[0], 0)), realTotal: Math.round(pairsEst.reduce((s, p) => s + p[1], 0)) }, R0: { ...R0, fin: undefined } };
    if (refineArms.includes(arm)) { const R3 = measure(routes, "R3q"); res.R3q = { ...R3, fin: undefined }; if (svg) dump(name, arm, "R3q", R3.fin, dec.o); }
    if (svg) dump(name, arm, "R0", R0.fin, dec.o);
    out[arm] = res;
    const p = res.R0 as Record<string, number>; const b0 = r0 as unknown as Record<string, number>;
    const pc = (k: string) => (b0[k] ? `${(((p[k] - b0[k]) / b0[k]) * 100).toFixed(1)}%` : `${p[k]}`);
    console.log(`${(name + geo.tag).padEnd(22)} ${arm.padEnd(4)} flipped ${dec.o.node.size}+${dec.o.member.size}m (${dec.ms.toFixed(1)} ms) | R0 len ${pc("length")} thr ${pc("through")} x ${pc("crossings")} unrel ${pc("unrelated")} ownRow ${p.ownRow} detour-p95 ${p.detourP95} corners ${pc("corners")} port ${p.portMax} | est~real ρ ${spearman} real>0 ${pairsEst.filter((q) => q[1] > 0).length}/${pairsEst.length}` + (res.R3q ? ` | R3q thr ${(res.R3q as Record<string, number>).through} x ${(res.R3q as Record<string, number>).crossings} len ${(res.R3q as Record<string, number>).length}` : ""));
  }
  function dump(gname: string, arm: string, routing: string, fin: RouteEnds[], o: Orientation) {
    fs.mkdirSync("raw-c3d/svg", { recursive: true });
    const arr = [...boxes.values()]; const x0 = Math.min(...arr.map((b) => b.x)) - 40, y0 = Math.min(...arr.map((b) => b.y)) - 60, x1 = Math.max(...arr.map((b) => b.x + b.w)) + 40, y1 = Math.max(...arr.map((b) => b.y + b.h)) + 40;
    const rects = arr.map((b) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="6" fill="${b.kind === "code" ? (o.node.has(b.id) ? "#13324a" : "#1f2430") : "none"}" stroke="${o.node.has(b.id) ? "#4fd1c5" : b.kind === "code" ? "#3a4252" : "#2b3140"}" stroke-dasharray="${b.kind === "code" ? "" : "8 6"}" stroke-width="2"/>`).join("");
    // port debug: IN side (green) and OUT side (orange) marks for every unit with control ends
    const marks: string[] = [];
    for (const u of incident.keys()) {
      if (!u.startsWith("n:")) continue; const id = u.slice(2); const b = boxes.get(id)!; const p = o.node.get(id) ?? DEFAULT;
      for (const [side, col] of [[p.in, "#4ade80"], [p.out, "#fb923c"]] as const) { const cx = side === "left" ? b.x : side === "right" ? b.x + b.w : b.x + b.w / 2, cy = side === "top" ? b.y : side === "bottom" ? b.y + b.h : b.y + Math.min(b.h / 2, 44); marks.push(`<circle cx="${cx}" cy="${cy}" r="9" fill="${col}"/>`); }
    }
    const paths = fin.map((e) => `<path d="${commandsToPath(e.cmds as Cmd[])}" fill="none" stroke="#7aa2f7" stroke-opacity="0.55" stroke-width="2"/>`).join("");
    fs.writeFileSync(`raw-c3d/svg/${gname}${geo.tag}-${arm}-${routing}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" style="background:#0f1115">${rects}${paths}${marks.join("")}</svg>`);
  }
  out.O0base = { ...r0, fin: undefined };
  return out;
}

if (process.argv[1]?.endsWith("c3d-orient.mjs")) {
  const arms = (process.env.ARMS ?? "O0,O1,O2,O3,O1m,O2m,O3m").split(",");
  const refine = (process.env.REFINE ?? "").split(",").filter(Boolean);
  const aspects = (process.env.ASPECTS ?? "1.6").split(",").map(Number);
  const shapes = (process.env.SHAPES ?? "none").split(",") as Array<"none" | "all">;
  const lim = { candidates: Number(process.env.O4_CANDIDATES ?? 60), ms: Number(process.env.O4_MS ?? 180000) };
  const rows = process.argv.slice(2).flatMap((gname) => aspects.flatMap((aspect) => shapes.map((sh) => runGraph(gname, arms, refine, Boolean(process.env.SVG), { aspect, twoCol: sh, tag: process.env.ASPECTS || process.env.SHAPES ? `-a${aspect}-${sh === "all" ? "S1" : "S0"}` : "" }, lim))));
  fs.mkdirSync("raw-c3d", { recursive: true });
  fs.writeFileSync(`raw-c3d/orient-${process.env.TAG ?? "run"}.json`, JSON.stringify(rows, null, 1));
  process.exit(0);
}
