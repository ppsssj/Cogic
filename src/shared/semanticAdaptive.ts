/**
 * Adaptive Graph Readability (post-study B7), policy "adaptive". Pure and shared by both renderers.
 *
 * B6 (`semanticDensity.ts`, policy "density") stays as the comparison baseline and is not changed. B7 differs in:
 *  - the label target and the level-entry condition no longer contradict each other (validAdaptiveParams);
 *  - a level is kept while it is readable and its cells do not crowd; the unit count is only a high performance cap,
 *    not the decision (B6: a budget of 30 decided for medium and large graphs);
 *  - the zoom rails are wide outer bounds, not the thing that decides;
 *  - zoom-out stops where the drawn layout has been fully in view for a while and shrinking adds nothing.
 * Every number is an adjustable parameter and a candidate, not a tuned optimum.
 */
import { SEMANTIC_LODS, type SemanticLod } from "./semanticZoom";
import { achievedLabelPx, DENSITY_PARAMS, labelPx, LABEL_SCALE_STEPS, secondaryPx, wantedLabelScale, type DensityInputs, type DensityParams } from "./semanticDensity";

export type AdaptiveParams = DensityParams & {
  /** World size of one cell of a level in the drawn layouts (column x row pitch); with the zoom it gives how much
   * screen a unit has, which is what keeps cards from crowding. */
  cellWorld: Record<SemanticLod, { w: number; h: number }>;
  /** Fewest on-screen px² a cell may have to keep a level (folder: no limit). */
  minCellPx2: Record<SemanticLod, number>;
  /** Performance cap on units in view, not a readability rule. */
  hardCap: number;
  /** How far a plain card may grow on screen beyond its layout box, inside the layout's own slack (experiment limit). */
  nodeGrowMax: number;
};

export const ADAPTIVE_PARAMS: AdaptiveParams = {
  ...DENSITY_PARAMS,
  budget: 30, // unused by the adaptive decision (kept so the object is a DensityParams)
  scaleTargetPx: 11,
  // What a card holds: B6 values until the card-growth experiment shows more.
  scaleCap: { folder: 3, file: 3, symbol: 2, detail: 2 },
  rails: {
    folder: { min: 0.05, max: 0.6 },
    file: { min: 0.08, max: 1.2 },
    symbol: { min: 0.12, max: 2.2 },
    detail: { min: 1.2, max: 2.2 },
  },
  noCoarsenAtZoom: 1.2,
  zoomOutShare: 0.75,
  absoluteMinZoom: 0.05,
  cellWorld: { folder: { w: 330, h: 200 }, file: { w: 320, h: 160 }, symbol: { w: 340, h: 190 }, detail: { w: 340, h: 190 } },
  minCellPx2: { folder: 0, file: 1500, symbol: 2500, detail: 0 },
  hardCap: 250,
  nodeGrowMax: 1,
};

/** What the renderer needs for the adaptive policy: the label parameters, with the cap the cards can hold when plain
 * cards may grow (base cap x nodeGrowMax) and the growth rule (option A: inside the layout's own slack). */
export type LabelParams = DensityParams & { growth?: { base: Record<SemanticLod, number>; max: number }; /** Round the scale step up (the name reaches the target) instead of down (B6: it can stay under it). */ roundUp?: boolean };

const effCache = new WeakMap<AdaptiveParams, LabelParams>();
/** The parameters label scaling and readability are judged with: card growth raises the cap of Symbol/Detail names. */
export function adaptiveLabelParams(p: AdaptiveParams): LabelParams {
  let e = effCache.get(p);
  if (!e) {
    const cap = { ...p.scaleCap };
    if (p.nodeGrowMax > 1) {for (const l of ["symbol", "detail"] as const) {cap[l] = p.scaleCap[l] * p.nodeGrowMax;}}
    e = { ...p, scaleCap: cap, roundUp: true, growth: p.nodeGrowMax > 1 ? { base: { ...p.scaleCap }, max: p.nodeGrowMax } : undefined };
    effCache.set(p, e);
  }
  return e;
}

/** The name scale step to draw (>= 1). B6 rounds the wanted scale down to a step; with `roundUp` (B7) the smallest step that
 * reaches the target is used, unless the cap allows only a lower one. */
