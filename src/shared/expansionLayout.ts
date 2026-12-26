/**
 * Collision-free layout for expanded cards (post-study B7, Focus Detail). Pure and renderer-independent.
 *
 * The canvas has one canonical layout per graph state (canvasLayout.ts). A card the user focuses is drawn larger (its Detail
 * form); this module turns "canonical layout + the new sizes of some cards" into the boxes to draw, moving only what the
 * larger card would overlap:
 *
 *  - within one container (a file group's cards, a folder's files, the top level's folders) a box that is now in the way is
 *    pushed along the axis on which it was separated from the expanded box in the canonical layout (right of it stays right
 *    of it, below it stays below it), by as much as needed, and so on to whatever that box then touches. Order is kept;
 *    a box that is not in the way does not move;
 *  - an expanded card grows from its top-left corner, so the corner the user looks at stays where it is;
 *  - containers (file and folder groups) are re-sized bottom-up to hold their children, never smaller than their canonical
 *    size, so the group borders follow;
 *  - the result is a function of (canonical layout, sizes) only: with no expansion it is the canonical layout itself, and
 *    removing an expansion returns exactly to it (nothing accumulates).
 *
 * Positions are relative to the parent, like the canvas nodes'.
 */

export type XKind = "code" | "fileGroup" | "folderGroup";
export type XBox = { id: string; parent: string | null; x: number; y: number; w: number; h: number; kind: XKind };
export type Size = { w: number; h: number };

export type ExpansionOptions = {
  /** Smallest gap kept between two boxes that the expansion touched (a pair that was closer in the canonical layout keeps that distance). */
  gap: number;
  /** Space a group keeps around its children: the left/top/right/bottom a canonical group has, read from its own layout. */
  pad?: { l: number; t: number; r: number; b: number };
};

export const DEFAULT_EXPANSION_OPTIONS: ExpansionOptions = { gap: 24 };

export type ExpansionResult = {
  boxes: XBox[];
  /** Boxes whose position or size differs from the canonical layout. */
  changed: Set<string>;
  /** The most iterations any container needed (diagnostics). */
  passes: number;
};

const EPS = 1e-6;

type Rect = { x: number; y: number; w: number; h: number };
const right = (r: Rect) => r.x + r.w;
const bottom = (r: Rect) => r.y + r.h;

/** Which side of `a` the box `b` was on in the canonical layout. */
type Rel = "right" | "below" | "left" | "above" | "overlap";
function relation(a: Rect, b: Rect): Rel {
  const dx = b.x - right(a); // >= 0: b is right of a
  const dx2 = a.x - right(b); // >= 0: b is left of a
  const dy = b.y - bottom(a);
  const dy2 = a.y - bottom(b);
  const best = Math.max(dx, dx2, dy, dy2);
  if (best < -EPS) {return "overlap";}
  if (best === dx) {return "right";}
  if (best === dy) {return "below";}
  if (best === dx2) {return "left";}
  return "above";
}

/**
 * Pushes boxes apart inside one container until none overlaps (with the gap) along the axis they were separated on.
 * `orig` are the canonical boxes (the relation), `cur` the boxes with their new sizes; `cur` is changed in place.
 * Returns the number of passes.
 */
function resolveSiblings(ids: string[], orig: Map<string, Rect>, cur: Map<string, Rect>, gap: number): number {
  const rel = new Map<string, Rel>();
  const key = (a: string, b: string) => `${a}\u0000${b}`;
  for (const a of ids) {for (const b of ids) {if (a !== b) {rel.set(key(a, b), relation(orig.get(a)!, orig.get(b)!));}}}
  const sepOrig = (a: string, b: string, r: Rel) => {
    const A = orig.get(a)!, B = orig.get(b)!;
    return Math.max(0, r === "right" ? B.x - right(A) : r === "below" ? B.y - bottom(A) : r === "left" ? A.x - right(B) : A.y - bottom(B));
  };
  let passes = 0;
  for (; passes < 400; passes++) {
    let moved = false;
    for (const a of ids) {
      for (const b of ids) {
        if (a === b) {continue;}
        const r = rel.get(key(a, b))!;
        if (r !== "right" && r !== "below") {continue;} // each pair is handled once, from the side that stays
        const A = cur.get(a)!, B = cur.get(b)!;
        const want = Math.min(sepOrig(a, b, r), gap);
        if (r === "right") {
          // b must stay right of a, whenever they share vertical extent (with the gap) after the change
          const shareY = A.y < bottom(B) + want - EPS && B.y < bottom(A) + want - EPS;
          const need = right(A) + want - B.x;
          if (shareY && need > EPS) {B.x += need; moved = true;}
        } else {
          const shareX = A.x < right(B) + want - EPS && B.x < right(A) + want - EPS;
          const need = bottom(A) + want - B.y;
          if (shareX && need > EPS) {B.y += need; moved = true;}
        }
      }
    }
    if (!moved) {break;}
  }
  // Boxes that overlapped in the canonical layout already (a group over its own member, say) are left alone.
  return passes;
}

