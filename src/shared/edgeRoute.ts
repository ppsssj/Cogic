/**
 * P18-B semantic anchors: one logical end-point and route computation for both renderers (WebGL and React Flow).
 *
 * An end is the drawn handle point plus:
 *   - `dy`: a port offset ALONG the border (y for left/right ends, x for top/bottom), from `portOffset`, so several
 *     relations on one handle do not share one point;
 *   - `exitX`: for a member-row end, where the line leaves the class card (outside its border). The line runs
 *     straight from the row edge to that point first, so it visibly starts / ends AT the row, never at the card
 *     outline (P18-A R-1).
 * A relation between two ends on the SAME card (member -> member, member -> own class, class -> own member) is drawn
 * as a bracket beside the card's right border (`sameCardX`), so it never crosses the card or other member rows
 * (P18-A R-2, R-13).
 *
 * Pure: the path functions (React Flow's getBezierPath / getSmoothStepPath) are passed in, so the same code runs in
 * both renderers and in unit tests.
 */

import { parsePath, type Cmd } from "./pathGeometry";

export type Side = "left" | "right" | "top" | "bottom";

export type RouteEnd = {
  x: number;
  y: number;
  pos: Side;
  /** Port offset along the border (from `portOffset`); 0 when the end has its own handle. */
  dy?: number;
  /** Member-row end: x where the line crosses out of the class card (left/right ends only). */
  exitX?: number;
};

export type RouteSpec = {
  kind: "bezier" | "smoothstep";
  /** Dataflow lane (parallel dataflow between the same pair). */
  lane?: number;
  /** Same-card relation: x of the bracket's vertical run (right of the card). */
  sameCardX?: number;
};

export type PathFn = (a: { sourceX: number; sourceY: number; sourcePosition: Side; targetX: number; targetY: number; targetPosition: Side; offset?: number; borderRadius?: number }) => [string, number, number, ...unknown[]];

export type RouteResult = { d: string; labelX: number; labelY: number };

/** Port policy (world px). A border segment of PORT_SPAN holds at most PORT_CAPACITY separate ports PORT_GAP apart. */
export const PORT_SPAN = 36;
export const PORT_GAP = 9;
export const PORT_CAPACITY = Math.floor(PORT_SPAN / PORT_GAP) + 1; // 5
/** Distance outside the class card where a member line leaves it, and the same-card bracket's first lane. */
export const CARD_CLEARANCE = 14;
export const SAME_CARD_LANE_GAP = 10;
/** Dataflow lanes are spread along the border, as P17-G.1a did for WebGL. */
export const DATAFLOW_LANE_SHIFT = 18;

/**
 * Offset of port `index` of `count` on one border segment, centred on the handle.
 * Up to PORT_CAPACITY ports get their own slot (PORT_GAP apart). Beyond that the ends are distributed over
 * PORT_CAPACITY slots in order, so a slot holds ceil(count / capacity) ends at most: high density is bundled, not
 * hidden — every relation still has its own line.
 */
export function portOffset(index: number, count: number): number {
  if (count <= 1) {return 0;}
  const slots = Math.min(count, PORT_CAPACITY);
  const slot = count <= PORT_CAPACITY ? index : Math.min(slots - 1, Math.floor((index * slots) / count));
  return (slot - (slots - 1) / 2) * PORT_GAP;
}

/** Ends per slot for `count` ends on one segment (1 = every end separate). */
export function portLoad(count: number): number {
  return count <= PORT_CAPACITY ? 1 : Math.ceil(count / PORT_CAPACITY);
}

const along = (p: RouteEnd, shift: number): RouteEnd =>
  p.pos === "top" || p.pos === "bottom" ? { ...p, x: p.x + shift } : { ...p, y: p.y + shift };

/**
 * P18-C1 canonical route: absolute M / L / Q / C commands in world px. One route per drawn edge, computed here and
 * used by every consumer: WebGL tessellates the commands directly (no SVG string, no parsing); React Flow and the SVG
 * export draw `commandsToPath(cmds)`. The geometry is the P18-B route (ports, member stubs, same-card brackets,
 * dataflow lanes along the border); only its representation changed.
 */
