/**
 * P18-D: where an edge's label or aggregate badge sits, on the route that is actually drawn (canonical or refined).
 *
 * Before P18-D both renderers used the route function's label point: the bezier's t = 0.5 point, React Flow's smooth-
 * step centre (not always on the drawn line) or the same-card bracket's middle. With refined routing they kept the
 * canonical point while drawing the refined route, so a badge could float away from its line.
 *
 * Now the point is chosen on the drawn polyline by arc length, deterministically:
 *   - preferred fraction 0.5, shifted for the k-th labelled sibling between the same two nodes (`slot`), so badges of
 *     different relation kinds between one pair do not stack on one point;
 *   - candidates step outwards from it (±0.1 … ±0.3, clamped to 0.15 … 0.85);
 *   - a candidate must keep ENDPOINT_CLEAR px of path from both ends (ports, member stubs, arrowheads), and its box must
 *     not touch a card, member row, group header or collapsed group (`blocked` tests that, e.g. an ObstacleIndex);
 *   - the first clear candidate wins; if none is clear, the one with the fewest touched obstacles (then the nearest
 *     to the preferred fraction), reported as `clear: false`.
 * The result depends only on the drawn commands, the label size, the slot and the obstacles: both renderers and the
 * export get the same point for the same route. Nothing about the route, the nodes or the relations changes.
 */
import type { Cmd, Pt } from "./pathGeometry";

export const ENDPOINT_CLEAR = 44;
/**
 * Second tier: when no position keeps ENDPOINT_CLEAR from both ends (a short route, or several labels sharing one corner), a label may come this close to an end
 * of the route (centre to end, px). The ends are cards and ports: a position that touches one is still refused by `blocked`; this only stops the 44 px + half-size rule
 * from taking the whole route away from a label that is wider than the route is long.
 */
export const ENDPOINT_CLEAR_RELAXED = 18;
export const LABEL_PAD = 3;
const SLOT_SHIFT = [0, -0.14, 0.14, -0.28, 0.28];
const STEPS = [0, -0.1, 0.1, -0.2, 0.2, -0.3, 0.3];

export type LabelBox = { x: number; y: number; w: number; h: number };
export type LabelPlacement = {
  x: number; y: number; t: number; clear: boolean; hits: number;
  /** "single" (the one-row design, the default) or "wrapped" (two lines, only when the one-row label found no place). */
  form?: "single" | "wrapped";
  /** A short line from the route (a) to the label box (b), only for a label that had to sit next to its route. */
  leader?: { ax: number; ay: number; bx: number; by: number };
};

/** How far a label that sits next to its route is from it (the length of its leader line), px. */
export const LEADER_GAP = 10;
/** How much longer than LEADER_GAP a leader may be when the nearest places beside the route are taken (px). */
export const LEADER_SLACK = 14;
/** Last resort, only for a label that found no place anywhere else (a dense cluster of cards and labels): the leader may be this much longer than LEADER_GAP (px). */
export const LEADER_SLACK_LAST = 60;

/**
 * The two lines of a data-flow label at its meaning boundary: `target <- source` is shown as `target <-` over `source`. Other labels have no such boundary
 * and keep their single row. The text is only split, never changed (the two lines joined with a space are the original).
 */
export function labelWrapLines(text: string): [string, string] | null {
  const k = text.indexOf(" <- ");
  if (k <= 0) {return null;}
  const a = text.slice(0, k + 3), b = text.slice(k + 4);
  return a.trim() && b.trim() ? [a, b] : null;
}

/**
 * The word a badge shows for its relation kind. An Architecture Health dependency edge carries kind "calls" (for
 * styling and grouping) but its `kindLabel` is "dependency"; both renderers must show the label, never the raw kind.
 */
export function badgeKindText(kind: string, kindLabel?: string): string {
  return kindLabel ?? kind;
}

/** World size of an aggregate badge for its text (10 px bold, 8 px padding, 1 px border; what both renderers draw at zoom 1). */
export function badgeSize(text: string): { w: number; h: number } {
  return { w: Math.ceil(18 + 6.2 * text.length), h: 20 };
}

