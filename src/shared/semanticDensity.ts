/**
 * Density-aware Semantic Zoom decision (post-study B2). Pure and shared by both renderers. It decides the same level
 * as the fixed thresholds do in the common case, but from what is on screen: how many units of a level are in view
 * (a budget), whether their labels are readable, and per-level zoom rails. Every number is a parameter: the budget of
 * 30 is an adjustable starting value, not a tuned optimum.
 *
 * It only replaces the level decision. Holds (Alt zoom, framing, selection lock, manual level) and the "a zoom step
 * never goes against its direction, a pan changes nothing" guard stay in createSemanticZoom.
 */
import { SEMANTIC_LODS, type SemanticLod } from "./semanticZoom";

export type DensityParams = {
  /** Most units of a level that should be on screen at once (starting value). */
  budget: number;
  /** Go finer only when the target's predicted count <= budget x enterRatio; go coarser when the count > budget x exitRatio. */
  enterRatio: number;
  exitRatio: number;
  /** On-screen px a node name must reach to count as readable, and the nominal (zoom 1) name size per level. */
  minLabelPx: Record<SemanticLod, number>;
  /** Screen-space label scaling aims at this on-screen name size. */
  scaleTargetPx: number;
  labelEnterMargin: number;
  nominalLabelPx: Record<SemanticLod, number>;
  /** Symbol <-> Detail: the secondary line (nominal px at zoom 1) must reach these on-screen sizes. */
  detailEnterPx: number;
  detailExitPx: number;
  /** Zoom rails per level: below `min` the level is left for a coarser one, above `max` for a finer one. */
  rails: Record<SemanticLod, { min: number; max: number }>;
  /** At or above this zoom density alone never coarsens the view. */
  noCoarsenAtZoom: number;
  /** Folder level only: zoom-out stops at this share of the zoom that fits the folder layout. */
  zoomOutShare: number;
  absoluteMinZoom: number;
};

export const DENSITY_PARAMS: DensityParams = {
  budget: 30,
  enterRatio: 0.8,
  exitRatio: 1.2,
  // File cards are told apart by shape at a smaller name size (3.1 px was the fixed policy's file/folder boundary).
  minLabelPx: { folder: 0, file: 3.1, symbol: 6.5, detail: 0 },
  scaleTargetPx: 7,
  labelEnterMargin: 1.1,
  nominalLabelPx: { folder: 14, file: 12, symbol: 13, detail: 11 },
  detailEnterPx: 17.5,
  detailExitPx: 15.5,
  rails: {
    folder: { min: 0.1, max: 0.5 },
    file: { min: 0.15, max: 0.9 },
    symbol: { min: 0.3, max: 2.2 },
    detail: { min: 1.2, max: 2.2 },
  },
  noCoarsenAtZoom: 0.9,
  zoomOutShare: 0.75,
  absoluteMinZoom: 0.1,
};

export type DensityInputs = {
  /** Units per level in the whole graph (folders, files, symbols; detail = symbols). */
  totals: Record<SemanticLod, number>;
  /** Share (0..1] of the drawn level's boxes that intersect the viewport. */
  visibleFraction: number;
};

const idx = (l: SemanticLod) => SEMANTIC_LODS.indexOf(l);
const usable = (n: number) => typeof n === "number" && Number.isFinite(n) && n > 0;

/** Predicted number of `level` units in view. */
export function predictedVisible(level: SemanticLod, inputs: DensityInputs): number {
  const f = Math.min(1, Math.max(0, inputs.visibleFraction));
  return inputs.totals[level] * f;
}

export function labelPx(level: SemanticLod, zoom: number, p: DensityParams = DENSITY_PARAMS): number {
  return p.nominalLabelPx[level] * zoom;
}

/** Whether `finer` may be entered at `zoom` (enter rule, with margins). */
function mayEnter(finer: SemanticLod, zoom: number, inputs: DensityInputs, p: DensityParams): boolean {
  if (zoom < p.rails[finer].min) {return false;}
  if (finer === "detail") {return labelPx("detail", zoom, p) >= p.detailEnterPx;}
  return labelPx(finer, zoom, p) >= p.minLabelPx[finer] * p.labelEnterMargin
    && predictedVisible(finer, inputs) <= p.budget * p.enterRatio;
}

/** Whether `level` must be left for a coarser one at `zoom` (exit rule). */
function mustLeave(level: SemanticLod, zoom: number, inputs: DensityInputs, p: DensityParams): boolean {
  if (zoom < p.rails[level].min) {return true;}
  if (level === "detail") {return labelPx("detail", zoom, p) < p.detailExitPx;}
  if (labelPx(level, zoom, p) < p.minLabelPx[level]) {return true;}
  return zoom < p.noCoarsenAtZoom && predictedVisible(level, inputs) > p.budget * p.exitRatio;
}

/**
 * The level for `zoom` given the current one. Without a usable zoom the current level (or Symbol) stands. May cross
 * several levels in one call; the loop ends because a level is entered only when it would not be left at once.
 */
