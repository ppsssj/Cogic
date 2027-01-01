/**
 * Scroll-linked Progressive Semantic Zoom (experiment, adaptive policy, D2 fixed geometry; pure and renderer-free).
 *
 * The change from the File layer to the Symbol layer is not a moment and not a clock: it is a progress `p` in [0, 1] that is a function of the ZOOM alone. At p = 0 the picture is
 * the File layer exactly, at p = 1 the Symbol layer exactly, in between the Symbol cards of a file grow inside the file's box while the file's closed look (its name and summary
 * in the middle) gives way to its open look, and the relations move from the file aggregates to the individual relations. The same zoom gives the same picture whatever happened
 * before and however long the camera rests, and zooming out runs the same progress backwards.
 *
 * The band of zoom over which this happens is the one the adaptive policy already has for the pair of layers (adaptiveBand): from the zoom where Symbol is left on the way out
 * (`leaveZoom`) to the zoom where it is entered on the way in (`enterZoom`). Nothing here changes which layer is applied or the analysis; it only says how far the picture has
 * come. Progress is measured on the logarithm of the zoom (a wheel step is a constant ratio), eased, so it starts and ends gently.
 */
import type { AdaptiveInputs, AdaptiveParams } from "./semanticAdaptive";
import { enterZoom, leaveZoom } from "./semanticAdaptive";

export type ScrollBand = { start: number; end: number };

/**
 * Narrowest band (end / start). The policy's own hysteresis gap (enter at 1.12 x the switch zoom, leave at it) is only about 1.15 wide: one or two wheel steps, too narrow to watch a picture
 * change. The band is widened from its start to this ratio (about an octave: five to seven wheel steps). A parameter of the experiment, not a tuned value.
 */
export const MIN_BAND_RATIO = 2;

const finite = (n: number) => typeof n === "number" && Number.isFinite(n) && n > 0;