/**
 * Points along the drawn commands by arc length, exactly on the curve: each Q / C is split into 8 parameter steps for
 * the length table, and a point is evaluated with the curve's own formula at the interpolated parameter (no chord).
 */
function sampler(cmds: readonly Cmd[]) {
  type Step = { a: Pt; len: number; acc: number; eval: (u: number) => Pt; u0: number; u1: number };
  const steps: Step[] = [];
  let cur: Pt = { x: 0, y: 0 }, total = 0;
  const push = (from: Pt, to: Pt, f: (u: number) => Pt, u0: number, u1: number) => { const len = Math.hypot(to.x - from.x, to.y - from.y); steps.push({ a: from, len, acc: total, eval: f, u0, u1 }); total += len; };
  for (const c of cmds) {
    const p = c.p;
    if (c.c === "M") { cur = { x: p[0], y: p[1] }; continue; }
    if (c.c === "L") { const a = cur, b = { x: p[0], y: p[1] }; push(a, b, (u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }), 0, 1); cur = b; continue; }
    const a = cur;
    const f = c.c === "Q"
      ? (u: number) => { const m = 1 - u; return { x: m * m * a.x + 2 * m * u * p[0] + u * u * p[2], y: m * m * a.y + 2 * m * u * p[1] + u * u * p[3] }; }
      : (u: number) => { const m = 1 - u; return { x: m * m * m * a.x + 3 * m * m * u * p[0] + 3 * m * u * u * p[2] + u * u * u * p[4], y: m * m * m * a.y + 3 * m * m * u * p[1] + 3 * m * u * u * p[3] + u * u * u * p[5] }; };
    let prev = a;
    for (let k = 1; k <= 8; k++) { const q = f(k / 8); push(prev, q, f, (k - 1) / 8, k / 8); prev = q; }
    cur = c.c === "Q" ? { x: p[2], y: p[3] } : { x: p[4], y: p[5] };
  }
  const at = (d: number): Pt => {
    if (!steps.length) {return cur;}
    if (d <= 0) {return steps[0].eval(steps[0].u0);}
    if (d >= total) { const s = steps[steps.length - 1]; return s.eval(s.u1); }
    let lo = 0, hi = steps.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (steps[m].acc <= d) {lo = m;} else {hi = m - 1;} }
    const s = steps[lo]; const f = s.len ? (d - s.acc) / s.len : 0;
    return s.eval(s.u0 + (s.u1 - s.u0) * f);
  };
  return { total, at };
}

/**
 * P18-E follow-up (docs/p18/p18e/P18D-VISUAL-FOLLOWUP.md):
 *   - "coarse" (P18-D): the 7 fractions, then the fewest-obstacles fallback;
 *   - "fine": the coarse candidates, and when none is clear, the clear position nearest to the preferred point found
 *     by an 8 px arc-length scan over the endpoint range (a gap between two cards that the fractions miss);
 *   - "nearest": sibling slots as arc-length offsets and, for every label, the nearest clear position by arc length
 *     (8 px steps outward, within ±0.3 of the route), keeping siblings of one pair together.
 */
export type LabelSearch = "coarse" | "fine" | "nearest";
export const LABEL_SEARCH_DEFAULT: LabelSearch = "fine";
const SCAN_STEP = 8;
const SLOT_PX = 48;