export function labelStepOf(p: LabelParams, level: SemanticLod | null, zoom: number): number {
  if (!p.roundUp) {return wantedLabelScale(level, zoom, p);}
  if (level === null || !usable(zoom)) {return 1;}
  const wanted = Math.min(p.scaleCap[level], p.scaleTargetPx / labelPx(level, zoom, p));
  if (!(wanted > 1)) {return 1;}
  const up = LABEL_SCALE_STEPS.find((s) => s >= wanted - 1e-9) ?? LABEL_SCALE_STEPS[LABEL_SCALE_STEPS.length - 1];
  if (up <= p.scaleCap[level] + 1e-9) {return up;}
  return [...LABEL_SCALE_STEPS].reverse().find((s) => s <= p.scaleCap[level] + 1e-9) ?? 1;
}

/** How much a plain function card grows on screen (>= 1, steps of 0.05) so its enlarged name has room: only Symbol and
 * Detail, only beyond what the card holds at its layout size, never above nodeGrowMax. */
export function cardGrowthOf(p: LabelParams, level: SemanticLod | null, zoom: number): number {
  if (!p.growth || (level !== "symbol" && level !== "detail") || !usable(zoom)) {return 1;}
  const base = p.growth.base[level];
  const wanted = p.scaleTargetPx / labelPx(level, zoom, p);
  if (!(wanted > base)) {return 1;}
  return Math.max(1, Math.floor(Math.min(p.growth.max, wanted / base) * 20 + 1e-9) / 20);
}

const idx = (l: SemanticLod) => SEMANTIC_LODS.indexOf(l);
const usable = (n: number) => typeof n === "number" && Number.isFinite(n) && n > 0;

/**
 * The target must be reachable at the entry condition, or a level cannot be entered by scaling alone (B6 had a 7 px
 * target under a 6.5 px x 1.1 entry condition). Rails must overlap like B6's.
 */
export function validAdaptiveParams(p: AdaptiveParams): boolean {
  for (let i = 1; i < SEMANTIC_LODS.length; i++) {
    const coarse = p.rails[SEMANTIC_LODS[i - 1]], fine = p.rails[SEMANTIC_LODS[i]];
    if (!(fine.min < coarse.max) || !(coarse.min < coarse.max) || !(fine.min < fine.max)) {return false;}
  }
  const targetReachable = SEMANTIC_LODS.every((l) => p.minLabelPx[l] * p.labelEnterMargin <= p.scaleTargetPx + 1e-9);
  return targetReachable && p.enterRatio < p.exitRatio && p.hardCap > 0 && SEMANTIC_LODS.every((l) => p.scaleCap[l] >= 1);
}

/** Overrides from the (hidden) setting, applied over the defaults; an invalid result falls back to the defaults. */
export function resolveAdaptiveParams(overrides: unknown): AdaptiveParams {
  if (!overrides || typeof overrides !== "object") {return ADAPTIVE_PARAMS;}
  const o = overrides as Record<string, unknown>;
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : d);
  const perLevel = <T>(v: unknown, d: Record<SemanticLod, T>, f: (x: unknown, dv: T) => T): Record<SemanticLod, T> => {
    const r = { ...d };
    if (v && typeof v === "object") {for (const l of SEMANTIC_LODS) {r[l] = f((v as Record<string, unknown>)[l], d[l]);}}
    return r;
  };
  const p: AdaptiveParams = {
    ...ADAPTIVE_PARAMS,
    scaleTargetPx: num(o.scaleTargetPx, ADAPTIVE_PARAMS.scaleTargetPx),
    hardCap: num(o.hardCap, ADAPTIVE_PARAMS.hardCap),
    zoomOutShare: num(o.zoomOutShare, ADAPTIVE_PARAMS.zoomOutShare),
    nodeGrowMax: Math.max(1, num(o.nodeGrowMax, ADAPTIVE_PARAMS.nodeGrowMax)),
    minLabelPx: perLevel(o.minLabelPx, ADAPTIVE_PARAMS.minLabelPx, (x, d) => (typeof x === "number" && x >= 0 ? x : d)),
    scaleCap: perLevel(o.scaleCap, ADAPTIVE_PARAMS.scaleCap, (x, d) => (typeof x === "number" && x >= 1 ? x : d)),
    minCellPx2: perLevel(o.minCellPx2, ADAPTIVE_PARAMS.minCellPx2, (x, d) => (typeof x === "number" && x >= 0 ? x : d)),
  };
  return validAdaptiveParams(p) ? p : ADAPTIVE_PARAMS;
}

/** On-screen px² one cell of `level` has at `zoom` (what keeps its cards from crowding). */
export function cellPx2(level: SemanticLod, zoom: number, p: AdaptiveParams = ADAPTIVE_PARAMS): number {
  const c = p.cellWorld[level];
  return c.w * c.h * zoom * zoom;
}

