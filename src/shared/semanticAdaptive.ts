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
import { stableStep } from "./opticalSizing";
import { achievedLabelPx, DENSITY_PARAMS, labelPx, secondaryPx, wantedLabelScale, type DensityInputs, type DensityParams } from "./semanticDensity";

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
  /** Which sides grow: both, or the width only (the name area is limited by the width; the vertical block already holds x2). */
  nodeGrowAxis: "both" | "width";
  /** The top layer (Folder) is the end of the zoom-out: it stops at this share of that layout's fit zoom, where it is still a graph and not a dot. */
  topFloorShare: number;
  /** Relative zoom (zoom / the layer's own fit zoom) the next coarser layer should have when it takes over, at the latest: 1 is a layout that just fits the pane. */
  arrivalShare: number;
  /** Every layer between the finest and the top keeps at least this zoom range on the way out (left zoom of the finer layer / zoom it is left at), so it is never skipped. */
  minLayerSpan: number;
  /** A layer is not left before its own layout is smaller than this share of its fit (a layer keeps some range below its fit zoom). */
  earlyShare: number;
  /** Use the layers' fit zooms for the timing (off: the earlier cell-area timing of aggregationTiming; kept to compare the two). */
  fitAware: boolean;
  /** Timing, never access: the more a coarser level aggregates (units of the coarser / units of this level, over the whole graph),
   * the earlier this level is left on the way out (its cells must be this much larger to be kept: 1 + timing x (1 - ratio)).
   * Only when the coarser level has at least two units; a low gain delays the change, it never blocks it. */
  aggregationTiming: number;
  /** The name scale the plain cards really have room for (a quantile over the drawn cards, measured by the renderer); when
   * known it replaces the Symbol/Detail cap in readability decisions. Undefined: the cap above stands. */
  measuredRoom?: number;
  /** Which cards the decision must hold for: 0.25 = three in four cards reach the cap, 0.5 = the typical card. */
  roomQuantile: number;
  /** The global Detail level in Auto. Off: Auto is Folder -> File -> Symbol and Detail is what Focus gives one card (Focus Detail). */
  globalDetail: boolean;
  /**
   * Experiment (Visibility-based Semantic Zoom). "off": a layer is a layout of its own (collapsed groups packed small), as before.
   * "d1" / "d2": every layer is drawn on the Symbol layout's geometry (group sizes and positions unchanged); a layer only chooses
   * which nodes are visible, and its aggregated edges end on the unchanged group boxes. d1 keeps the group header as it is; d2 puts
   * the name and the analysed counts in the middle of the group box, sized for reading.
   */
  fixedGeometry: "off" | "d1" | "d2";
  /** D2: edges keep clear of the centred File / Folder labels (the labels' protected regions are routing obstacles). Off only to compare. */
  labelAvoid: boolean;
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
  nodeGrowAxis: "both",
  topFloorShare: 0.35,
  arrivalShare: 0.5,
  minLayerSpan: 1.3,
  earlyShare: 0.8,
  fitAware: true,
  aggregationTiming: 1.5,
  roomQuantile: 0.25,
  globalDetail: false,
  fixedGeometry: "off",
  labelAvoid: true,
};

/** What the renderer needs for the adaptive policy: the label parameters, with the cap the cards can hold when plain
 * cards may grow (base cap x nodeGrowMax) and the growth rule (option A: inside the layout's own slack). */
export type LabelParams = DensityParams & { growth?: { base: Record<SemanticLod, number>; max: number; axis: "both" | "width" }; /** Round the scale step up (the name reaches the target) instead of down (B6: it can stay under it). */ roundUp?: boolean };

const effCache = new WeakMap<AdaptiveParams, LabelParams>();
/** The parameters label scaling and readability are judged with: card growth raises the cap of Symbol/Detail names. */
export function adaptiveLabelParams(p: AdaptiveParams): LabelParams {
  let e = effCache.get(p);
  if (!e) {
    const cap = { ...p.scaleCap };
    if (p.nodeGrowMax > 1) {for (const l of ["symbol", "detail"] as const) {cap[l] = p.scaleCap[l] * p.nodeGrowMax;}}
    e = { ...p, scaleCap: cap, roundUp: true, growth: p.nodeGrowMax > 1 ? { base: { ...p.scaleCap }, max: p.nodeGrowMax, axis: p.nodeGrowAxis } : undefined };
    effCache.set(p, e);
  }
  return e;
}