export function labelPointOnPath(
  cmds: readonly Cmd[],
  size: { w: number; h: number },
  opts: { slot?: number; blocked?: (box: LabelBox) => number; search?: LabelSearch } = {},
): LabelPlacement {
  const { total, at } = sampler(cmds);
  const exact = (t: number) => at(t * total);
  const search = opts.search ?? LABEL_SEARCH_DEFAULT;
  const half = Math.max(size.w, size.h) / 2;
  const clearEnds = total > 2 * (ENDPOINT_CLEAR + half);
  const lo = clearEnds ? ENDPOINT_CLEAR + half : 0, hi = clearEnds ? total - ENDPOINT_CLEAR - half : total;
  const boxAt = (p: Pt) => ({ x: p.x - size.w / 2 - LABEL_PAD, y: p.y - size.h / 2 - LABEL_PAD, w: size.w + 2 * LABEL_PAD, h: size.h + 2 * LABEL_PAD });
  /** the clear arc-length position nearest to `pref` within [a, b] (8 px steps outward), or null */
  const scan = (pref: number, a: number, b: number): LabelPlacement | null => {
    if (!opts.blocked || total <= 0) {return null;}
    const p0 = Math.min(b, Math.max(a, pref));
    for (let k = 0; ; k++) {
      const ds = k === 0 ? [p0] : [p0 - k * SCAN_STEP, p0 + k * SCAN_STEP];
      let inside = false;
      for (const d of ds) {
        if (d < a || d > b) {continue;}
        inside = true;
        if (opts.blocked(boxAt(at(d))) === 0) { const t = d / total; const q = exact(t); return { x: q.x, y: q.y, t, clear: true, hits: 0 }; }
      }
      if (!inside) {return null;}
    }
  };
  if (search === "nearest") {
    const k = opts.slot ?? 0;
    const pref = 0.5 * total + (k === 0 ? 0 : (k % 2 ? -1 : 1) * Math.ceil(k / 2) * SLOT_PX);
    const found = scan(pref, Math.max(lo, pref - 0.3 * total), Math.min(hi, pref + 0.3 * total));
    if (found) {return found;}
  }
  const centre = Math.min(0.85, Math.max(0.15, search === "nearest" ? 0.5 : 0.5 + (SLOT_SHIFT[opts.slot ?? 0] ?? 0)));
  let best: LabelPlacement | null = null;
  for (const step of STEPS) {
    const t = Math.min(0.85, Math.max(0.15, centre + step));
    const d = t * total;
    if (clearEnds && (d < ENDPOINT_CLEAR + half || total - d < ENDPOINT_CLEAR + half)) {continue;}
    const p = at(d);
    const hits = opts.blocked ? opts.blocked(boxAt(p)) : 0;
    if (hits === 0) { const q = exact(t); return { x: q.x, y: q.y, t, clear: true, hits: 0 }; }
    if (!best || hits < best.hits) {best = { x: p.x, y: p.y, t, clear: false, hits };}
  }
  if (best && search === "fine") {
    const found = scan(centre * total, lo, hi);
    if (found) {return found;}
    // nothing is clear with the full end distance: the same scan with the relaxed one (still on the route, still clear of every obstacle and earlier label)
    const lo2 = Math.min(total / 2, ENDPOINT_CLEAR_RELAXED), hi2 = Math.max(total / 2, total - ENDPOINT_CLEAR_RELAXED);
    if (lo2 < lo || hi2 > hi) {
      const relaxed = scan(centre * total, lo2, hi2);
      if (relaxed) {return relaxed;}
    }
  }
  if (best) { const q = exact(best.t); return { ...best, x: q.x, y: q.y }; }
  const q = exact(centre);
  return { x: q.x, y: q.y, t: centre, clear: !opts.blocked, hits: 0 };
}

/**
 * The positions a label of `size` could take on a route, nearest the middle first: every `step` px of arc length from the relaxed end distance to the other end
 * (centre, with the box a placement test needs). Used by the repair pass of placeLabels.
 */