/** A level is readable at `zoom` when its (scaled) name reaches `labelMin` px and its cells have their minimum room. */
function readable(level: SemanticLod, zoom: number, labelMargin: number, areaMargin: number, p: AdaptiveParams): boolean {
  if (level === "detail") {return secondaryPx(zoom, p) >= (labelMargin > 1 ? p.detailEnterPx : p.detailExitPx);}
  return achievedLabelPx(level, zoom, adaptiveLabelParams(p)) >= p.minLabelPx[level] * labelMargin && cellPx2(level, zoom, p) >= p.minCellPx2[level] * areaMargin;
}

function mayEnter(finer: SemanticLod, zoom: number, inputs: DensityInputs, p: AdaptiveParams): boolean {
  if (zoom < p.rails[finer].min) {return false;}
  return readable(finer, zoom, p.labelEnterMargin, 1.15, p) && inputs.visible[finer] <= p.hardCap * p.enterRatio;
}

function mustLeave(level: SemanticLod, zoom: number, inputs: DensityInputs, p: AdaptiveParams): boolean {
  if (zoom < p.rails[level].min) {return true;}
  if (!readable(level, zoom, 1, 1, p)) {return true;}
  return level !== "detail" && level !== "folder" && zoom < p.noCoarsenAtZoom && inputs.visible[level] > p.hardCap * p.exitRatio;
}

/**
 * The level for `zoom` given the current one: the finest level that is readable, entered with margins and left only
 * when readability is lost (hysteresis between the two), so a level is kept for as long as it can be read. May cross
 * several levels in one call; each state is visited once (the coarser state of a cycle is returned should rules disagree).
 */
export function nextAdaptiveLod(current: SemanticLod | null, zoom: number, inputs: DensityInputs, p: AdaptiveParams = ADAPTIVE_PARAMS): SemanticLod {
  if (!usable(zoom)) {return current ?? "symbol";}
  let i = idx(current ?? "symbol");
  const seen = new Set<number>();
  for (;;) {
    if (seen.has(i)) {return SEMANTIC_LODS[Math.min(...seen)];}
    seen.add(i);
    const level = SEMANTIC_LODS[i];
    if (i > 0 && mustLeave(level, zoom, inputs, p)) {i--; continue;}
    if (i < SEMANTIC_LODS.length - 1) {
      const finer = SEMANTIC_LODS[i + 1];
      const forced = zoom > p.rails[level].max && readable(finer, zoom, 1, 1, p);
      if (forced || mayEnter(finer, zoom, inputs, p)) {i++; continue;}
    }
    return SEMANTIC_LODS[i];
  }
}

/** Fit Graph: the finest level whose own layout, fitted to the pane, is readable and not over the cap. */
export function framingLevelAdaptive(measure: (level: SemanticLod) => { zoom: number; units: number }, p: AdaptiveParams = ADAPTIVE_PARAMS): SemanticLod {
  const ok = (level: SemanticLod) => {
    const m = measure(level);
    return !usable(m.zoom) || (readable(level, m.zoom, 1, 1, p) && m.units <= p.hardCap * p.exitRatio);
  };
  const first = measure("symbol");
  if (usable(first.zoom) && secondaryPx(first.zoom, p) >= p.detailEnterPx) {return "detail";}
  if (ok("symbol")) {return "symbol";}
  return ok("file") ? "file" : "folder";
}

/**
 * Zoom-out limit for the drawn level (null = none). Below the zoom that fits the drawn layout the whole of it is already
 * in view, so shrinking further shows nothing new; it stops at `zoomOutShare` of that fit zoom. Whether a coarser level
 * would help is decided by readability before this limit is reached (the level changes first, and the limit is then
 * taken from the new layout). Never above the fit zoom, so Fit Graph stays valid; the scene never lets it trap a zoom
 * that is already lower.
 */
export function adaptiveZoomOutLimit(applied: SemanticLod | null, fitZoom: number, p: AdaptiveParams = ADAPTIVE_PARAMS): number | null {
  if (applied === null || !usable(fitZoom)) {return null;}
  return Math.min(fitZoom, Math.max(p.absoluteMinZoom, fitZoom * p.zoomOutShare));
}

/** Zoom at which `level` can be entered from the coarser one by readability alone (rails and cap not considered). */
export function readableFromZoom(level: SemanticLod, p: AdaptiveParams = ADAPTIVE_PARAMS, margin = true): number | null {
  for (let z = 0.02; z <= 3; z *= 1.01) {
    if (readable(level, z, margin ? p.labelEnterMargin : 1, margin ? 1.15 : 1, p)) {return +z.toFixed(4);}
  }
  return null;
}
