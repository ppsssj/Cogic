/**
 * P17-F transition engine, renderer-free part: timing, easing, the per-element plan of one transition (entering,
 * persisting, exiting), edge fade phases, retargeting from what is on screen, and the cursor anchor across layouts.
 * The WebGL scene runs these on its own render loop (one clock for nodes, groups, edges and camera).
 *
 * Model: the scene always holds a TARGET state (the laid-out graph it was given) and a DISPLAYED state (what is on
 * screen). A transition interpolates displayed -> target. A new target during a transition starts from the
 * displayed state (never from the old start or by jumping to the old end); the final displayed state equals the
 * target exactly.
 */
import type { LayoutBox } from "./layoutTransition";

export type TransitionKind = "level" | "group" | "focus" | "wipe" | "none";

/**
 * Initial durations (ms), chosen within the proposed ranges and kept short so input never waits:
 * - focus 160: a fade only (no movement); long enough to see what appears and disappears, below the ~200 ms where a
 *   fade starts to feel like a delay after a click.
 * - group 220: positions and sizes move; long enough to follow a neighbour's move at Hono's distances.
 * - level 240: the most structural change (groups open or close everywhere); slightly longer than a single group.
 * Distance does not lengthen a transition (no boost): far moves are fast, not slow.
 */
export const TRANSITION_MS: Record<TransitionKind, number> = { focus: 160, group: 220, level: 240, wipe: 350, none: 0 };

/**
 * Wipe Reveal (D2, B7 experiment): a layer change or a group's Hidden/Show changes only what is visible, the geometry stays. The state is committed at
 * once; this is the picture of it. A boundary runs across each changing group. Hidden: from its right edge to its left edge, the old look (the open group
 * and its content) stays left of the boundary, the new (closed) look appears right of it. Show is that animation exactly reversed in time: the boundary runs
 * from the left edge to the right edge, the new (open) look appears left of it, the old (closed) look stays right of it. 350 ms with an in-out ease (no overshoot).
 */
export function easeInOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
}

/** The zoom a Symbol click brings the card to (adaptive): up to this, a lower zoom is raised to it; a zoom at or above it is kept (the click only centres the card, it never zooms out). */
export const SYMBOL_CLICK_ZOOM = 1.2;
export function symbolClickZoom(current: number): number {
  return Number.isFinite(current) && current > SYMBOL_CLICK_ZOOM ? current : SYMBOL_CLICK_ZOOM;
}

/**
 * D2 group click: how long the camera takes to bring the clicked group into view. `motion` = the pan (as a share of the view's diagonal) plus half the zoom change
 * (natural log): 180 ms for a nudge, up to 450 ms for a long move, and 0 (no animation) when the group is already in place. It starts with the wipe (350 ms).
 */
export function groupMoveDuration(motion: number): number {
  if (!(motion > 0.01)) {return 0;}
  return Math.round(Math.min(450, Math.max(180, 180 + 270 * motion)));
}

/**
 * A wipe that is started while the same group's wipe is still running goes on from the boundary where it is (no jump, no forced completion): it runs from
 * there to the edge it now heads for. Its time is the full duration scaled by the distance left (never below 40 % of it), so the speed stays natural.
 */
export function wipeLegDuration(full: number, left: number, right: number, from: number, to: number): number {
  const w = Math.max(1e-6, right - left);
  return full * Math.min(1, Math.max(0.4, Math.abs(to - from) / w));
}

/** The boundary of one wipe leg at progress `t`: `from` to `to` with the in-out ease (for a fresh wipe: the group's two edges, as `wipeBoundary`). */
export function wipeLegPosition(from: number, to: number, t: number): number {
  return from + (to - from) * easeInOutCubic(t);
}

/**
 * Where the wipe boundary is at progress `t` (0..1). Hidden: x of the group's right edge at 0, of its left edge at 1. Show: the same path run backwards in time
 * (left edge at 0, right edge at 1), so `wipeBoundary(l, r, t, false) === wipeBoundary(l, r, 1 - t, true)`.
 */
export function wipeBoundary(left: number, right: number, t: number, hide = true): number {
  return hide ? right - (right - left) * easeInOutCubic(t) : right - (right - left) * easeInOutCubic(1 - t);
}

export function transitionDuration(kind: TransitionKind, reducedMotion: boolean): number {
  return reducedMotion ? 0 : TRANSITION_MS[kind];
}

/** Ease-out cubic: fast start, gentle stop; no overshoot or bounce. */
export function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - (1 - c) ** 3;
}

export type DisplayBox = { x: number; y: number; w: number; h: number; alpha: number };
export type TreeBox = DisplayBox & { parent: string | null };

export function lerpBox(a: DisplayBox, b: DisplayBox, k: number): DisplayBox {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k, alpha: a.alpha + (b.alpha - a.alpha) * k };
}