/** B7 scale steps: finer than B6's, so a name that has to be corrected overshoots its target by at most about 10 %. */
export const ADAPTIVE_LABEL_STEPS: readonly number[] = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3];

/** The name scale step to draw (>= 1). B6 rounds the wanted scale down to a step; with `roundUp` (B7) the smallest step that
 * reaches the target is used, unless the cap allows only a lower one. */
export function labelStepOf(p: LabelParams, level: SemanticLod | null, zoom: number): number {
  if (!p.roundUp) {return wantedLabelScale(level, zoom, p);}
  if (level === null || !usable(zoom)) {return 1;}
  const wanted = Math.min(p.scaleCap[level], p.scaleTargetPx / labelPx(level, zoom, p));
  if (!(wanted > 1)) {return 1;}
  const steps = ADAPTIVE_LABEL_STEPS;
  const up = steps.find((s) => s >= wanted - 1e-9) ?? steps[steps.length - 1];
  if (up <= p.scaleCap[level] + 1e-9) {return up;}
  return [...steps].reverse().find((s) => s <= p.scaleCap[level] + 1e-9) ?? 1;
}

/**
 * labelStepOf with a stable step (adaptive only, `roundUp`): `prev` is the step drawn before; it is kept while the wanted scale is within a small band around the boundary to the
 * neighbouring step (opticalSizing.stableStep), so a camera that jitters around a boundary does not flicker between two name sizes. Other policies get labelStepOf unchanged.
 */
