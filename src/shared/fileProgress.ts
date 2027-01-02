/**
 * The progress a file shows at a frame (pure). The target comes from the zoom and the regional cues (scrollZoom.ts, regionalZoom.ts). Inside one zoom gesture the drawn progress does
 * not go against the gesture: zooming in it does not fall, zooming out it does not rise, whatever the cues do meanwhile (a density change, a re-read footprint, a selection). A new
 * gesture or an explicit change starts from the target (the state is cleared), so the interest is judged again then. It is the drawn state that is ordered by the gesture; the zoom
 * alone does not determine it (the same zoom can show different progress after different paths), which is intended.
 */
export type ZoomDirection = -1 | 0 | 1;

/** The direction of the zoom now, given the previous zoom and direction: unchanged zoom keeps the direction (a pan does not turn it). */
export function zoomDirection(prevZoom: number | null, zoom: number, prevDir: ZoomDirection): ZoomDirection {
  if (prevZoom === null || !(prevZoom > 0) || !(zoom > 0)) {return prevDir;}
  return zoom > prevZoom * (1 + 1e-9) ? 1 : zoom < prevZoom * (1 - 1e-9) ? -1 : prevDir;
}

/** The progress to draw: the target, held back against the gesture's direction. `prev` undefined: nothing drawn yet (the target). */
export function stepProgress(prev: number | undefined, target: number, dir: ZoomDirection): number {
  if (prev === undefined || dir === 0) {return target;}
  return dir > 0 ? Math.max(prev, target) : Math.min(prev, target);
}