export type ElementRole = "entering" | "persisting" | "exiting";
export type NodePlan = { id: string; role: ElementRole; from: DisplayBox; to: DisplayBox; via: string | null };

/** The nearest ancestor (or the element itself) present in `other`. */
function nearestShared(id: string, tree: ReadonlyMap<string, TreeBox>, other: ReadonlyMap<string, TreeBox>): string | null {
  for (let p: string | null = tree.get(id)?.parent ?? null, g = 0; p && g < 64; p = tree.get(p)?.parent ?? null, g++) {if (other.has(p)) {return p;}}
  return null;
}

/**
 * The plan of one transition from what is displayed now to the target.
 *   persisting: from its displayed box to its target box;
 *   entering:   appears in place, carried by its nearest ancestor that is already on screen (it rides the group
 *               that opens around it), alpha 0 -> target;
 *   exiting:    leaves with its nearest ancestor that stays (it rides the group that closes over it), alpha -> 0.
 * Nothing is morphed into an unrelated element: identities are the stable node and group IDs.
 */
export function planNodes(displayed: ReadonlyMap<string, TreeBox>, target: ReadonlyMap<string, TreeBox>): NodePlan[] {
  const out: NodePlan[] = [];
  for (const [id, to] of target) {
    const from = displayed.get(id);
    if (from) {
      out.push({ id, role: "persisting", from: { ...from }, to: strip(to), via: null });
      continue;
    }
    const anc = nearestShared(id, target, displayed);
    const dx = anc ? displayed.get(anc)!.x - target.get(anc)!.x : 0;
    const dy = anc ? displayed.get(anc)!.y - target.get(anc)!.y : 0;
    out.push({ id, role: "entering", from: { x: to.x + dx, y: to.y + dy, w: to.w, h: to.h, alpha: 0 }, to: strip(to), via: anc });
  }
  for (const [id, from] of displayed) {
    if (target.has(id)) {continue;}
    const anc = nearestShared(id, displayed, target);
    const dx = anc ? target.get(anc)!.x - displayed.get(anc)!.x : 0;
    const dy = anc ? target.get(anc)!.y - displayed.get(anc)!.y : 0;
    out.push({ id, role: "exiting", from: { ...strip(from) }, to: { x: from.x + dx, y: from.y + dy, w: from.w, h: from.h, alpha: 0 }, via: anc });
  }
  return out;
}

const strip = (b: DisplayBox): DisplayBox => ({ x: b.x, y: b.y, w: b.w, h: b.h, alpha: b.alpha });

/**
 * Edge opacity over a transition (t in 0..1): leaving relations fade out in the first 45 %, arriving ones fade in
 * over the last 55 %, so the same analyzed relation is never drawn twice at once (e.g. individual edges giving way
 * to the aggregate that holds them). Persisting edges stay at full opacity and only follow their ends.
 */
export const EDGE_EXIT_END = 0.45;
export function edgeFade(role: ElementRole, t: number): number {
  if (role === "persisting") {return 1;}
  if (role === "exiting") {return 1 - easeOutCubic(Math.min(1, t / EDGE_EXIT_END));}
  return easeOutCubic(Math.max(0, (t - EDGE_EXIT_END) / (1 - EDGE_EXIT_END)));
}

export function edgeRoles(previous: Iterable<string>, next: Iterable<string>): Map<string, ElementRole> {
  const prev = new Set(previous);
  const out = new Map<string, ElementRole>();
  for (const id of next) {out.set(id, prev.has(id) ? "persisting" : "entering");}
  for (const id of prev) {if (!out.has(id)) {out.set(id, "exiting");}}
  return out;
}

/**
 * Where a world point (the cursor) goes when the layout changes: the deepest box under it before the change, then
 * that box in the new layout (same ID), else its representative (a hidden symbol's group), else its nearest
 * ancestor that remains. The point keeps its relative place inside the box. `via` says how exact it is:
 *   same           the same element: exact.
 *   representative the element was aggregated into a group: the group's matching relative point (approximate).
 *   ancestor       only an enclosing group remains: its matching relative point (approximate).
 *   none           nothing under the point: the caller falls back to the viewport anchor.
 */