export function nextDensityLod(current: SemanticLod | null, zoom: number, inputs: DensityInputs, p: DensityParams = DENSITY_PARAMS): SemanticLod {
  if (!usable(zoom)) {return current ?? "symbol";}
  let i = idx(current ?? "symbol");
  for (let guard = 0; guard < 8; guard++) {
    const level = SEMANTIC_LODS[i];
    if (i > 0 && mustLeave(level, zoom, inputs, p)) {i--; continue;}
    if (i < SEMANTIC_LODS.length - 1) {
      const finer = SEMANTIC_LODS[i + 1];
      if ((zoom > p.rails[level].max && labelPx(finer, zoom, p) >= p.minLabelPx[finer]) || mayEnter(finer, zoom, inputs, p)) {i++; continue;}
    }
    break;
  }
  return SEMANTIC_LODS[i];
}

/**
 * Fit Graph: the level a framing settles on. `measure(level)` is that level's own layout fitted to the pane: its fit
 * zoom and unit count (everything is in view while framing). Starts at Symbol and steps like the fixed policy:
 * Symbol -> File -> Folder when the whole graph cannot be read or exceeds the budget there; Symbol -> Detail when it
 * fits large enough.
 */
export function framingLevelDensity(measure: (level: SemanticLod) => { zoom: number; units: number }, p: DensityParams = DENSITY_PARAMS): SemanticLod {
  const readableAndLight = (level: SemanticLod) => {
    const m = measure(level);
    return !usable(m.zoom) || (labelPx(level, m.zoom, p) >= p.minLabelPx[level] && m.units <= p.budget * p.exitRatio);
  };
  let level: SemanticLod = "symbol";
  const first = measure("symbol");
  if (usable(first.zoom) && labelPx("detail", first.zoom, p) >= p.detailEnterPx) {return "detail";}
  if (readableAndLight("symbol")) {return "symbol";}
  level = "file";
  if (readableAndLight("file")) {return level;}
  return "folder";
}

/** Zoom-out limit while the folder level is drawn (null otherwise): the view may not shrink far past the zoom that
 * fits the folder layout, where nothing further can be merged or read. Never above the fit zoom (Fit Graph stays valid). */
export function zoomOutLimit(applied: SemanticLod | null, folderFitZoom: number, p: DensityParams = DENSITY_PARAMS): number | null {
  if (applied !== "folder" || !usable(folderFitZoom)) {return null;}
  return Math.min(folderFitZoom, Math.max(p.absoluteMinZoom, folderFitZoom * p.zoomOutShare));
}

/**
 * Screen-space label scale (>= 1): enlarges a name so its on-screen size reaches the minimum, capped at `maxScale` and
 * at what fits the node box (`boxW` x `boxH` in world units, `textW` the name's world width at scale 1, `lineH` its
 * line height). Never below 1 (a readable name is not shrunk) and never beyond the box.
 */
export function labelScale(level: SemanticLod, zoom: number, textW: number, boxW: number, lineH: number, boxH: number, p: DensityParams = DENSITY_PARAMS, maxScale = 3): number {
  if (!usable(zoom) || !usable(textW) || !usable(boxW) || !usable(lineH) || !usable(boxH)) {return 1;}
  const wanted = p.scaleTargetPx / labelPx(level, zoom, p);
  if (wanted <= 1) {return 1;}
  const fit = Math.min((boxW * 0.92) / textW, boxH / lineH);
  return Math.max(1, Math.min(wanted, maxScale, fit));
}

/** Shortens `text` with an ellipsis so `measure(result) <= maxWidth`; `measure` is the renderer's own text width. */
export function fitLabelText(text: string, maxWidth: number, measure: (s: string) => number): string {
  if (!(maxWidth > 0)) {return "";}
  if (measure(text) <= maxWidth) {return text;}
  const ell = "…";
  let lo = 0, hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (measure(text.slice(0, mid) + ell) <= maxWidth) {lo = mid;} else {hi = mid - 1;}
  }
  return lo === 0 ? (measure(ell) <= maxWidth ? ell : "") : text.slice(0, lo) + ell;
}

/** Label scales actually drawn: a few steps, so a continuous zoom repaints a card texture a handful of times, not per frame. */
export const LABEL_SCALE_STEPS: readonly number[] = [1, 1.25, 1.5, 2, 2.5, 3];

/** The largest step not above `wanted` (1 when nothing is wanted or the value is unusable). */
export function quantizeLabelScale(wanted: number): number {
  if (!usable(wanted)) {return 1;}
  let step = 1;
  for (const s of LABEL_SCALE_STEPS) {if (s <= wanted + 1e-9) {step = s;}}
  return step;
}

/** The label scale a level wants at `zoom` before the node box is considered. */
export function wantedLabelScale(level: SemanticLod | null, zoom: number, p: DensityParams = DENSITY_PARAMS): number {
  if (level !== "file" && level !== "folder") {return 1;}
  return usable(zoom) ? quantizeLabelScale(p.scaleTargetPx / labelPx(level, zoom, p)) : 1;
}
