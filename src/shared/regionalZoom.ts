/**
 * Regional (interest-aware) reveal for the scroll-linked File -> Symbol picture (adaptive + D2, experiment; pure and renderer-free).
 *
 * The global policy says HOW MUCH detail the picture has (the band of zoom over which Symbol comes in, scrollZoom.ts). This module says WHERE it comes in first: every file gets
 * its own start of that band, shifted by how much the user's attention is on it. Interest files start earlier, the rest later; a file is never pushed past what the global band
 * allows a fully uninterested file, and with no usable cue nothing moves (the global behaviour).
 *
 * Cues, strongest first, all of them either explicit or pan-invariant (a pan, a hover or a repeated wheel event never changes a file's progress):
 *  1. explicit: the files of the selected / focused nodes and of the selected relation (the canvas reads them; this module never changes them),
 *  2. the anchor of the last zoom-in gesture (the world point under the pointer when that gesture began), kept while zooming out,
 *  3. the file's footprint on screen (its box against the pane, whatever part of it is in view) while its cards are close to readable.
 * The strength of the regional effect follows the information around the interest (how many files lie near it), not the size of the whole graph: a handful of files behave as the
 * global picture does.
 */
export type RegionalParams = {
  /** How much earlier a file of full interest starts (share of its start zoom). */
  earlier: number;
  /** How much later a file of no interest starts. */
  later: number;
  /** Radius of the interest around the anchor, in file pitches. */
  sigma: number;
  interest: boolean;
  occupancy: boolean;
  /** On-screen card height (px) at which a card counts as readable. */
  readPx: number;
};

export const DEFAULT_REGIONAL: RegionalParams = { earlier: 0.35, later: 0.15, sigma: 1.2, interest: true, occupancy: true, readPx: 22 };

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const finite = (n: number) => typeof n === "number" && Number.isFinite(n);

export type Interest = {
  /** Files the user made the subject explicitly (selection, Focus, selected relation): full interest. */
  explicit: ReadonlySet<string>;
  /** World point of the last zoom-in gesture's start, or null. */
  anchor: { x: number; y: number } | null;
  /** Typical distance between neighbouring files (world px). */
  pitch: number;
};

/** 0..1 interest of a file: explicit 1; else a Gaussian around the anchor (radius sigma pitches), weaker for a file the anchor is not inside. */
export function interestOf(file: { id: string; cx: number; cy: number; x: number; y: number; w: number; h: number }, it: Interest, sigma: number): number {
  if (it.explicit.size) {
    if (it.explicit.has(file.id)) {return 1;}
    const near = it.anchor ? gauss(file.cx - it.anchor.x, file.cy - it.anchor.y, sigma * it.pitch * 0.85) : 0;
    return near * 0.25;
  }
  if (!it.anchor) {return 0;}
  const inside = it.anchor.x >= file.x && it.anchor.x <= file.x + file.w && it.anchor.y >= file.y && it.anchor.y <= file.y + file.h;
  const g = gauss(file.cx - it.anchor.x, file.cy - it.anchor.y, sigma * it.pitch * 0.85);
  return inside ? Math.max(g, 0.9) : g * 0.6;
}
const gauss = (dx: number, dy: number, s: number) => (s > 0 ? Math.exp(-0.5 * (Math.hypot(dx, dy) / s) ** 2) : 0);

/**
 * The footprint cue: the share of the pane the file's box covers at this zoom (its whole box, not the part in view: a pan does not change it), counted only as far as the cards are
 * close to readable (no point opening a big file whose cards are 5 px). Pan-invariant, monotone in the zoom.
 */
export function occupancyScore(fileW: number, fileH: number, zoom: number, paneW: number, paneH: number, cardHeight: number, readPx: number): number {
  if (!(paneW > 0 && paneH > 0 && zoom > 0 && readPx > 0)) {return 0;}
  const share = (fileW * zoom * fileH * zoom) / (paneW * paneH);
  const readable = smooth((cardHeight * zoom - 0.55 * readPx) / (0.45 * readPx));
  return smooth((share - 0.015) / 0.165) * readable;
}

/** How far the regional effect goes: 0 with few files around the interest (global behaviour), 1 with many. `near` = files within about two pitches of the interest. */
export function densityGate(near: number): number {
  return finite(near) ? smooth((near - 3) / 6) : 0;
}

/**
 * The gate with the clarity of the cue: a clear subject (explicit selection / relation: 1; the zoom-in anchor inside a file: at least 0.7) keeps the effect with few files around; an unclear one
 * (an anchor in a gap, the footprint alone) still needs the density.
 */
export function effectGate(near: number, explicit: boolean, anchorInFile: boolean): number {
  const d = densityGate(near);
  return explicit ? 1 : anchorInFile ? Math.max(d, 0.7) : d;
}

/** A card of interest is drawn up to this much larger about its own centre (inside the cell the layout keeps for it; its place, box and edge anchors do not change). */
export const MAX_READ_BOOST = 1.25;

/** The optical boost of a card of height `cardH` (world px) at `zoom`: what brings it to `targetPx` on screen, 1..MAX_READ_BOOST; 1 once it is big enough by itself. */
export function readableBoost(zoom: number, cardH: number, targetPx: number): number {
  if (!(zoom > 0 && cardH > 0 && targetPx > 0)) {return 1;}
  return Math.min(MAX_READ_BOOST, Math.max(1, targetPx / (cardH * zoom)));
}

/**
 * The band of a file that starts earlier (m < 1). It never opens before its card would be close to readable on screen (no small mark for long) and never later than the global band;
 * it keeps at least a third of the global band's width so the reveal stays gradual. m >= 1: the shifted global band.
 */
export function regionalBand(band: { start: number; end: number }, m: number, o: { cardH: number; nameMinPx: number }): { start: number; end: number } {
  if (!(m < 1)) {return { start: band.start * m, end: band.end * m };}
  const floor = (0.7 * o.nameMinPx) / (o.cardH * MAX_READ_BOOST);
  const start = Math.min(band.start, Math.max(band.start * m, floor));
  const end = Math.min(band.end, Math.max(band.end * m, start + (band.end - band.start) * 0.35));
  return { start, end };
}

/** How sure the cue is: explicit 1, an anchor inside a file 0.85, an anchor in a gap 0.7, none 0. */
export function confidenceOf(explicit: boolean, hasAnchor: boolean, anchorInFile: boolean): number {
  return explicit ? 1 : !hasAnchor ? 0 : anchorInFile ? 0.85 : 0.7;
}

/**
 * The factor on a file's band start: < 1 earlier, > 1 later. `w` the file's weight (interest / footprint, 0..1), `gate` the density gate, `conf` the confidence of the cue. With no
 * cue (conf 0) or no density (gate 0) the factor is 1 for every file.
 */
export function startMultiplier(w: number, gate: number, conf: number, p: Pick<RegionalParams, "earlier" | "later">, defer = 1): number {
  const k = clamp01(gate) * clamp01(conf);
  if (!(k > 0)) {return 1;}
  const ww = clamp01(w);
  return (1 - k * p.earlier * ww) * (1 + k * p.later * clamp01(defer) * (1 - ww));
}
