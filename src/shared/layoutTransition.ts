/**
 * P17-E Focus-preserving layout: what changes between two laid-out scenes, and how the camera keeps the user's
 * anchor in place. Renderer-free and deterministic.
 *
 * Layout model (see P17_HANDOFF.md): every graph state (user group state + Semantic Zoom level) has one canonical
 * layout, computed from that state alone by the existing builder. Returning to a state therefore gives exactly the
 * same positions (no drift): nothing accumulates from earlier moves. Space is reclaimed because a level's layout is
 * built for its own collapsed groups. The user's place is kept by moving the camera, never by moving nodes: the
 * anchor's world point before and after the change is mapped to the same screen point.
 */

export type LayoutBox = { id: string; parent: string | null; x: number; y: number; w: number; h: number; kind: string };

type NodeLike = {
  id: string;
  type?: string;
  parentNode?: string;
  position: { x: number; y: number };
  style?: { width?: unknown; height?: unknown };
  width?: number | null;
  height?: number | null;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);

/**
 * Absolute boxes of laid-out nodes (child positions are relative to their parent). Sizes come from the node's own
 * style, else `fallback` (e.g. a code card's drawn size from the size spec).
 */
export function absoluteBoxes(nodes: readonly NodeLike[], fallback: (n: NodeLike) => { w: number; h: number }): Map<string, LayoutBox> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const abs = new Map<string, { x: number; y: number }>();
  const position = (n: NodeLike, guard = 0): { x: number; y: number } => {
    const hit = abs.get(n.id);
    if (hit) {return hit;}
    const parent = n.parentNode ? byId.get(n.parentNode) : undefined;
    const p = parent && guard < 64 ? position(parent, guard + 1) : { x: 0, y: 0 };
    const r = { x: p.x + n.position.x, y: p.y + n.position.y };
    abs.set(n.id, r);
    return r;
  };
  const out = new Map<string, LayoutBox>();
  for (const n of nodes) {
    const { x, y } = position(n);
    const f = fallback(n);
    out.set(n.id, { id: n.id, parent: n.parentNode ?? null, x, y, w: num(n.style?.width) ?? num(n.width) ?? f.w, h: num(n.style?.height) ?? num(n.height) ?? f.h, kind: n.type ?? "" });
  }
  return out;
}

const ancestorsOf = (boxes: ReadonlyMap<string, LayoutBox>, id: string) => {
  const out = new Set<string>();
  for (let p = boxes.get(id)?.parent ?? null, g = 0; p && g < 64; p = boxes.get(p)?.parent ?? null, g++) {out.add(p);}
  return out;
};

/**
 * Pairs of independent boxes that overlap by more than `tolerance` px in both axes. A box never collides with its own
 * ancestors (normal containment).
 */
export function findOverlaps(boxes: ReadonlyMap<string, LayoutBox>, tolerance = 0.5): Array<[string, string]> {
  const list = [...boxes.values()].sort((a, b) => a.x - b.x || a.id.localeCompare(b.id));
  const out: Array<[string, string]> = [];
  const anc = new Map(list.map((b) => [b.id, ancestorsOf(boxes, b.id)]));
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (b.x >= a.x + a.w - tolerance) {break;}
      if (anc.get(a.id)!.has(b.id) || anc.get(b.id)!.has(a.id)) {continue;}
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > tolerance && oy > tolerance) {out.push(a.id < b.id ? [a.id, b.id] : [b.id, a.id]);}
    }
  }
  return out;
}

/** Children that stick out of their parent group (group boundary consistency). */
export function containmentProblems(boxes: ReadonlyMap<string, LayoutBox>, tolerance = 0.5): string[] {
  const out: string[] = [];
  for (const b of boxes.values()) {
    const p = b.parent ? boxes.get(b.parent) : undefined;
    if (!p) {continue;}
    if (b.x < p.x - tolerance || b.y < p.y - tolerance || b.x + b.w > p.x + p.w + tolerance || b.y + b.h > p.y + p.h + tolerance) {out.push(`${b.id} outside ${p.id}`);}
  }
  return out;
}