export type RouteCommands = { cmds: Cmd[]; labelX: number; labelY: number };

/** React Flow's control offset (getBezierPath, curvature 0.25): half the distance ahead, a bow when going back. */
function controlOffset(distance: number, curvature: number) {
  return distance >= 0 ? 0.5 * distance : curvature * 25 * Math.sqrt(-distance);
}
function control(pos: Side, x1: number, y1: number, x2: number, y2: number, c: number): [number, number] {
  switch (pos) {
    case "left": return [x1 - controlOffset(x1 - x2, c), y1];
    case "right": return [x1 + controlOffset(x2 - x1, c), y1];
    case "top": return [x1, y1 - controlOffset(y1 - y2, c)];
    default: return [x1, y1 + controlOffset(y2 - y1, c)];
  }
}

/** The same cubic as React Flow's getBezierPath (curvature 0.25) and its label point, as numbers. */
export function bezierCommands(sx: number, sy: number, sp: Side, tx: number, ty: number, tp: Side, curvature = 0.25): RouteCommands {
  const [scx, scy] = control(sp, sx, sy, tx, ty, curvature);
  const [tcx, tcy] = control(tp, tx, ty, sx, sy, curvature);
  return {
    cmds: [{ c: "M", p: [sx, sy] }, { c: "C", p: [scx, scy, tcx, tcy, tx, ty] }],
    labelX: sx * 0.125 + scx * 0.375 + tcx * 0.375 + tx * 0.125,
    labelY: sy * 0.125 + scy * 0.375 + tcy * 0.375 + ty * 0.125,
  };
}

type P = { x: number; y: number };
const DIRS: Record<Side, P> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };

/**
 * React Flow's getSmoothStepPath (v11: getPoints + getBend), ported to numeric commands so that no SVG string is
 * built and parsed per edge and frame. Parity with React Flow is checked by the P18-C1 benchmark over all 16 side
 * pairs (docs/p18/tools/bench/c1-bench.ts).
 */
