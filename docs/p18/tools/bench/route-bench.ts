// P18-A route micro-benchmark: what one edge route costs on the v0.1.0 path (React Flow path function -> parsePath ->
// tessellateEdge), for N edges with endpoints that move every frame (as in a level transition). Pixi is stubbed.
import { getBezierPath, getSmoothStepPath, Position } from "reactflow";
import { parsePath } from "../../../../src/shared/pathGeometry";
import { tessellateEdge } from "../../../../webview-ui/src/webgl/edgeMeshes";
const N = Number(process.env.N ?? 1266), FRAMES = Number(process.env.FRAMES ?? 40), DATAFLOW = Number(process.env.DATAFLOW ?? 0.35);
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const edges = Array.from({ length: N }, () => ({ sx: rnd() * 6000, sy: rnd() * 6000, tx: rnd() * 6000, ty: rnd() * 6000, df: rnd() < DATAFLOW, lane: Math.floor(rnd() * 3) - 1 }));
const t = { path: 0, parse: 0, tess: 0 }; let cmds = 0, verts = 0;
for (let f = 0; f < FRAMES; f++) {
  const dx = f * 3.7;
  for (const e of edges) {
    let a = performance.now();
    const [d] = e.df
      ? getSmoothStepPath({ sourceX: e.sx + dx, sourceY: e.sy + e.lane * 18, targetX: e.tx - dx, targetY: e.ty + e.lane * 18, sourcePosition: Position.Bottom, targetPosition: Position.Top, borderRadius: 18, offset: 30 + Math.abs(e.lane) * 22 })
      : getBezierPath({ sourceX: e.sx + dx, sourceY: e.sy, sourcePosition: Position.Right, targetX: e.tx - dx, targetY: e.ty, targetPosition: Position.Left });
    let b = performance.now(); t.path += b - a;
    const c = parsePath(d); a = performance.now(); t.parse += a - b; cmds += c.length;
    const p = tessellateEdge(c) as unknown as { part?: { positions?: ArrayLike<number> } }; b = performance.now(); t.tess += b - a;
    verts += (p?.part?.positions?.length ?? 0) / 2;
  }
}
const per = (x: number) => +(x / FRAMES).toFixed(2);
console.log(JSON.stringify({ edges: N, frames: FRAMES, dataflowShare: DATAFLOW, msPerFrame: { reactFlowPath: per(t.path), parsePath: per(t.parse), tessellate: per(t.tess), total: per(t.path + t.parse + t.tess) }, usPerEdge: +((t.path + t.parse + t.tess) / FRAMES / N * 1000).toFixed(1), cmdsPerEdge: +(cmds / FRAMES / N).toFixed(1), node: process.version }));