export function labelCandidates(cmds: readonly Cmd[], size: { w: number; h: number }, step = SCAN_STEP): Array<{ x: number; y: number; t: number; box: LabelBox }> {
  const { total, at } = sampler(cmds);
  const out: Array<{ x: number; y: number; t: number; box: LabelBox }> = [];
  if (!(total > 0)) {return out;}
  const lo = Math.min(total / 2, ENDPOINT_CLEAR_RELAXED), hi = Math.max(total / 2, total - ENDPOINT_CLEAR_RELAXED);
  for (let d = lo; d <= hi + 1e-6; d += step) {
    const p = at(d);
    out.push({ x: p.x, y: p.y, t: d / total, box: { x: p.x - size.w / 2 - LABEL_PAD, y: p.y - size.h / 2 - LABEL_PAD, w: size.w + 2 * LABEL_PAD, h: size.h + 2 * LABEL_PAD } });
  }
  return out.sort((a, b) => Math.abs(a.t - 0.5) - Math.abs(b.t - 0.5) || a.t - b.t);
}

/**
 * Positions next to the route for a label that found none on it: for every 16 px of arc length, both sides, the box just clear of the route by LEADER_GAP
 * (centre = route point + normal x (half the box's extent along the normal + gap)). Nearest the middle first, then the left side before the right.
 */
export function labelAdjacentCandidates(cmds: readonly Cmd[], size: { w: number; h: number }, gap = LEADER_GAP, step = SCAN_STEP * 2, slack = LEADER_SLACK): Array<{ x: number; y: number; t: number; ax: number; ay: number; bx: number; by: number; box: LabelBox; len: number }> {
  const { total, at } = sampler(cmds);
  const out: Array<{ x: number; y: number; t: number; ax: number; ay: number; bx: number; by: number; box: LabelBox; len: number }> = [];
  if (!(total > 0)) {return out;}
  const lo = Math.min(total / 2, ENDPOINT_CLEAR_RELAXED), hi = Math.max(total / 2, total - ENDPOINT_CLEAR_RELAXED);
  // the route itself, sampled: a label beside one part of its route must not lie on another part of it
  const own: Pt[] = [];
  for (let d = 0; d <= total + 1e-6; d += SCAN_STEP) {own.push(at(Math.min(total, d)));}
  const hw = size.w / 2, hh = size.h / 2;
  for (let d = lo; d <= hi + 1e-6; d += step) {
    const p = at(d), p0 = at(Math.max(0, d - 3)), p1 = at(Math.min(total, d + 3));
    const tx = p1.x - p0.x, ty = p1.y - p0.y, tl = Math.hypot(tx, ty);
    if (!(tl > 1e-6)) {continue;}
    const nx = -ty / tl, ny = tx / tl;
    for (const side of [1, -1]) {
      // the nearest centre along the normal whose box is LEADER_GAP away from the route point (the leader is the short line from the point to the box)
      // every offset whose leader is between LEADER_GAP and LEADER_GAP + LEADER_SLACK long (shortest first); a box that lies on another part of the route is refused
      for (let s = 0; s <= hw + hh + gap + slack + 8; s += 2) {
        const cx = p.x + side * nx * s, cy = p.y + side * ny * s;
        const qx = Math.min(cx + hw, Math.max(cx - hw, p.x)), qy = Math.min(cy + hh, Math.max(cy - hh, p.y));
        const dist = Math.hypot(qx - p.x, qy - p.y);
        if (dist < gap) {continue;}
        if (dist > gap + slack) {break;}
        const box = { x: cx - hw - LABEL_PAD, y: cy - hh - LABEL_PAD, w: size.w + 2 * LABEL_PAD, h: size.h + 2 * LABEL_PAD };
        if (own.some((q) => q.x > box.x && q.x < box.x + box.w && q.y > box.y && q.y < box.y + box.h)) {break;}
        out.push({ x: cx, y: cy, t: d / total, ax: p.x, ay: p.y, bx: qx, by: qy, box, len: dist });
      }
    }
  }
  // nearest the middle of the route first; at one place the shortest leader
  return out.sort((a, b) => Math.abs(a.t - 0.5) - Math.abs(b.t - 0.5) || a.t - b.t || a.len - b.len);
}

