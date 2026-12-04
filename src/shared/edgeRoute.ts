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

const f = (n: number) => Math.round(n * 100) / 100;

/** The SVG path of an edge from `s` to `t` (absolute M/L/Q/C commands, as React Flow emits). */
export function routeEdge(s0: RouteEnd, t0: RouteEnd, spec: RouteSpec, bezier: PathFn, smoothstep: PathFn): RouteResult {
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
    const d = r > 0
      ? `M ${f(s.x)},${f(s.y)} L ${f(X - r)},${f(s.y)} Q ${f(X)},${f(s.y)} ${f(X)},${f(s.y + dir * r)} L ${f(X)},${f(t.y - dir * r)} Q ${f(X)},${f(t.y)} ${f(X - r)},${f(t.y)} L ${f(t.x)},${f(t.y)}`
      : `M ${f(s.x)},${f(s.y)} L ${f(X)},${f(s.y)} L ${f(X)},${f(t.y)} L ${f(t.x)},${f(t.y)}`;
    return { d, labelX: X, labelY: (s.y + t.y) / 2 };
  }

  const sx = s.exitX ?? s.x, tx = t.exitX ?? t.x;
  const args = { sourceX: sx, sourceY: s.y, sourcePosition: s.pos, targetX: tx, targetY: t.y, targetPosition: t.pos };
  const [core, labelX, labelY] = spec.kind === "smoothstep"
    ? smoothstep({ ...args, borderRadius: 18, offset: 30 + Math.abs(lane) * 22 })
    : bezier(args);
  if (s.exitX === undefined && t.exitX === undefined) {return { d: core, labelX, labelY };}
  const rest = core.replace(/^\s*M[^A-Za-z]*/, "");
  const head = s.exitX !== undefined ? `M ${f(s.x)},${f(s.y)} L ${f(sx)},${f(s.y)} ` : `M ${f(sx)},${f(s.y)} `;
  const tail = t.exitX !== undefined ? ` L ${f(t.x)},${f(t.y)}` : "";
  return { d: `${head}${rest}${tail}`, labelX, labelY };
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
