/**
 * What a relation is drawn as while the File picture becomes the Symbol picture (pure). Two questions stay apart:
 *  - DATA: are the File layer's aggregate relations prepared? A function of the zoom and the band only (never of the drawn progress, so handing the data over does not feed back).
 *  - DRAWING: how strong is each relation? By the progress of the files at its two ends, the less advanced one: a relation between an open and a closed file stays the aggregate
 *    until both are open; an end that is no file group (an external node) does not hold it back. Never by a global maximum or mean.
 */
import { relationAlpha } from "./scrollZoom";

/** The aggregates are prepared while any file can still be before its end of the band: up to the latest end (a file the regional policy defers ends at band.end * (1 + later)). */
export function aggregatesNeeded(zoom: number, band: { start: number; end: number } | null, later: number, margin = 1.02): boolean {
  if (!band || !(zoom > 0)) {return false;}
  return zoom < band.end * (1 + Math.max(0, later)) * margin;
}

/** The progress that decides a relation: the least advanced end; null when no end is a file group. */
export function relationProgress(ends: ReadonlyArray<number | undefined>): number | null {
  let min: number | null = null;
  for (const p of ends) {if (p !== undefined && (min === null || p < min)) {min = p;}}
  return min;
}

/** The opacity of a relation of either set. No known end (or an ordinary relation): 1. */
export function relationPresentation(role: "aggregate" | "individual" | undefined, ends: ReadonlyArray<number | undefined>): number {
  if (!role) {return 1;}
  const p = relationProgress(ends);
  return p === null ? (role === "individual" ? 1 : 0) : relationAlpha(role, p);
}