/** The `blocked` test over a set of obstacle boxes queried by area (e.g. ObstacleIndex.query). */
export function obstacleCounter(query: (b: LabelBox) => ReadonlyArray<{ box: LabelBox; kind?: string }>) {
  return (b: LabelBox) => {
    let n = 0;
    for (const o of query(b)) {
      // expanded groups are containers, not drawn content: a label may sit inside one
      if (o.kind === "group-open") {continue;}
      if (b.x < o.box.x + o.box.w && o.box.x < b.x + b.w && b.y < o.box.y + o.box.h && o.box.y < b.y + b.h) {n++;}
    }
    return n;
  };
}

export type LabelItem = { id: string; cmds: readonly Cmd[]; size: { w: number; h: number }; /** the two-line form's size (only for a label with a meaning boundary, see labelWrapLines) */ wrap?: { w: number; h: number }; slot?: number; priority: number; /** the unordered node pair (labelPairKey): labelled siblings */ group?: string };

/**
 * P18-D (P2): every labelled edge of one drawn state in one pass, in a fixed order (priority, i.e. the member count,
 * descending; then id). Each label is placed by `labelPointOnPath`, where the obstacles plus the labels placed before it
 * count as blocked; so a badge avoids nodes, headers and earlier badges, and the badges with the most relations get
 * the best spots. Deterministic: the same items give the same placements in any renderer. Placed boxes are kept in a
 * 128 px grid (cost ≈ linear in the number of labels).
 */