export function labelStepStable(p: LabelParams, level: SemanticLod | null, zoom: number, prev: number | null): number {
  const candidate = labelStepOf(p, level, zoom);
  if (!p.roundUp || level === null || !usable(zoom)) {return candidate;}
  const wanted = Math.min(p.scaleCap[level], p.scaleTargetPx / labelPx(level, zoom, p));
  return stableStep(prev, candidate, wanted, ADAPTIVE_LABEL_STEPS);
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

const decisionCache = new WeakMap<AdaptiveParams, LabelParams>();
/** Parameters readability is decided with: the cards' measured room limits the Symbol/Detail cap (the renderer still scales
 * each card as far as that card allows, up to the plain cap). */
function decisionParams(p: AdaptiveParams): LabelParams {
  const base = adaptiveLabelParams(p);
  if (p.measuredRoom === undefined) {return base;}
  let e = decisionCache.get(p);
  if (!e) {
    const cap = { ...base.scaleCap };
    for (const l of ["symbol", "detail"] as const) {cap[l] = Math.min(cap[l], p.measuredRoom);}
    e = { ...base, scaleCap: cap };
    decisionCache.set(p, e);
  }
  return e;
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

/** The same parameters with the measured card room applied (the cap the cards really hold). */
export function withMeasuredRoom(p: AdaptiveParams, room: number | null | undefined): AdaptiveParams {
  if (room === null || room === undefined || !usable(room)) {return p.measuredRoom === undefined ? p : { ...p, measuredRoom: undefined };}
  const r = Math.max(1, Math.round(room * 10) / 10);
  return p.measuredRoom === r ? p : { ...p, measuredRoom: r };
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
  const fixedGeometry = o.fixedGeometry === "d1" || o.fixedGeometry === "d2" ? o.fixedGeometry : "off";
  const p: AdaptiveParams = {
    ...ADAPTIVE_PARAMS,
    scaleTargetPx: num(o.scaleTargetPx, ADAPTIVE_PARAMS.scaleTargetPx),
    hardCap: num(o.hardCap, ADAPTIVE_PARAMS.hardCap),
    roomQuantile: o.roomQuantile === 0.25 || o.roomQuantile === 0.5 ? o.roomQuantile : ADAPTIVE_PARAMS.roomQuantile,
    nodeGrowAxis: o.nodeGrowAxis === "width" ? "width" : "both",
    globalDetail: o.globalDetail === true,
    topFloorShare: Math.min(1, num(o.topFloorShare, ADAPTIVE_PARAMS.topFloorShare)),
    arrivalShare: Math.min(1, num(o.arrivalShare, ADAPTIVE_PARAMS.arrivalShare)),
    minLayerSpan: Math.max(1, num(o.minLayerSpan, ADAPTIVE_PARAMS.minLayerSpan)),
    earlyShare: Math.min(1, num(o.earlyShare, ADAPTIVE_PARAMS.earlyShare)),
    fixedGeometry,
    labelAvoid: o.labelAvoid === false ? false : ADAPTIVE_PARAMS.labelAvoid,
    // One geometry for every layer: the layers' fit zooms are one value, and occupancy is not a timing rule (readability and aggregation are).
    fitAware: fixedGeometry !== "off" || o.fitAware === false ? false : ADAPTIVE_PARAMS.fitAware,
    aggregationTiming: typeof o.aggregationTiming === "number" && Number.isFinite(o.aggregationTiming) && o.aggregationTiming >= 0 ? o.aggregationTiming : ADAPTIVE_PARAMS.aggregationTiming,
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

/** What the decision may read besides what is in view: the units per level of the whole graph (constant for a graph, so it
 * moves no threshold while the user zooms). */
export type AdaptiveInputs = DensityInputs & {
  totals?: Record<SemanticLod, number>;
  /** The zoom at which each layer's own layout fits the pane (constant for a graph and a pane size). */
  fits?: Record<SemanticLod, number>;
};

/**
 * The zoom below which `level` hands over to the next coarser layer on the way out, and (with a margin) above which it is taken back on the
 * way in. It follows the sizes of the layouts, not fixed numbers: a layer is not left while its own layout is more than fully in view
 * (it is the latest-useful size to keep it: `early` = its fit zoom), and the coarser layer takes over no later than the zoom at which it
 * would be `arrivalShare` of its own fit size (`late`). How strongly the coarser layer condenses the graph (1 - units ratio) moves the change
 * from `late` (a little aggregation: stay as long as acceptable) towards `early` (much: aggregate as soon as the layout is in view).
 * 0 = no fit-based rule (no sizes known, or the coarser layer has a single unit, which is not worth leaving the view for).
 */
function rawSwitchZoom(level: SemanticLod, inputs: AdaptiveInputs, p: AdaptiveParams): number {
  const fits = p.fitAware ? inputs.fits : undefined, totals = inputs.totals;
  const coarser = idx(level) > 0 ? SEMANTIC_LODS[idx(level) - 1] : null;
  if (!coarser || !fits || !totals || level === "detail") {return 0;}
  const fitOwn = fits[level], fitUp = fits[coarser], own = totals[level], up = totals[coarser];
  if (!usable(fitOwn) || !usable(fitUp) || !(own > 0) || !(up >= 2)) {return 0;}
  const gain = Math.min(1, Math.max(0, 1 - up / own));
  const early = p.earlyShare * fitOwn, late = p.arrivalShare * fitUp;
  return Math.min(early, late + gain * (early - late));
}

const exitCache = new WeakMap<AdaptiveParams, Map<SemanticLod, number>>();
/** The smallest zoom at which `level` is still readable by itself (label size, cell room): what its names allow, whatever the layouts do. */
export function exitZoom(level: SemanticLod, p: AdaptiveParams): number {
  let m = exitCache.get(p);
  if (!m) {m = new Map(); exitCache.set(p, m);}
  const hit = m.get(level);
  if (hit !== undefined) {return hit;}
  let z = 3;
  while (z > p.absoluteMinZoom && readable(level, z * 0.99, 1, 1, p)) {z *= 0.99;}
  m.set(level, z);
  return z;
}

export function switchZoom(level: SemanticLod, inputs: AdaptiveInputs, p: AdaptiveParams): number {
  const raw = rawSwitchZoom(level, inputs, p);
  if (raw <= 0) {return 0;}
  // The layer below this one (Symbol for File) is left at the larger of its own readability limit and its own switch; this layer must keep a
  // range of at least minLayerSpan below that, or it would be skipped on the way out.
  const finer = SEMANTIC_LODS[idx(level) + 1];
  if (!finer || finer === "detail") {return raw;}
  const finerLeft = Math.max(exitZoom(finer, p), rawSwitchZoom(finer, inputs, p));
  return Math.min(raw, finerLeft / p.minLayerSpan);
}

/** Margin on the way in: a layer is taken back this much above the zoom it was left at (no back and forth). */
const SWITCH_ENTER_MARGIN = 1.12;

/** How much more room the cells of `level` must have, from what the next coarser level would aggregate (>= 1; see aggregationTiming). */
export function timingFactor(level: SemanticLod, totals: Record<SemanticLod, number> | undefined, p: AdaptiveParams): number {
  const coarser = idx(level) > 0 ? SEMANTIC_LODS[idx(level) - 1] : null;
  if (!coarser || !totals || level === "detail") {return 1;}
  const own = totals[level], up = totals[coarser];
  if (!(own > 0) || !(up >= 2)) {return 1;}
  return 1 + p.aggregationTiming * (1 - Math.min(1, up / own));
}

/** A level is readable at `zoom` when its (scaled) name reaches `labelMin` px and its cells have their minimum room. */
function readable(level: SemanticLod, zoom: number, labelMargin: number, areaMargin: number, p: AdaptiveParams, totals?: Record<SemanticLod, number>): boolean {
  if (level === "detail") {return secondaryPx(zoom, p) >= (labelMargin > 1 ? p.detailEnterPx : p.detailExitPx);}
  return achievedLabelPx(level, zoom, decisionParams(p)) >= p.minLabelPx[level] * labelMargin && cellPx2(level, zoom, p) >= p.minCellPx2[level] * areaMargin * timingFactor(level, totals, p);
}

function mayEnter(finer: SemanticLod, zoom: number, inputs: AdaptiveInputs, p: AdaptiveParams): boolean {
  if (zoom < p.rails[finer].min) {return false;}
  const sw = switchZoom(finer, inputs, p);
  if (sw > 0 && zoom < sw * SWITCH_ENTER_MARGIN) {return false;}
  return readable(finer, zoom, p.labelEnterMargin, 1.15, p, (p.fitAware && inputs.fits) ? undefined : inputs.totals) && inputs.visible[finer] <= p.hardCap * p.enterRatio;
}

function mustLeave(level: SemanticLod, zoom: number, inputs: AdaptiveInputs, p: AdaptiveParams): boolean {
  if (zoom < p.rails[level].min) {return true;}
  if (!readable(level, zoom, 1, 1, p, (p.fitAware && inputs.fits) ? undefined : inputs.totals)) {return true;}
  const sw = switchZoom(level, inputs, p);
  if (sw > 0 && zoom < sw) {return true;}
  return level !== "detail" && level !== "folder" && zoom < p.noCoarsenAtZoom && inputs.visible[level] > p.hardCap * p.exitRatio;
}

/**
 * The level for `zoom` given the current one: the finest level that is readable, entered with margins and left only
 * when readability is lost (hysteresis between the two), so a level is kept for as long as it can be read. May cross
 * several levels in one call; each state is visited once (the coarser state of a cycle is returned should rules disagree).
 */
export function nextAdaptiveLod(current: SemanticLod | null, zoom: number, inputs: AdaptiveInputs, p: AdaptiveParams = ADAPTIVE_PARAMS): SemanticLod {
  if (!usable(zoom)) {return current ?? "symbol";}
  let i = idx(current ?? "symbol");
  const seen = new Set<number>();
  for (;;) {
    if (seen.has(i)) {return SEMANTIC_LODS[Math.min(...seen)];}
    seen.add(i);
    const level = SEMANTIC_LODS[i];
    if (level === "detail" && !p.globalDetail) {i--; continue;}
    if (i > 0 && mustLeave(level, zoom, inputs, p)) {i--; continue;}
    if (i < SEMANTIC_LODS.length - 1) {
      const finer = SEMANTIC_LODS[i + 1];
      if (finer === "detail" && !p.globalDetail) {return level;}
      const forced = zoom > p.rails[level].max && readable(finer, zoom, 1, 1, p, (p.fitAware && inputs.fits) ? undefined : inputs.totals);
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
  if (p.globalDetail && usable(first.zoom) && secondaryPx(first.zoom, p) >= p.detailEnterPx) {return "detail";}
  if (ok("symbol")) {return "symbol";}
  return ok("file") ? "file" : "folder";
}

export type ZoomOutContext = {
  /** The zoom the top layer (Folder) is entered at on the way out. The limit stays at least `minLayerSpan` below it, so the layer keeps a range. */
  entryZoom?: number;
  /** Auto mode with the level following the zoom. False for a pinned layer: the user chose it, so no limit is added. */
  levelFollowsZoom: boolean;
};

/**
 * Zoom-out limit for the drawn level (null = none). Every layer is reachable on the way out (Symbol -> File -> Folder): what a
 * coarser layer aggregates only moves *when* the change happens (aggregationTiming), it never blocks it, and the number of nodes
 * is no reason either (a one-file graph still has its File and Folder layers). The limit applies from the top layer on, the Folder
 * layer: there nothing coarser is left, so it stops at `topFloorShare` of that layout's fit zoom (where the graph is still a graph). Never above the fit zoom, so Fit Graph stays valid; the scene never lets a
 * limit trap a zoom that is already lower (no camera move). A pinned layer has no added limit; Alt zoom has none either (scene).
 */
export function adaptiveZoomOutLimit(applied: SemanticLod | null, fitZoom: number, ctx: ZoomOutContext, p: AdaptiveParams = ADAPTIVE_PARAMS): number | null {
  if (applied === null || !usable(fitZoom) || !ctx.levelFollowsZoom || idx(applied) > 0) {return null;}
  const byFit = fitZoom * p.topFloorShare;
  const byEntry = usable(ctx.entryZoom ?? NaN) ? (ctx.entryZoom as number) / p.minLayerSpan : Infinity;
  return Math.min(fitZoom, Math.max(p.absoluteMinZoom, Math.min(byFit, byEntry)));
}

/** The zoom the layer `level` is left at on the way out (its own readability limit, or the fit-based switch when that is higher). */
export function leaveZoom(level: SemanticLod, inputs: AdaptiveInputs, p: AdaptiveParams): number {
  return Math.max(exitZoom(level, p), switchZoom(level, inputs, p));
}

/** Zoom at which `level` can be entered from the coarser one by readability alone (rails and cap not considered). */
export function readableFromZoom(level: SemanticLod, p: AdaptiveParams = ADAPTIVE_PARAMS, margin = true): number | null {
  for (let z = 0.02; z <= 3; z *= 1.01) {
    if (readable(level, z, margin ? p.labelEnterMargin : 1, margin ? 1.15 : 1, p)) {return +z.toFixed(4);}
  }
  return null;
}

/**
 * The level a code card is drawn by. D2 (visibility mode, `independent`): a Symbol that is shown is a Symbol at every global layer: at File and Folder it follows the Symbol
 * rules (full card, name scale, zoom-based secondary line). Otherwise the global level.
 */
export function cardLevelOf(lod: SemanticLod | null, independent: boolean): SemanticLod | null {
  return independent && (lod === "file" || lod === "folder") ? "symbol" : lod;
}

/** Whether Focus Detail may expand the focused cards: adaptive, at the Symbol layer, or in D2 at any layer (only a shown card has a Detail form). */
export function focusDetailApplies(adaptiveOn: boolean, lod: SemanticLod | null, independent: boolean): boolean {
  return adaptiveOn && (lod === "symbol" || independent);
}

/**
 * The lowest zoom at which the adaptive policy enters `finer` from the coarser layer (the condition `mayEnter` tests, found by scanning upwards from `from`); null when it is not
 * entered below `limit`. Together with `leaveZoom(finer)` (where it is left again on the way out) this is the hysteresis band of the pair of layers: a layer is entered at the
 * upper end and left at the lower end. Scroll-linked Semantic Zoom (scrollZoom.ts) spreads the change of look over this band.
 */
export function enterZoom(finer: SemanticLod, inputs: AdaptiveInputs, p: AdaptiveParams, from = 0.02, limit = 3): number | null {
  for (let z = Math.max(from, 0.02); z <= limit; z *= 1.01) {
    if (mayEnter(finer, z, inputs, p)) {return z;}
  }
  return null;
}
