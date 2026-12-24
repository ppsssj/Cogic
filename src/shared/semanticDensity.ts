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
  /** Screen-space label scaling aims at this on-screen name size (an adjustable candidate, not an optimum). */
  scaleTargetPx: number;
  /** Largest label scale per level that its cards can hold (name line plus the freed caption line); Detail names scale like Symbol names. */
  scaleCap: Record<SemanticLod, number>;
  /** The secondary line (Symbol caption, Detail signature) is never scaled: nominal px at zoom 1, and the on-screen
   * size under which it is left out (it is also left out whenever the name is scaled, its room goes to the name). */
  secondaryNominalPx: number;
  secondaryMinPx: number;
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
  scaleCap: { folder: 3, file: 3, symbol: 2, detail: 2 },
  secondaryNominalPx: 11,
  secondaryMinPx: 5,
  labelEnterMargin: 1.1,
  nominalLabelPx: { folder: 14, file: 12, symbol: 13, detail: 13 },
  detailEnterPx: 17.5,
  detailExitPx: 15.5,
  rails: {
    folder: { min: 0.1, max: 0.5 },
    file: { min: 0.15, max: 0.9 },
    symbol: { min: 0.25, max: 2.2 },
    detail: { min: 1.2, max: 2.2 },
  },
  noCoarsenAtZoom: 0.9,
  zoomOutShare: 0.75,
  absoluteMinZoom: 0.1,
};

export type DensityInputs = {
  /** Units of each level that would be in view (see estimateVisible); detail = symbols. */
  visible: Record<SemanticLod, number>;
};

const idx = (l: SemanticLod) => SEMANTIC_LODS.indexOf(l);
const usable = (n: number) => typeof n === "number" && Number.isFinite(n) && n > 0;

/** Predicted number of `level` units in view. */
export function predictedVisible(level: SemanticLod, inputs: DensityInputs): number {
  return inputs.visible[level];
}

/** The nominal on-screen name size (no scaling). */
export function labelPx(level: SemanticLod, zoom: number, p: DensityParams = DENSITY_PARAMS): number {
  return p.nominalLabelPx[level] * zoom;
}

/** What a name can reach after screen-space scaling: raised toward the target by at most the level's cap. Readability
 * is judged on this, not on the nominal size, so a level stays readable further out exactly as far as its cards can
 * hold the enlarged name. */
export function achievedLabelPx(level: SemanticLod, zoom: number, p: DensityParams = DENSITY_PARAMS): number {
  const px = labelPx(level, zoom, p);
  return Math.min(Math.max(px, p.scaleTargetPx), px * p.scaleCap[level]);
}

/** The secondary line's on-screen size (Symbol caption, Detail signature); never scaled. */
export function secondaryPx(zoom: number, p: DensityParams = DENSITY_PARAMS): number {
  return p.secondaryNominalPx * zoom;
}

/** Whether the secondary line is drawn: not when its size is under the minimum, nor when the name is scaled. */
export function secondaryVisible(zoom: number, nameScale: number, p: DensityParams = DENSITY_PARAMS): boolean {
  return nameScale <= 1 && secondaryPx(zoom, p) >= p.secondaryMinPx;
}

/** Rails must leave every pair of neighbouring levels an overlap, or a level could be forced out as it is entered. */
export function validDensityParams(p: DensityParams): boolean {
  for (let i = 1; i < SEMANTIC_LODS.length; i++) {
    const coarse = p.rails[SEMANTIC_LODS[i - 1]], fine = p.rails[SEMANTIC_LODS[i]];
    if (!(fine.min < coarse.max) || !(coarse.min < coarse.max) || !(fine.min < fine.max)) {return false;}
  }
  return p.enterRatio < p.exitRatio && p.budget > 0 && SEMANTIC_LODS.every((l) => p.scaleCap[l] >= 1);
}

/** Whether `finer` may be entered at `zoom` (enter rule, with margins). */
function mayEnter(finer: SemanticLod, zoom: number, inputs: DensityInputs, p: DensityParams): boolean {
  if (zoom < p.rails[finer].min) {return false;}
  if (finer === "detail") {return secondaryPx(zoom, p) >= p.detailEnterPx;}
  return achievedLabelPx(finer, zoom, p) >= p.minLabelPx[finer] * p.labelEnterMargin
    && predictedVisible(finer, inputs) <= p.budget * p.enterRatio;
}

/**
 * Whether `level` must be left for a coarser one at `zoom` (exit rule). The density part is not applied above the
 * coarser level's rail maximum: there the rail is what put us here, and leaving again would be the back-and-forth
 * between a forced change and a density change.
 */