export function placeLabels(items: readonly LabelItem[], blocked?: (box: LabelBox) => number, search?: LabelSearch): Map<string, LabelPlacement> {
  const CELL = 128;
  const grid = new Map<number, Set<string>>();
  const placed = new Map<string, LabelBox>();
  const key = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);
  const cells = (b: LabelBox, f: (k: number) => void) => {
    for (let cx = Math.floor(b.x / CELL); cx <= Math.floor((b.x + b.w) / CELL); cx++) {for (let cy = Math.floor(b.y / CELL); cy <= Math.floor((b.y + b.h) / CELL); cy++) {f(key(cx, cy));}}
  };
  const add = (id: string, box: LabelBox) => { placed.set(id, box); cells(box, (k) => { const l = grid.get(k); if (l) {l.add(id);} else {grid.set(k, new Set([id]));} }); };
  const remove = (id: string) => { const box = placed.get(id); if (!box) {return;} placed.delete(id); cells(box, (k) => { grid.get(k)?.delete(id); }); };
  /** the placed labels whose box overlaps `b` (`except`: ids that do not count) */
  const placedOver = (b: LabelBox, except?: ReadonlySet<string>): string[] => {
    const seen = new Set<string>(); const hit: string[] = [];
    cells(b, (k) => { for (const id of grid.get(k) ?? []) { if (seen.has(id) || except?.has(id)) {continue;} seen.add(id); const o = placed.get(id)!; if (b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h) {hit.push(id);} } });
    return hit.sort();
  };
  const staticHits = (b: LabelBox) => (blocked ? blocked(b) : 0);
  const out = new Map<string, LabelPlacement>();
  const order = [...items].sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const byId = new Map(items.map((it) => [it.id, it]));
  const boxOf = (it: LabelItem, p: { x: number; y: number }, size: { w: number; h: number } = it.size): LabelBox => ({ x: p.x - size.w / 2, y: p.y - size.h / 2, w: size.w, h: size.h });
  for (const it of order) {
    const p = labelPointOnPath(it.cmds, it.size, { slot: it.slot, blocked: (b) => staticHits(b) + placedOver(b).length, search });
    out.set(it.id, p);
    add(it.id, boxOf(it, p));
  }
  // Repair: a label that found no clear place may take one that a placed label can give up. Each candidate position on its route that touches no obstacle is
  // tried; the (at most two) labels in the way each move to another clear position of their own route. Nothing is dropped; if no such exchange exists the
  // label stays where the greedy pass put it (reported as not clear). Same order every time.
  for (const it of order) {
    const first = out.get(it.id)!;
    if (first.clear) {continue;}
    for (const c of labelCandidates(it.cmds, it.size)) {
      if (staticHits(c.box) > 0) {continue;}
      const mine = new Set([it.id]);
      const inWay = placedOver(c.box, mine);
      if (!inWay.length || inWay.length > 2) {continue;}
      // tentatively: this label at c, the ones in the way removed
      const oldBoxes = new Map(inWay.map((id) => [id, placed.get(id)!]));
      remove(it.id);
      for (const id of inWay) {remove(id);}
      const here = boxOf(it, c);
      add(it.id, here);
      const moved = new Map<string, LabelPlacement>();
      let ok = true;
      for (const id of inWay) {
        const o = byId.get(id)!;
        const q = labelPointOnPath(o.cmds, o.size, { slot: o.slot, blocked: (b) => staticHits(b) + placedOver(b).length, search });
        if (!q.clear) { ok = false; break; }
        moved.set(id, q);
        add(id, boxOf(o, q));
      }
      if (ok) {
        out.set(it.id, { x: c.x, y: c.y, t: c.t, clear: true, hits: 0 });
        for (const [id, q] of moved) {out.set(id, q);}
        break;
      }
      // rollback
      remove(it.id);
      for (const id of moved.keys()) {remove(id);}
      add(it.id, boxOf(it, first));
      for (const [id, b] of oldBoxes) {add(id, b);}
    }
  }
  // Still no clear place on the route. The labels without one are taken off the grid first (their fallback positions must not block each other), then, in
  // the same order as before, each tries in this order: (1) the single row on the route again, (2, 3) its two-line form searched along the route, (4) next to the
  // route, a short leader line joining it to the route (the single row first, then the two-line form). Never dropped: a label with none of these goes back to
  // where the greedy pass put it, reported as not clear.
  const unclear = order.filter((it) => !out.get(it.id)!.clear);
  const fallback = new Map(unclear.map((it) => [it.id, placed.get(it.id)!]));
  for (const it of unclear) {remove(it.id);}
  const free = (b: LabelBox) => staticHits(b) + placedOver(b).length;
  for (const it of unclear) {
    const again = labelPointOnPath(it.cmds, it.size, { slot: it.slot, blocked: free, search });
    if (again.clear) { out.set(it.id, again); add(it.id, boxOf(it, again)); continue; }
    if (it.wrap) {
      const q = labelPointOnPath(it.cmds, it.wrap, { slot: it.slot, blocked: free, search });
      if (q.clear) { out.set(it.id, { ...q, form: "wrapped" }); add(it.id, boxOf(it, q, it.wrap)); continue; }
    }
    let done = false;
    // the normal leader (short); when no place is free within it, the last resort allows a longer one rather than an overlap
    for (const slack of [LEADER_SLACK, LEADER_SLACK_LAST]) {
    for (const [size, form] of [[it.size, "single"], ...(it.wrap ? [[it.wrap, "wrapped"]] : [])] as Array<[{ w: number; h: number }, "single" | "wrapped"]>) {
      if (done) {break;}
      // preferably the leader starts at a point of the route that no other label covers (else it seems to belong to the label above it); when every such place is
      // taken, one whose leader starts under another label is still better than an overlap
      const cands = labelAdjacentCandidates(it.cmds, size, LEADER_GAP, SCAN_STEP * 2, slack).filter((k) => free(k.box) === 0);
      const c = cands.find((k) => placedOver({ x: k.ax - 2, y: k.ay - 2, w: 4, h: 4 }).length === 0) ?? cands[0];
      if (c) {
        out.set(it.id, { x: c.x, y: c.y, t: c.t, clear: true, hits: 0, form, leader: { ax: c.ax, ay: c.ay, bx: c.bx, by: c.by } });
        add(it.id, boxOf(it, c, size));
        done = true;
      }
    }
    }
    if (!done) {add(it.id, fallback.get(it.id)!);}
  }
  return out;
}

/** The unordered node pair of a relation: labelled relations between the same pair are siblings (slot order). */
export const labelPairKey = (source: string, target: string) => (source < target ? `${source}|${target}` : `${target}|${source}`);