/** The File -> Symbol band from the adaptive policy's own thresholds; null when either end is unknown (no scroll-linked picture: the layers change as before). */
export function adaptiveBand(inputs: AdaptiveInputs, p: AdaptiveParams): ScrollBand | null {
  const start = leaveZoom("symbol", inputs, p);
  if (!finite(start)) {return null;}
  const entry = enterZoom("symbol", inputs, p, start);
  if (entry === null || !finite(entry)) {return null;}
  return { start, end: Math.max(entry, start * MIN_BAND_RATIO) };
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Smooth 0 -> 1 with zero slope at both ends (no sudden start or stop of a change). */
export const smoothstep = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/** Which layer the user or the camera holds the picture at, overriding the zoom: a pinned View, an Alt / Ctrl zoom, a framing or a selection hold. */
export type ScrollHold = "none" | "file" | "symbol";

/**
 * The progress at `zoom`: 0 below the band, 1 above it, in between the eased position on the log scale. A hold fixes it (File: 0, Symbol: 1), so a pinned layer, an Alt / Ctrl zoom and
 * a held framing show the layer itself and never an intermediate picture. A missing or unusable band gives the layer the applied level says (`applied`).
 */
export function scrollProgress(zoom: number, band: ScrollBand | null, hold: ScrollHold = "none", applied: "file" | "symbol" = "symbol"): number {
  if (hold === "file") {return 0;}
  if (hold === "symbol") {return 1;}
  if (!band || !finite(zoom) || !finite(band.start) || !finite(band.end) || !(band.end > band.start)) {return applied === "symbol" ? 1 : 0;}
  if (zoom <= band.start) {return 0;}
  if (zoom >= band.end) {return 1;}
  return smoothstep(Math.log(zoom / band.start) / Math.log(band.end / band.start));
}

/** Whether the picture is in between (0 < p < 1): the only state in which anything extra is drawn. */
export const isBlending = (p: number) => p > 0 && p < 1;

/** The Symbol layer's card and the file's boxes at progress `p`: what each part is drawn with. 0 = File picture, 1 = Symbol picture. */
export type Reveal = {
  /** Scale of a card about its own centre (its place and its layout box do not change). */
  cardScale: number;
  cardAlpha: number;
  /** The card's name and icon are shown only when the card is big enough on screen to read them (see nameVisibility). */
  /** The file's closed look (its name and summary in the middle) and its open look (header, body of the Symbol layer). */
  closedAlpha: number;
  openAlpha: number;
  /** Relations: the aggregates of the File layer leave first, the individual relations of the Symbol layer arrive after, so one relation is never drawn twice at once. */
  aggregateEdgeAlpha: number;
  individualEdgeAlpha: number;
};

/** A card's smallest scale while it appears: it starts as a small mark inside the file, not as a point. */
export const CARD_START_SCALE = 0.35;

export function reveal(p: number): Reveal {
  const q = clamp01(p);
  return {
    cardScale: CARD_START_SCALE + (1 - CARD_START_SCALE) * smoothstep(q),
    cardAlpha: smoothstep((q - 0.05) / 0.55),
    closedAlpha: 1 - smoothstep((q - 0.1) / 0.5),
    openAlpha: smoothstep((q - 0.4) / 0.5),
    aggregateEdgeAlpha: 1 - smoothstep(q / 0.45),
    individualEdgeAlpha: smoothstep((q - 0.45) / 0.4),
  };
}

export type Box = { x: number; y: number; w: number; h: number };

/** A card's box at scale `s` about its own centre: the centre stays, so the card never leaves the box it was in (s <= 1) and nothing moves. */
export function scaledCardBox(card: Box, s: number): Box {
  const k = clamp01(s);
  const w = card.w * k, h = card.h * k;
  return { x: card.x + (card.w - w) / 2, y: card.y + (card.h - h) / 2, w, h };
}

export const inside = (inner: Box, outer: Box, eps = 1e-6) => inner.x >= outer.x - eps && inner.y >= outer.y - eps && inner.x + inner.w <= outer.x + outer.w + eps && inner.y + inner.h <= outer.y + outer.h + eps;

/**
 * Whether a card's name and icon are drawn: the card must be readable on screen, and a card too small to read is only a mark (its shape). `cardPx` = the card's on-screen height
 * (layout height x scale x zoom); the name appears over `fadePx` px from `minPx`, so it never pops in.
 */
export function nameVisibility(cardPx: number, minPx = 18, fadePx = 10): number {
  return finite(cardPx) ? clamp01((cardPx - minPx) / fadePx) : 0;
}

/**
 * What the pointer can reach in between: the layer that is nearer. Cards, and the relations between them, are selectable from p = 0.5 on; below it the file and its aggregates are.
 * Selection and Focus are analysis identities and are not changed by the picture; only which of the two sets answers a click is.
 */
export function interactiveLayer(p: number): "file" | "symbol" {
  return p >= 0.5 ? "symbol" : "file";
}

/** A card smaller than this on screen is not offered to the pointer: its file answers instead. */
export const MIN_CARD_HIT_PX = 14;

/** Whether a card answers the pointer at progress `p`: the Symbol layer is the nearer one, the card is drawn strongly enough, and it is big enough on screen to act on. `cardPx` = layout height x scale x zoom. */
export function cardReachable(p: number, layoutHeight: number, zoom: number): boolean {
  if (p >= 1) {return true;}
  const r = reveal(p);
  return interactiveLayer(p) === "symbol" && r.cardAlpha >= 0.5 && layoutHeight * r.cardScale * zoom >= MIN_CARD_HIT_PX;
}

/** The opacity of a relation of either set at progress `p` (an ordinary relation: 1). */
export function relationAlpha(role: "aggregate" | "individual" | undefined, p: number): number {
  if (!role) {return 1;}
  const r = reveal(p);
  return role === "aggregate" ? r.aggregateEdgeAlpha : r.individualEdgeAlpha;
}

/** A relation can be pointed at once it is drawn at least half strongly; which of the two sets that is follows from the progress alone. */
export const relationReachable = (role: "aggregate" | "individual" | undefined, p: number) => relationAlpha(role, p) >= 0.5;