function mustLeave(level: SemanticLod, zoom: number, inputs: DensityInputs, p: DensityParams): boolean {
  if (zoom < p.rails[level].min) {return true;}
  if (level === "detail") {return secondaryPx(zoom, p) < p.detailExitPx;}
  if (achievedLabelPx(level, zoom, p) < p.minLabelPx[level]) {return true;}
  const coarser = SEMANTIC_LODS[SEMANTIC_LODS.indexOf(level) - 1];
  return zoom < p.noCoarsenAtZoom && zoom <= p.rails[coarser].max && predictedVisible(level, inputs) > p.budget * p.exitRatio;
}

/**
 * The level for `zoom` given the current one. Without a usable zoom the current level (or Symbol) stands. May cross
 * several levels in one call. Each state is visited once; should the rules ever disagree (they do not for valid
 * parameters, see validDensityParams) the coarser state of the cycle is returned, whatever the iteration count.
 */
export function nextDensityLod(current: SemanticLod | null, zoom: number, inputs: DensityInputs, p: DensityParams = DENSITY_PARAMS): SemanticLod {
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
      const forced = zoom > p.rails[level].max && (finer === "detail" ? secondaryPx(zoom, p) >= p.detailExitPx : achievedLabelPx(finer, zoom, p) >= p.minLabelPx[finer]);
      if (forced || mayEnter(finer, zoom, inputs, p)) {i++; continue;}
    }
    return SEMANTIC_LODS[i];
  }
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
    return !usable(m.zoom) || (achievedLabelPx(level, m.zoom, p) >= p.minLabelPx[level] && m.units <= p.budget * p.exitRatio);
  };
  let level: SemanticLod = "symbol";
  const first = measure("symbol");
  if (usable(first.zoom) && secondaryPx(first.zoom, p) >= p.detailEnterPx) {return "detail";}
  if (readableAndLight("symbol")) {return "symbol";}
  level = "file";
  if (readableAndLight("file")) {return level;}
  return "folder";
}

/**
 * Zoom-out limit for the drawn level (null = none). Zooming out is useful while it shows more of the graph or lets a
 * coarser level merge units. It stops, near `zoomOutShare` of the zoom that fits the whole drawn layout, when the whole
 * graph is already in view and no coarser level would have fewer units (the folder level, one file or one folder,
 * a Symbol view whose files all hold one symbol): nothing more to show, and names would only shrink. Never above the
 * fit zoom, so Fit Graph stays valid. `totals` are the units per level of the whole graph.
 */