export function smoothStepCommands(sx: number, sy: number, sp: Side, tx: number, ty: number, tp: Side, borderRadius: number, offset: number): RouteCommands {
  const source = { x: sx, y: sy }, target = { x: tx, y: ty };
  const sDir = DIRS[sp], tDir = DIRS[tp];
  const sG = { x: sx + sDir.x * offset, y: sy + sDir.y * offset };
  const tG = { x: tx + tDir.x * offset, y: ty + tDir.y * offset };
  const dir = sp === "left" || sp === "right" ? (sG.x < tG.x ? { x: 1, y: 0 } : { x: -1, y: 0 }) : (sG.y < tG.y ? { x: 0, y: 1 } : { x: 0, y: -1 });
  const acc: "x" | "y" = dir.x !== 0 ? "x" : "y";
  const opp: "x" | "y" = acc === "x" ? "y" : "x";
  const curr = dir[acc];
  let points: P[];
  let centerX: number, centerY: number;
  const sGapOff = { x: 0, y: 0 }, tGapOff = { x: 0, y: 0 };
  const xOff = Math.abs(tx - sx) / 2, yOff = Math.abs(ty - sy) / 2;
  const defCX = tx < sx ? tx + xOff : tx - xOff, defCY = ty < sy ? ty + yOff : ty - yOff;
  if (sDir[acc] * tDir[acc] === -1) {
    centerX = defCX; centerY = defCY;
    const verticalSplit = [{ x: centerX, y: sG.y }, { x: centerX, y: tG.y }];
    const horizontalSplit = [{ x: sG.x, y: centerY }, { x: tG.x, y: centerY }];
    points = sDir[acc] === curr ? (acc === "x" ? verticalSplit : horizontalSplit) : (acc === "x" ? horizontalSplit : verticalSplit);
  } else {
    const sourceTarget = [{ x: sG.x, y: tG.y }];
    const targetSource = [{ x: tG.x, y: sG.y }];
    points = acc === "x" ? (sDir.x === curr ? targetSource : sourceTarget) : (sDir.y === curr ? sourceTarget : targetSource);
    if (sp === tp) {
      const diff = Math.abs(source[acc] - target[acc]);
      if (diff <= offset) {
        const gapOffset = Math.min(offset - 1, offset - diff);
        if (sDir[acc] === curr) {sGapOff[acc] = (sG[acc] > source[acc] ? -1 : 1) * gapOffset;}
        else {tGapOff[acc] = (tG[acc] > target[acc] ? -1 : 1) * gapOffset;}
      }
    }
    if (sp !== tp) {
      const isSameDir = sDir[acc] === tDir[opp];
      const sGt = sG[opp] > tG[opp], sLt = sG[opp] < tG[opp];
      const flip = (sDir[acc] === 1 && ((!isSameDir && sGt) || (isSameDir && sLt))) || (sDir[acc] !== 1 && ((!isSameDir && sLt) || (isSameDir && sGt)));
      if (flip) {points = acc === "x" ? sourceTarget : targetSource;}
    }
    const sGP = { x: sG.x + sGapOff.x, y: sG.y + sGapOff.y }, tGP = { x: tG.x + tGapOff.x, y: tG.y + tGapOff.y };
    const maxX = Math.max(Math.abs(sGP.x - points[0].x), Math.abs(tGP.x - points[0].x));
    const maxY = Math.max(Math.abs(sGP.y - points[0].y), Math.abs(tGP.y - points[0].y));
    if (maxX >= maxY) { centerX = (sGP.x + tGP.x) / 2; centerY = points[0].y; }
    else { centerX = points[0].x; centerY = (sGP.y + tGP.y) / 2; }
  }
  const pts = [source, { x: sG.x + sGapOff.x, y: sG.y + sGapOff.y }, ...points, { x: tG.x + tGapOff.x, y: tG.y + tGapOff.y }, target];
  const cmds: Cmd[] = [{ c: "M", p: [pts[0].x, pts[0].y] }];
  for (let i = 1; i < pts.length - 1; i++) {
    const A = pts[i - 1], B = pts[i], C = pts[i + 1];
    const bend = Math.min(Math.hypot(B.x - A.x, B.y - A.y) / 2, Math.hypot(C.x - B.x, C.y - B.y) / 2, borderRadius);
    if ((A.x === B.x && B.x === C.x) || (A.y === B.y && B.y === C.y)) { cmds.push({ c: "L", p: [B.x, B.y] }); continue; }
    if (A.y === B.y) {
      const xd = A.x < C.x ? -1 : 1, yd = A.y < C.y ? 1 : -1;
      cmds.push({ c: "L", p: [B.x + bend * xd, B.y] }, { c: "Q", p: [B.x, B.y, B.x, B.y + bend * yd] });
    } else {
      const xd = A.x < C.x ? 1 : -1, yd = A.y < C.y ? -1 : 1;
      cmds.push({ c: "L", p: [B.x, B.y + bend * yd] }, { c: "Q", p: [B.x, B.y, B.x + bend * xd, B.y] });
    }
  }
  cmds.push({ c: "L", p: [pts[pts.length - 1].x, pts[pts.length - 1].y] });
  return { cmds, labelX: centerX, labelY: centerY };
}