/** Area of the bounding box of the top-level boxes (what Fit Graph frames). */
export function boundingBox(boxes: ReadonlyMap<string, LayoutBox>) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes.values()) {
    if (b.parent) {continue;}
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
  }
  if (!Number.isFinite(x0)) {return { x: 0, y: 0, w: 0, h: 0, area: 0 };}
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, area: (x1 - x0) * (y1 - y0) };
}

export type Viewport = { x: number; y: number; zoom: number };
export type Point = { x: number; y: number };

/** P17-F adds "cursor": a wheel-driven level change keeps the point under the cursor. */
export type AnchorReason = "toggle" | "selection" | "viewport" | "cursor";
export type LayoutAnchor = { reason: AnchorReason; previousId: string; nextId: string; previous: Point; next: Point };

/**
 * The anchor of a layout change, by priority:
 *   1. the group the user toggled (it exists before and after);
 *   2. the primary selection's drawn representative (it may be a different box before and after a level change);
 *   3. the persisting box whose screen centre was nearest the viewport centre.
 * The anchor point is the box's top-left corner (a group's header), in world coordinates.
 */
export function chooseAnchor(
  previous: ReadonlyMap<string, LayoutBox>,
  next: ReadonlyMap<string, LayoutBox>,
  input: { toggled?: string | null; selection?: { previousId: string | null; nextId: string | null } | null; viewport?: Viewport | null; pane?: { w: number; h: number } | null },
): LayoutAnchor | null {
  const corner = (b: LayoutBox): Point => ({ x: b.x, y: b.y });
  if (input.toggled) {
    const a = previous.get(input.toggled), b = next.get(input.toggled);
    if (a && b) {return { reason: "toggle", previousId: a.id, nextId: b.id, previous: corner(a), next: corner(b) };}
  }
  const sel = input.selection;
  if (sel?.previousId && sel.nextId) {
    const a = previous.get(sel.previousId), b = next.get(sel.nextId);
    if (a && b) {return { reason: "selection", previousId: a.id, nextId: b.id, previous: corner(a), next: corner(b) };}
  }
  const vp = input.viewport, pane = input.pane;
  if (vp && pane) {
    const cx = (pane.w / 2 - vp.x) / vp.zoom, cy = (pane.h / 2 - vp.y) / vp.zoom;
    let best: { a: LayoutBox; b: LayoutBox; d: number } | null = null;
    for (const a of previous.values()) {
      const b = next.get(a.id);
      if (!b) {continue;}
      // Leaves first: a big container's centre says little about what the user looks at.
      const d = Math.hypot(a.x + a.w / 2 - cx, a.y + a.h / 2 - cy) + Math.sqrt(a.w * a.h) * 0.25;
      if (!best || d < best.d || (d === best.d && a.id < best.a.id)) {best = { a, b, d };}
    }
    if (best) {return { reason: "viewport", previousId: best.a.id, nextId: best.b.id, previous: corner(best.a), next: corner(best.b) };}
  }
  return null;
}

/** The camera that puts the anchor's new world point where its old one was on screen (zoom unchanged). */
export function compensateViewport(vp: Viewport, anchor: Pick<LayoutAnchor, "previous" | "next">): Viewport {
  return { x: vp.x + (anchor.previous.x - anchor.next.x) * vp.zoom, y: vp.y + (anchor.previous.y - anchor.next.y) * vp.zoom, zoom: vp.zoom };
}

export const screenOf = (vp: Viewport, p: Point): Point => ({ x: p.x * vp.zoom + vp.x, y: p.y * vp.zoom + vp.y });

/**
 * The transition contract for a later engine (P17-F): stable IDs with previous and target boxes, entering, persisting
 * and exiting elements, how far persisting boxes moved. Nothing is interpolated here.
 */
