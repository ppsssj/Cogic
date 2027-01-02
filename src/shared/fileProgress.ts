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

/** What the scene keeps between frames for the progress (one object, owned by the scene; `p` is the map the drawing reads). */
export type ProgressState = { p: Map<string, number>; dir: ZoomDirection; zoom: number | null; holdKey: string };
export const newProgressState = (p: Map<string, number> = new Map()): ProgressState => ({ p, dir: 0, zoom: null, holdKey: "" });

/**
 * One frame of file progress. `files`: the file groups of the nodes about to be drawn (a data change is seen here: files that are gone are forgotten, new ones start at their target, the
 * rest keep their state, so a restyle or a replaced projection does not restart a gesture). `holdKey` names the holds in force (a pinned View, Alt / Ctrl zoom, the selection lock): when it
 * changes the state is cleared, because a held progress (1) must not outlast the hold against a zoom-in. `force` overrides after the guard (the selection lock). Returns whether any
 * drawn progress changed.
 */
export function advanceProgress(
  s: ProgressState,
  input: { zoom: number; holdKey: string; files: readonly string[]; target: (id: string) => number; force?: (id: string) => number | undefined },
): boolean {
  let changed = false;
  if (input.holdKey !== s.holdKey) {s.holdKey = input.holdKey; if (s.p.size) {s.p.clear(); changed = true;}}
  s.dir = zoomDirection(s.zoom, input.zoom, s.dir);
  s.zoom = input.zoom;
  const ids = new Set(input.files);
  for (const id of [...s.p.keys()]) {if (!ids.has(id)) {s.p.delete(id); changed = true;}}
  for (const id of input.files) {
    let p = stepProgress(s.p.get(id), input.target(id), s.dir);
    const f = input.force?.(id);
    if (f !== undefined) {p = f;}
    if (s.p.get(id) !== p) {s.p.set(id, p); changed = true;}
  }
  return changed;
}
