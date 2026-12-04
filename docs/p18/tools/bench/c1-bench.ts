// P18-C1 transition candidates (CPU side, Node, same machine; Pixi stubbed). Edges move every frame as in a level
// transition. Candidates: (1) baseline v0.1.0/P18-B: React Flow path string -> parsePath -> adaptive tessellation
// (old code from bbc9180); (2) canonical numeric route + exact (adaptive) flat tessellation; (3) canonical route +
// motion (fixed) tessellation; (4) interpolation: per-frame lerp of precomputed from / to motion polylines (no routing,
// no tessellation of curves; ends are NOT re-anchored per frame). Also checks bezierCommands == getBezierPath.
import { getBezierPath, getSmoothStepPath, Position } from "reactflow";
import { parsePath } from "../../../../src/shared/pathGeometry";
import { bezierCommands, routeEdgeCommands, type PathFn } from "../../../../src/shared/edgeRoute";
import { tessellateEdge } from "../../../../webview-ui/src/webgl/edgeMeshes";
import { tessellateEdge as oldTessellate } from "./oldEdgeMeshes";
const N = Number(process.env.N ?? 1266), FRAMES = Number(process.env.FRAMES ?? 40), DATAFLOW = Number(process.env.DATAFLOW ?? 0.35);
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const edges = Array.from({ length: N }, () => ({ sx: rnd() * 6000, sy: rnd() * 6000, tx: rnd() * 6000, ty: rnd() * 6000, df: rnd() < DATAFLOW, lane: Math.floor(rnd() * 3) - 1 }));
const ss = getSmoothStepPath as unknown as PathFn;
// parity
let maxDiff = 0;
for (const e of edges.slice(0, 500)) {
  const [d, lx, ly] = getBezierPath({ sourceX: e.sx, sourceY: e.sy, sourcePosition: Position.Right, targetX: e.tx, targetY: e.ty, targetPosition: Position.Left });
  const rf = parsePath(d).flatMap((c) => c.p); const mine = bezierCommands(e.sx, e.sy, "right", e.tx, e.ty, "left");
  const ours = mine.cmds.flatMap((c) => c.p);
  for (let i = 0; i < rf.length; i++) maxDiff = Math.max(maxDiff, Math.abs(rf[i] - ours[i]));
  maxDiff = Math.max(maxDiff, Math.abs(lx - mine.labelX), Math.abs(ly - mine.labelY));
}
const time = (fn: (f: number) => void) => { const t0 = performance.now(); for (let f = 0; f < FRAMES; f++) fn(f); return +((performance.now() - t0) / FRAMES).toFixed(2); };
const ends = (e: typeof edges[number], f: number) => ({ s: { x: e.sx + f * 3.7, y: e.sy, pos: (e.df ? "bottom" : "right") as const }, t: { x: e.tx - f * 3.7, y: e.ty, pos: (e.df ? "top" : "left") as const } });
let verts = { base: 0, exact: 0, motion: 0 };
const base = time((f) => { for (const e of edges) { const { s, t } = ends(e, f);
  const [d] = e.df ? getSmoothStepPath({ sourceX: s.x, sourceY: s.y + e.lane * 18, targetX: t.x, targetY: t.y + e.lane * 18, sourcePosition: Position.Bottom, targetPosition: Position.Top, borderRadius: 18, offset: 30 + Math.abs(e.lane) * 22 }) : getBezierPath({ sourceX: s.x, sourceY: s.y, sourcePosition: Position.Right, targetX: t.x, targetY: t.y, targetPosition: Position.Left });
  verts.base += oldTessellate(parsePath(d)).part.vertices.length; } });
const exact = time((f) => { for (const e of edges) { const { s, t } = ends(e, f); const r = routeEdgeCommands(s, t, { kind: e.df ? "smoothstep" : "bezier", lane: e.lane }); verts.exact += tessellateEdge(r.cmds, "exact").part.vertices.length; } });
const motion = time((f) => { for (const e of edges) { const { s, t } = ends(e, f); const r = routeEdgeCommands(s, t, { kind: e.df ? "smoothstep" : "bezier", lane: e.lane }); verts.motion += tessellateEdge(r.cmds, "motion").part.vertices.length; } });
const routeOnly = time((f) => { for (const e of edges) { const { s, t } = ends(e, f); routeEdgeCommands(s, t, { kind: e.df ? "smoothstep" : "bezier", lane: e.lane }); } });
const bezierOnly = time((f) => { for (const e of edges) { if (e.df) continue; const { s, t } = ends(e, f); routeEdgeCommands(s, t, { kind: "bezier" }, ss); } });
// interpolation: from / to polylines at frame 0 and FRAMES (motion tessellation), lerp the vertex arrays per frame
const from = edges.map((e) => { const { s, t } = ends(e, 0); return tessellateEdge(routeEdgeCommands(s, t, { kind: e.df ? "smoothstep" : "bezier", lane: e.lane }).cmds, "motion").part.vertices; });
const to = edges.map((e) => { const { s, t } = ends(e, FRAMES); return tessellateEdge(routeEdgeCommands(s, t, { kind: e.df ? "smoothstep" : "bezier", lane: e.lane }).cmds, "motion").part.vertices; });
const sameTopo = from.filter((v, i) => v.length === to[i].length).length;
const out = from.map((v) => new Float32Array(v.length));
const lerp = time((f) => { const k = f / FRAMES; for (let i = 0; i < from.length; i++) { const a = from[i], b = to[i], o = out[i]; if (a.length !== b.length) continue; for (let j = 0; j < a.length; j++) o[j] = a[j] + (b[j] - a[j]) * k; } });
console.log(JSON.stringify({ edges: N, frames: FRAMES, dataflowShare: DATAFLOW, bezierParityMaxDiff: maxDiff,
  msPerFrame: { baseline: base, canonicalExact: exact, canonicalMotion: motion, canonicalRouteOnly: routeOnly, bezierRouteOnly: bezierOnly, interpolationLerp: lerp },
  verticesPerFrame: { baseline: Math.round(verts.base / FRAMES), exact: Math.round(verts.exact / FRAMES), motion: Math.round(verts.motion / FRAMES) },
  interpolationSameTopology: `${sameTopo}/${N}`, node: process.version }));