export function mapPointAcrossLayouts(
  point: { x: number; y: number },
  previous: ReadonlyMap<string, LayoutBox>,
  next: ReadonlyMap<string, LayoutBox>,
  representativeOf?: (id: string) => string | null | undefined,
): { point: { x: number; y: number }; via: "same" | "representative" | "ancestor" | "none"; fromId: string | null; toId: string | null } {
  let under: LayoutBox | null = null;
  let depth = -1;
  for (const b of previous.values()) {
    if (point.x < b.x || point.y < b.y || point.x > b.x + b.w || point.y > b.y + b.h) {continue;}
    let d = 0;
    for (let p = b.parent, g = 0; p && g < 64; p = previous.get(p)?.parent ?? null, g++) {d++;}
    if (d > depth) {
      depth = d;
      under = b;
    }
  }
  if (!under) {return { point, via: "none", fromId: null, toId: null };}
  const u = under.w ? (point.x - under.x) / under.w : 0;
  const v = under.h ? (point.y - under.y) / under.h : 0;
  const at = (b: LayoutBox, exact: boolean) => (exact ? { x: b.x + (point.x - under!.x), y: b.y + (point.y - under!.y) } : { x: b.x + u * b.w, y: b.y + v * b.h });
  const same = next.get(under.id);
  if (same) {
    if (same.w === under.w && same.h === under.h) {return { point: at(same, true), via: "same", fromId: under.id, toId: same.id };}
    if (same.kind === under.kind && (under.kind === "fileGroup" || under.kind === "folderGroup")) {
      // A persistent group keeps its local screen/world offset as it opens or closes. Scaling that offset by the
      // new group size can move a cursor from the header deep into the body (or the reverse) during a LOD change.
      const offset = (value: number, size: number) => Math.min(Math.max(0, value), Math.max(0, size - 1));
      return {
        point: { x: same.x + offset(point.x - under.x, same.w), y: same.y + offset(point.y - under.y, same.h) },
        via: "same",
        fromId: under.id,
        toId: same.id,
      };
    }
    return { point: at(same, false), via: "same", fromId: under.id, toId: same.id };
  }
  const rep = representativeOf?.(under.id);
  if (rep && next.has(rep)) {return { point: at(next.get(rep)!, false), via: "representative", fromId: under.id, toId: rep };}
  for (let p = under.parent, g = 0; p && g < 64; p = previous.get(p)?.parent ?? null, g++) {
    const b = next.get(p);
    if (b) {return { point: at(b, false), via: "ancestor", fromId: under.id, toId: p };}
  }
  return { point, via: "none", fromId: under.id, toId: null };
}

/** True when the user asked the system to reduce motion. */
export function prefersReducedMotion(): boolean {
  try {
    const mm = (globalThis as { matchMedia?: (query: string) => { matches: boolean } }).matchMedia;
    return typeof mm === "function" && mm("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * P17-F.1: an element's opacity in a transition frame. Entering elements fade in late and exiting ones early (the
 * same phases as edges), so a group has grown before its new children show and they are gone before it has shrunk;
 * persisting elements interpolate. container is the displayed box of the element's nearest remaining ancestor:
 * an entering or exiting element that is not inside it in this frame is not shown at all (no child ever sticks out
 * of its group mid-transition).
 */
export function frameAlpha(plan: NodePlan, t: number, k: number, box: DisplayBox, container?: DisplayBox | null): number {
  if (plan.role === "persisting") {return plan.from.alpha + (plan.to.alpha - plan.from.alpha) * k;}
  const alpha = plan.role === "entering" ? plan.to.alpha * edgeFade("entering", t) : plan.from.alpha * edgeFade("exiting", t);
  if (container && !insideBox(box, container)) {return 0;}
  return alpha;
}

export function insideBox(child: { x: number; y: number; w: number; h: number }, parent: { x: number; y: number; w: number; h: number }, tolerance = 0.5): boolean {
  return child.x >= parent.x - tolerance && child.y >= parent.y - tolerance && child.x + child.w <= parent.x + parent.w + tolerance && child.y + child.h <= parent.y + parent.h + tolerance;
}

/**
 * D2 draws every layer on the Symbol layout, so a large project's layout can need a zoom below the default floor of 0.1 to fit the pane (the 650-node project at its Folder layer
 * needs about 0.09). With the visibility mode the floor is lower so Fit Graph and the layer framing can show the whole graph; every other policy keeps 0.1.
 */
export const DEFAULT_MIN_ZOOM = 0.1;
export const D2_MIN_ZOOM = 0.04;
export const minZoomFor = (visibilityMode: boolean): number => (visibilityMode ? D2_MIN_ZOOM : DEFAULT_MIN_ZOOM);

/**
 * The `minZoom` handed to React Flow. With a zoom-out floor it is the floor, lowered to the current zoom so that a camera already below the floor is not pushed up.
 * A current zoom that is not a finite number (React Flow's viewport can hold NaN) is ignored: NaN here would become React Flow's scale extent, and d3-zoom then turns
 * every later zoom and pan into NaN, which locks the camera for good (issue #122).
 */
export function reactFlowMinZoom(zoomOutFloor: number | null, viewportZoom: number | undefined, visibilityMode: boolean): number {
  if (zoomOutFloor === null || !Number.isFinite(zoomOutFloor)) {return minZoomFor(visibilityMode);}
  return typeof viewportZoom === "number" && Number.isFinite(viewportZoom) ? Math.min(zoomOutFloor, viewportZoom) : zoomOutFloor;
}
