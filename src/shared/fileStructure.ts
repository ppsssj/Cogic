/**
 * Structure of a big file, shown before its names can be read (adaptive + D2 + WebGL scroll-linked picture; pure).
 *
 * The global band (scrollZoom.ts) follows the whole project; a file that fills the pane asks for its inside on its own: its whole box against the pane (pan-invariant), while its cards are
 * big enough to be outlined. That gives a PROGRESS in the same scale the picture already uses (`structureProgress`, capped low: faint, smaller cards; names follow the existing
 * readability rule (`nameVisibility` by the card's px), so structure and readability are decided apart). The drawn progress of a file is max(band progress, structure progress).
 *
 * Keeping it while zooming out: a file that is the subject of a zoom-out gesture (the gesture began over it) and is already shown keeps its structure down to half of the usual share;
 * every file releases at 0.7 of where it started. Nothing here reads the pointer between wheel events (no hover / pan dependence) or infers more than "where the zoom-out began".
 */
export type StructureFile = { id: string; x: number; y: number; w: number; h: number };
export type StructureParams = { max: number; s0: number; s1: number; markMin: number; cardH: number; favourS0: number; favourS1: number; release: number };
/** V7 candidate B values (structure share 10% .. 30%, cap 0.4, outline from 4 px, favoured file at half / 0.6, release at 0.7). */
export const DEFAULT_STRUCTURE: StructureParams = { max: 0.4, s0: 0.1, s1: 0.3, markMin: 4, cardH: 64, favourS0: 0.5, favourS1: 0.6, release: 0.7 };

export type StructureState = { on: Set<string>; favour: string | null };
export const newStructureState = (): StructureState => ({ on: new Set(), favour: null });

const STRUCTURE_EPS = 0.02;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/** The share of the pane the file's whole box covers at this zoom. */
export function fileShare(w: number, h: number, zoom: number, paneW: number, paneH: number): number {
  return paneW > 0 && paneH > 0 && zoom > 0 ? (w * zoom * h * zoom) / (paneW * paneH) : 0;
}

/** The structure progress of one file: 0 .. params.max. `on`: it was already showing structure (release later); `favoured`: the subject of the zoom-out gesture. */
export function structureProgress(f: StructureFile, zoom: number, pane: { w: number; h: number }, on: boolean, favoured: boolean, p: StructureParams = DEFAULT_STRUCTURE): number {
  const lo = (favoured ? p.favourS0 : 1) * p.s0, hi = Math.max((favoured ? p.favourS1 : 1) * p.s1, lo + 0.02);
  const s0 = on ? lo * p.release : lo;
  const share = fileShare(f.w, f.h, zoom, pane.w, pane.h), mark = p.cardH * zoom;
  return p.max * smooth((share - s0) / (Math.max(hi, s0 + 0.02) - s0)) * smooth((mark - 0.5 * p.markMin) / (0.5 * p.markMin));
}

/** One evaluation: the structure progress of every file that has some (the map), and the files' on / off memory moved on. Idempotent at one zoom. */
export function evaluateStructure(files: readonly StructureFile[], zoom: number, pane: { w: number; h: number }, state: StructureState, p: StructureParams = DEFAULT_STRUCTURE): Map<string, number> {
  const out = new Map<string, number>();
  for (const f of files) {
    const v = structureProgress(f, zoom, pane, state.on.has(f.id), state.favour === f.id, p);
    // one threshold for the memory and the result (a tail under it is not drawn), so an evaluation is idempotent at one zoom
    if (v > STRUCTURE_EPS) {state.on.add(f.id); out.set(f.id, v);} else {state.on.delete(f.id);}
  }
  return out;
}

/** Some file asks for Symbol data by its own size: the layer's data is prepared for it (the drawing of the rest is unchanged: a file without progress keeps its closed look). */
export const structureWanted = (map: ReadonlyMap<string, number>) => map.size > 0;

/**
 * A wheel gesture began: a zoom-out one favours the file under the pointer when that file is already shown (`shown`: its drawn progress is above 0.05); a zoom-in one, or a
 * zoom-out over something else, favours none. A gesture's start is the only place this is set (no hover, no pan).
 */
export function gestureFavour(state: StructureState, files: readonly StructureFile[], world: { x: number; y: number }, zoomingOut: boolean, shown: (id: string) => number): void {
  if (!zoomingOut) {state.favour = null; return;}
  const f = files.find((g) => world.x >= g.x && world.x <= g.x + g.w && world.y >= g.y && world.y <= g.y + g.h);
  state.favour = f && shown(f.id) > 0.05 ? f.id : null;
}

/**
 * The layer the scroll-linked picture prepares data for (the canvas's decision, pure): the policy's own level `base`, the band's earliest start, and whether a file asks for structure by
 * its size. Symbol data is prepared from the band's earliest start, or at any zoom above the outline limit while a file asks for structure (a folder-level `base` too: the file is in view by
 * its size; its folder was shown by the regional Folder -> File rule or is shown by the Symbol layer). Detail stays as decided.
 */
export function scrollLinkedLod(a: {
  base: "folder" | "file" | "symbol" | "detail";
  current: "folder" | "file" | "symbol" | "detail" | null;
  zoom: number;
  band: { start: number } | null;
  /** 1 - earlier when the regional policy is on, else 1. */
  earliestFactor: number;
  wantsStructure: boolean;
}): "folder" | "file" | "symbol" | "detail" {
  const { base, current, zoom, band, earliestFactor, wantsStructure } = a;
  if (base === "detail") {return base;}
  if (base === "folder") {return wantsStructure ? "symbol" : base;}
  if (!band) {return wantsStructure ? "symbol" : base;}
  const earliest = band.start * earliestFactor;
  return wantsStructure || zoom >= earliest * (current === "symbol" ? 0.97 : 1) ? "symbol" : "file";
}