/**
 * `expansions`: the new size of some cards (any id; a size equal to the canonical one is no change). Cards grow from their
 * top-left corner. Group boxes get their new size from their children (never smaller than the canonical size).
 */
export function applyExpansions(canonical: readonly XBox[], expansions: ReadonlyMap<string, Size>, options: ExpansionOptions = DEFAULT_EXPANSION_OPTIONS): ExpansionResult {
  const byId = new Map(canonical.map((b) => [b.id, b]));
  const children = new Map<string | null, string[]>();
  for (const b of canonical) {
    const p = b.parent !== null && byId.has(b.parent) ? b.parent : null;
    (children.get(p) ?? children.set(p, []).get(p)!).push(b.id);
  }
  const cur = new Map<string, Rect>();
  for (const b of canonical) {cur.set(b.id, { x: b.x, y: b.y, w: b.w, h: b.h });}
  for (const [id, size] of expansions) {
    const c = cur.get(id), o = byId.get(id);
    if (!c || !o || o.kind !== "code") {continue;}
    if (size.w > o.w + EPS) {c.w = size.w;}
    if (size.h > o.h + EPS) {c.h = size.h;}
  }

  // Depth of every container, so children are settled before the group that holds them.
  const depth = (id: string): number => {
    let d = 0;
    for (let p = byId.get(id)?.parent; p && byId.has(p); p = byId.get(p)!.parent) {d++;}
    return d;
  };
  const containers = [...children.keys()].filter((k): k is string => k !== null).sort((a, b) => depth(b) - depth(a));
  let passes = 0;
  const settle = (containerId: string | null) => {
    const ids = children.get(containerId) ?? [];
    if (!ids.length) {return;}
    const orig = new Map(ids.map((id) => [id, { x: byId.get(id)!.x, y: byId.get(id)!.y, w: byId.get(id)!.w, h: byId.get(id)!.h }]));
    passes = Math.max(passes, resolveSiblings(ids, orig, cur, options.gap));
    if (containerId === null) {return;}
    // The group holds its children with the space its canonical layout has around them (taken from the canonical boxes).
    const g = byId.get(containerId)!;
    const kids = ids.map((id) => byId.get(id)!);
    const padR = Math.max(0, g.w - Math.max(...kids.map((k) => k.x + k.w)));
    const padB = Math.max(0, g.h - Math.max(...kids.map((k) => k.y + k.h)));
    const c = cur.get(containerId)!;
    const needW = Math.max(...ids.map((id) => right(cur.get(id)!))) + (options.pad?.r ?? padR);
    const needH = Math.max(...ids.map((id) => bottom(cur.get(id)!))) + (options.pad?.b ?? padB);
    c.w = Math.max(g.w, needW);
    c.h = Math.max(g.h, needH);
  };
  for (const id of containers) {settle(id);}
  settle(null);

  const boxes = canonical.map((b) => {
    const c = cur.get(b.id)!;
    return { ...b, x: c.x, y: c.y, w: c.w, h: c.h };
  });
  const changed = new Set<string>();
  for (const b of boxes) {
    const o = byId.get(b.id)!;
    if (Math.abs(b.x - o.x) > EPS || Math.abs(b.y - o.y) > EPS || Math.abs(b.w - o.w) > EPS || Math.abs(b.h - o.h) > EPS) {changed.add(b.id);}
  }
  return { boxes, changed, passes };
}

/** What the layout guarantees, as numbers (tests and the live geometry check): overlapping sibling pairs and boxes that leave their group. */
export function expansionViolations(boxes: readonly XBox[], gap = 0): { overlaps: number; outsideGroup: number; minGap: number } {
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const groups = new Map<string | null, XBox[]>();
  for (const b of boxes) {
    const p = b.parent !== null && byId.has(b.parent) ? b.parent : null;
    (groups.get(p) ?? groups.set(p, []).get(p)!).push(b);
  }
  let overlaps = 0, outsideGroup = 0, minGap = Infinity;
  for (const [parentId, list] of groups) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const gx = Math.max(a.x - right(b), b.x - right(a)), gy = Math.max(a.y - bottom(b), b.y - bottom(a));
        const g = Math.max(gx, gy);
        if (g < -EPS) {overlaps++;} else {minGap = Math.min(minGap, g);}
        if (g < gap - EPS && g >= -EPS) {/* closer than asked: reported through minGap */}
      }
    }
    if (parentId !== null) {
      const p = byId.get(parentId)!;
      for (const b of list) {if (b.x < -EPS || b.y < -EPS || right(b) > p.w + EPS || bottom(b) > p.h + EPS) {outsideGroup++;}}
    }
  }
  return { overlaps, outsideGroup, minGap: Number.isFinite(minGap) ? minGap : 0 };
}