/** The canonical route of an edge from `s0` to `t0` (React Flow's smooth-step for dataflow, parsed once). */
export function routeEdgeCommands(s0: RouteEnd, t0: RouteEnd, spec: RouteSpec, smoothstep?: PathFn): RouteCommands {
  const lane = spec.lane ?? 0;
  // Left / right ends are separated by their ports; a dataflow lane still spreads parallel dataflow at the top /
  // bottom handles, along the border (P17-G.1a).
  const laneShift = (p: RouteEnd) => (spec.kind === "smoothstep" && (p.pos === "top" || p.pos === "bottom") ? lane * DATAFLOW_LANE_SHIFT : 0);
  const s = along(s0, (s0.dy ?? 0) + laneShift(s0));
  const t = along(t0, (t0.dy ?? 0) + laneShift(t0));

  if (spec.sameCardX !== undefined) {
    const X = spec.sameCardX;
    const r = Math.max(0, Math.min(8, Math.abs(t.y - s.y) / 2, X - Math.max(s.x, t.x)));
    const dir = t.y >= s.y ? 1 : -1;
    const cmds: Cmd[] = r > 0
      ? [{ c: "M", p: [s.x, s.y] }, { c: "L", p: [X - r, s.y] }, { c: "Q", p: [X, s.y, X, s.y + dir * r] }, { c: "L", p: [X, t.y - dir * r] }, { c: "Q", p: [X, t.y, X - r, t.y] }, { c: "L", p: [t.x, t.y] }]
      : [{ c: "M", p: [s.x, s.y] }, { c: "L", p: [X, s.y] }, { c: "L", p: [X, t.y] }, { c: "L", p: [t.x, t.y] }];
    return { cmds, labelX: X, labelY: (s.y + t.y) / 2 };
  }

  const sx = s.exitX ?? s.x, tx = t.exitX ?? t.x;
  let core: RouteCommands;
  if (spec.kind === "smoothstep") {
    const offset = 30 + Math.abs(lane) * 22;
    if (smoothstep) {
      const [d, labelX, labelY] = smoothstep({ sourceX: sx, sourceY: s.y, sourcePosition: s.pos, targetX: tx, targetY: t.y, targetPosition: t.pos, borderRadius: 18, offset });
      core = { cmds: parsePath(d), labelX, labelY };
    } else {
      core = smoothStepCommands(sx, s.y, s.pos, tx, t.y, t.pos, 18, offset);
    }
  } else {
    core = bezierCommands(sx, s.y, s.pos, tx, t.y, t.pos);
  }
  if (s.exitX === undefined && t.exitX === undefined) {return core;}
  const cmds: Cmd[] = [];
  if (s.exitX !== undefined) {cmds.push({ c: "M", p: [s.x, s.y] }, { c: "L", p: [sx, s.y] });}
  else {cmds.push({ c: "M", p: [sx, s.y] });}
  for (let i = 1; i < core.cmds.length; i++) {cmds.push(core.cmds[i]);}
  if (t.exitX !== undefined) {cmds.push({ c: "L", p: [t.x, t.y] });}
  return { cmds, labelX: core.labelX, labelY: core.labelY };
}

const f = (n: number) => Math.round(n * 100) / 100;

/** The SVG `d` of canonical commands (React Flow edges and the SVG export). */
export function commandsToPath(cmds: readonly Cmd[]): string {
  let d = "";
  for (const { c, p } of cmds) {
    d += d ? ` ${c} ` : `${c} `;
    for (let i = 0; i < p.length; i += 2) {d += `${i ? " " : ""}${f(p[i])},${f(p[i + 1])}`;}
  }
  return d;
}

/** The SVG path of an edge (canonical commands as a string): React Flow and the SVG export. */
export function routeEdge(s0: RouteEnd, t0: RouteEnd, spec: RouteSpec, smoothstep?: PathFn): RouteResult {
  const r = routeEdgeCommands(s0, t0, spec, smoothstep);
  return { d: commandsToPath(r.cmds), labelX: r.labelX, labelY: r.labelY };
}

/** x where a member line leaves a card of left `x` and width `w` on `side`. */
export const exitXFor = (x: number, w: number, side: Side) => (side === "right" ? x + w + CARD_CLEARANCE : x - CARD_CLEARANCE);
/** x of a same-card bracket for a card of left `x` and width `w`. */
export const sameCardXFor = (x: number, w: number, lane: number) => x + w + CARD_CLEARANCE + lane * SAME_CARD_LANE_GAP;

/** Member-row handle IDs (the row's own left / right handle, and the right-side target of a same-card relation). */
export const isMemberHandle = (id: string | null | undefined) => Boolean(id && /^(in|out)-child-/.test(id));
/** The right-side target handles used by same-card relations (React Flow needs a target-type handle there). */
export const SAME_CARD_CLASS_TARGET = "in-control-right";
export const sameCardMemberTarget = (memberId: string) => `in-child-right-${memberId}`;
/** The source-type handle at the same place as a right-side target handle (WebGL resolves the point through it). */
export function rightSideSourceOf(handleId: string): string | null {
  if (handleId === SAME_CARD_CLASS_TARGET) {return "out-control";}
  if (handleId.startsWith("in-child-right-")) {return `out-child-${handleId.slice("in-child-right-".length)}`;}
  return null;
}