export type LayoutTransition = {
  revision: number;
  entering: string[];
  persisting: string[];
  exiting: string[];
  /** Persisting boxes whose position or size changed. */
  moved: string[];
  maxShift: number;
  meanShift: number;
  previous: Record<string, Omit<LayoutBox, "id">>;
  next: Record<string, Omit<LayoutBox, "id">>;
  anchor: LayoutAnchor | null;
};

export function buildTransition(revision: number, previous: ReadonlyMap<string, LayoutBox>, next: ReadonlyMap<string, LayoutBox>, anchor: LayoutAnchor | null): LayoutTransition {
  const entering: string[] = [], persisting: string[] = [], exiting: string[] = [], moved: string[] = [];
  let maxShift = 0, sum = 0;
  for (const id of next.keys()) {(previous.has(id) ? persisting : entering).push(id);}
  for (const id of previous.keys()) {if (!next.has(id)) {exiting.push(id);}}
  for (const id of persisting) {
    const a = previous.get(id)!, b = next.get(id)!;
    const shift = Math.hypot(b.x - a.x, b.y - a.y);
    if (shift > 0.5 || Math.abs(a.w - b.w) > 0.5 || Math.abs(a.h - b.h) > 0.5) {moved.push(id);}
    maxShift = Math.max(maxShift, shift);
    sum += shift;
  }
  const strip = (m: ReadonlyMap<string, LayoutBox>) => Object.fromEntries([...m].map(([id, { id: _, ...rest }]) => [id, rest]));
  return {
    revision, entering: entering.sort(), persisting: persisting.sort(), exiting: exiting.sort(), moved: moved.sort(),
    maxShift, meanShift: persisting.length ? sum / persisting.length : 0, previous: strip(previous), next: strip(next), anchor,
  };
}

/**
 * Layout revisions: each layout request takes a ticket; only the newest ticket may apply its result, so a result
 * computed for an older state never overwrites a newer one.
 */
export function createLayoutRevisions() {
  let latest = 0;
  return {
    begin: () => ++latest,
    isCurrent: (ticket: number) => ticket === latest,
    get latest() {
      return latest;
    },
  };
}

/** A stable signature of a layout (positions and sizes), so an unchanged layout is not treated as a change. */
export function layoutSignature(boxes: ReadonlyMap<string, LayoutBox>): string {
  return [...boxes.values()].map((b) => `${b.id}:${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)},${Math.round(b.h)}`).sort().join("|");
}

/**
 * Edges that pass through a code card they do not connect (a card crossing). Edges are polylines in the same space
 * as the boxes; crossing a group's area is normal (groups contain the cards) and is not counted. The cards at the
 * edge's ends, and the cards that hold them (class card of a member), are excluded.
 */
export function cardCrossings(
  edges: ReadonlyArray<{ id: string; source: string; target: string; points: readonly Point[] }>,
  cards: ReadonlyArray<{ id: string; x: number; y: number; w: number; h: number }>,
  inset = 3,
): Array<{ edge: string; card: string }> {
  const out: Array<{ edge: string; card: string }> = [];
  const inside = (p: Point, c: { x: number; y: number; w: number; h: number }) => p.x > c.x + inset && p.x < c.x + c.w - inset && p.y > c.y + inset && p.y < c.y + c.h - inset;
  for (const e of edges) {
    for (const c of cards) {
      if (c.id === e.source || c.id === e.target) {continue;}
      if (e.points.some((p) => inside(p, c))) {out.push({ edge: e.id, card: c.id });}
    }
  }
  return out;
}

/**
 * P23-C.2: true when a group's drawn body (the size it was last painted at) no longer matches the vnode's size.
 * The group display key carries the width but not the height, so a height-only update would otherwise keep a stale
 * body; the renderer redraws whenever this holds, in transitions and in plain (non-animated) rebuilds alike.
 */
export function groupBodyStale(drawn: { w: number; h: number } | undefined, size: { w: number; h: number }, tolerance = 0.5): boolean {
  return !drawn || Math.abs(drawn.w - size.w) > tolerance || Math.abs(drawn.h - size.h) > tolerance;
}