export function zoomOutLimit(applied: SemanticLod | null, fitZoom: number, totals?: Record<SemanticLod, number>, p: DensityParams = DENSITY_PARAMS): number | null {
  if (applied === null || !usable(fitZoom)) {return null;}
  if (applied !== "folder") {
    if (!totals) {return null;}
    const own = totals[applied];
    const merges = SEMANTIC_LODS.slice(0, idx(applied)).some((l) => totals[l] < own);
    if (merges) {return null;}
  }
  return Math.min(fitZoom, Math.max(p.absoluteMinZoom, fitZoom * p.zoomOutShare));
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

/** The label scale a level wants at `zoom` before the node box is considered: names of folders, files, symbols
 * (and Detail names, whose signature is separate and never scaled). */
export function wantedLabelScale(level: SemanticLod | null, zoom: number, p: DensityParams = DENSITY_PARAMS): number {
  if (level === null || !usable(zoom)) {return 1;}
  const wanted = Math.min(p.scaleCap[level], p.scaleTargetPx / labelPx(level, zoom, p));
  return quantizeLabelScale(wanted);
}

// ---------- what is in view, without a new layout ----------

export type DensityBox = { id: string; parent: string | null; x: number; y: number; w: number; h: number; kind: string };

/** The graph's own structure, indexed once per graph: symbols per file, files and symbols per folder, folder of a file. */
export type DensityIndex = {
  totals: Record<SemanticLod, number>;
  fileSymbols: Map<string, number>;
  fileOfCode: Map<string, string>;
  fileDir: Map<string, string>;
  folderCounts: Map<string, { files: number; symbols: number }>;
};

export type DensityGraphNode = { id: string; kind: string; file: string };

const dirOf = (file: string) => file.replace(/\\/g, "/").replace(/\/[^/]*$/, "");

/**
 * One index per graph object, kept until the graph changes. The first call always builds, whatever `graph` is — a
 * missing graph (null/undefined, before the first one arrives) gets the empty index, not an uninitialised cache.
 */
export function createDensityIndexCache(): (graph: { nodes: readonly DensityGraphNode[] } | null | undefined) => DensityIndex {
  let kept: { graph: unknown; index: DensityIndex } | null = null;
  return (graph) => {
    if (kept === null || kept.graph !== graph) {kept = { graph, index: buildDensityIndex(graph?.nodes ?? []) };}
    return kept.index;
  };
}

export function buildDensityIndex(nodes: readonly DensityGraphNode[]): DensityIndex {
  const fileId = new Map<string, string>();
  for (const n of nodes) {if (n.kind === "file" && !fileId.has(n.file)) {fileId.set(n.file, n.id);}}
  const fileSymbols = new Map<string, number>(), fileOfCode = new Map<string, string>(), fileDir = new Map<string, string>();
  const folderCounts = new Map<string, { files: number; symbols: number }>();
  const bump = (dir: string, files: number, symbols: number) => {
    for (let d = dir; ; d = d.includes("/") ? d.slice(0, d.lastIndexOf("/")) : "") {
      const c = folderCounts.get(d) ?? { files: 0, symbols: 0 };
      c.files += files; c.symbols += symbols; folderCounts.set(d, c);
      if (d === "") {break;}
    }
  };
  for (const n of nodes) {
    if (n.kind === "file") {fileDir.set(n.id, dirOf(n.file));}
  }
  let symbols = 0;
  for (const n of nodes) {
    if (n.kind === "external") {continue;}
    if (n.kind === "file") {bump(fileDir.get(n.id) ?? "", 1, 0); continue;}
    symbols++;
    const f = fileId.get(n.file);
    if (!f) {continue;}
    fileOfCode.set(n.id, f);
    fileSymbols.set(f, (fileSymbols.get(f) ?? 0) + 1);
    bump(fileDir.get(f) ?? dirOf(n.file), 0, 1);
  }
  const dirs = new Set(fileDir.values());
  return {
    totals: { folder: Math.max(1, dirs.size), file: Math.max(1, fileId.size), symbol: Math.max(1, symbols), detail: Math.max(1, symbols) },
    fileSymbols, fileOfCode, fileDir, folderCounts,
  };
}

/**
 * Units of every level that would be in view, from the boxes of the layout that is drawn (no new layout, one pass over
 * the boxes): a box that has no child box is a unit of the drawn level (a code card, a collapsed file, a collapsed
 * folder) and brings what it holds from the index (a collapsed file its symbols, a collapsed folder its files and
 * symbols); a card brings its file, a file its folder. Containers (expanded files and folders) only hold boxes.
 *
 * Limits: a box counts when any part of it is in view (an overestimate at the edges, which only makes the view
 * coarser and never below `noCoarsenAtZoom`); what a collapsed box holds is counted whole although only part of
 * it will be in view once opened; units outside the drawn layout (nothing drawn there) are not seen.
 */
export function estimateVisible(
  boxes: Iterable<DensityBox>,
  camera: { x: number; y: number; zoom: number },
  pane: { width: number; height: number },
  index: DensityIndex,
): DensityInputs {
  const left = -camera.x / camera.zoom, top = -camera.y / camera.zoom;
  const right = left + pane.width / camera.zoom, bottom = top + pane.height / camera.zoom;
  const list = [...boxes];
  const parents = new Set<string>();
  for (const b of list) {if (b.parent) {parents.add(b.parent);}}
  const files = new Set<string>(), dirs = new Set<string>();
  let symbols = 0, extraFiles = 0, foldersLeaf = 0;
  for (const b of list) {
    if (parents.has(b.id)) {continue;}
    if (!(b.x < right && b.x + b.w > left && b.y < bottom && b.y + b.h > top)) {continue;}
    if (b.kind === "code") {
      symbols++;
      const f = index.fileOfCode.get(b.id);
      if (f) {files.add(f);}
    } else if (b.kind === "fileGroup") {
      files.add(b.id);
      symbols += index.fileSymbols.get(b.id) ?? 0;
    } else if (b.kind === "folderGroup") {
      foldersLeaf++;
      const key = b.id.replace(/^folder:/, "");
      const c = index.folderCounts.get(key === "." ? "" : key);
      if (c) {extraFiles += c.files; symbols += c.symbols;}
    }
  }
  for (const f of files) {const d = index.fileDir.get(f); if (d !== undefined) {dirs.add(d);}}
  const filesN = files.size + extraFiles, foldersN = dirs.size + foldersLeaf;
  return { visible: { folder: Math.max(1, foldersN), file: Math.max(1, filesN), symbol: symbols, detail: symbols } };
}
