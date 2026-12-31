/**
 * Label overlap measurement (issue #123): for every drawn edge label, which cards, other labels and other edges its box covers. Pure and renderer-neutral: the
 * caller hands in boxes and routes in ONE coordinate space (the E2E harness uses screen pixels), so the same numbers can be taken from any drawn state.
 * It only measures; it moves nothing (placement stays in `placeLabels`, src/shared/edgeLabel.ts).
 */
export interface OverlapBox { x: number; y: number; w: number; h: number }
/** `kind`: what the label is ("props", "relation"); every label is an obstacle for every other, the summary can be taken per kind. */
export interface OverlapLabel { id: string; edgeId: string | null; box: OverlapBox; kind?: string }
export interface OverlapCard { id: string; box: OverlapBox }
export interface OverlapRoute { id: string; pts: ReadonlyArray<readonly [number, number]> }
/** A route command as the WebGL debug bridge reports it: `c` is M, L, Q or C and `p` the flat coordinates. */
export interface RouteCmd { c: string; p: readonly number[] }

export interface LabelOverlap {
  id: string;
  kind: string;
  onScreen: boolean;
  overCards: string[];
  overLabels: string[];
  /** ids of other edges whose route passes through the label box (the label's own edge is not counted) */
  overEdges: string[];
}

export interface OverlapSummary {
  /** labels measured */
  total: number;
  /** labels whose box intersects the view */
  onScreen: number;
  /** per class: labels hit, over all labels and over the labels on screen */
  card: { all: number; onScreen: number };
  label: { all: number; onScreen: number };
  edge: { all: number; onScreen: number };
}

const inter = (a: OverlapBox, b: OverlapBox, eps = 0.5): boolean => a.x + a.w > b.x + eps && b.x + b.w > a.x + eps && a.y + a.h > b.y + eps && b.y + b.h > a.y + eps;

/** Liang-Barsky: does the segment cross the box interior? */
function segmentHitsBox(ax: number, ay: number, bx: number, by: number, box: OverlapBox): boolean {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) {return q >= 0;}
    const r = q / p;
    if (p < 0) { if (r > t1) {return false;} if (r > t0) {t0 = r;} } else { if (r < t0) {return false;} if (r < t1) {t1 = r;} }
    return true;
  };
  return clip(-dx, ax - box.x) && clip(dx, box.x + box.w - ax) && clip(-dy, ay - box.y) && clip(dy, box.y + box.h - ay) && t1 > t0;
}

/** A drawn route as a polyline: M/L add a point, Q and C are sampled (`steps` per curve). A malformed command is skipped, never turned into NaN. */
export function flattenRoute(cmds: readonly RouteCmd[], steps = 12): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const ok = (n: number) => Number.isFinite(n);
  for (const { c, p } of cmds) {
    const last = pts[pts.length - 1];
    if ((c === "M" || c === "L") && p.length >= 2 && ok(p[0]) && ok(p[1])) {pts.push([p[0], p[1]]);}
    else if (c === "Q" && p.length >= 4 && last && p.slice(0, 4).every(ok)) {
      for (let i = 1; i <= steps; i++) { const t = i / steps, u = 1 - t; pts.push([u * u * last[0] + 2 * u * t * p[0] + t * t * p[2], u * u * last[1] + 2 * u * t * p[1] + t * t * p[3]]); }
    } else if (c === "C" && p.length >= 6 && last && p.slice(0, 6).every(ok)) {
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t;
        pts.push([u * u * u * last[0] + 3 * u * u * t * p[0] + 3 * u * t * t * p[2] + t * t * t * p[4], u * u * u * last[1] + 3 * u * u * t * p[1] + 3 * u * t * t * p[3] + t * t * t * p[5]]);
      }
    }
  }
  return pts;
}

export function measureLabelOverlaps(labels: readonly OverlapLabel[], cards: readonly OverlapCard[], routes: readonly OverlapRoute[], view: OverlapBox): LabelOverlap[] {
  return labels.map((l) => {
    const overCards = cards.filter((c) => inter(l.box, c.box)).map((c) => c.id).sort();
    const overLabels = labels.filter((o) => o.id !== l.id && inter(l.box, o.box)).map((o) => o.id).sort();
    const overEdges = routes
      .filter((r) => r.id !== l.edgeId && r.pts.some((q, i) => i > 0 && segmentHitsBox(r.pts[i - 1][0], r.pts[i - 1][1], q[0], q[1], l.box)))
      .map((r) => r.id).sort();
    return { id: l.id, kind: l.kind ?? "label", onScreen: inter(l.box, view, 0), overCards, overLabels, overEdges };
  });
}

export function summarizeOverlaps(all: readonly LabelOverlap[], kind?: string): OverlapSummary {
  const rows = kind === undefined ? all : all.filter((r) => r.kind === kind);
  const count = (pick: (r: LabelOverlap) => unknown[], onlyScreen: boolean) => rows.filter((r) => (!onlyScreen || r.onScreen) && pick(r).length > 0).length;
  return {
    total: rows.length,
    onScreen: rows.filter((r) => r.onScreen).length,
    card: { all: count((r) => r.overCards, false), onScreen: count((r) => r.overCards, true) },
    label: { all: count((r) => r.overLabels, false), onScreen: count((r) => r.overLabels, true) },
    edge: { all: count((r) => r.overEdges, false), onScreen: count((r) => r.overEdges, true) },
  };
}
