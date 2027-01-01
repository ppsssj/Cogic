/**
 * Regional reveal for the Folder -> File step (adaptive + D2 + Auto, experiment; pure and renderer-free). It reuses the File -> Symbol idea (regionalZoom.ts): not every folder has to open
 * together. A folder that fills a good part of the pane, or that the user made the subject (Focus, selection, the zoom-in anchor), shows its files (drawn as closed file boxes, the File look)
 * although the global layer is still Folder, so the structure is there before the files are big enough to read and their names come as the zoom grows.
 *
 * The decision is pan-invariant (the whole box against the pane, not the part in view), has hysteresis (a folder that is open stays open down to `closeRatio` of its threshold), opens at most
 * `maxOpen` folders and `maxFiles` files at once (the largest / most interesting first), and never opens a folder whose files would be smaller than `minFilePx` on screen.
 * Nothing here changes selection, Focus or the user's own shown / hidden groups: those come first (the canvas applies them after this set).
 */
export type FolderFootprint = { id: string; w: number; h: number; files: number };
/** An already revealed folder remains a candidate until the policy closes it. */
export function folderRevealCandidate(id: string, collapsed: boolean, open: ReadonlySet<string>): boolean {
  return collapsed || open.has(id);
}
export type FolderRevealParams = {
  /** Share of the pane a folder's box must cover to open without being the subject. */
  openShare: number;
  /** The same for a folder that is the subject (explicit selection / Focus, or the zoom-in anchor is inside it). */
  interestShare: number;
  /** A folder that is open stays open while its share is above this fraction of its threshold. */
  closeRatio: number;
  maxOpen: number;
  maxFiles: number;
  /** Typical width of a file box on screen (px) under which the folder is not opened (its files would be specks). */
  minFilePx: number;
};

export const DEFAULT_FOLDER_REVEAL: FolderRevealParams = { openShare: 0.3, interestShare: 0.1, closeRatio: 0.7, maxOpen: 3, maxFiles: 150, minFilePx: 12 };

/** The share of the pane the whole box covers at this zoom. */
export function folderShare(w: number, h: number, zoom: number, paneW: number, paneH: number): number {
  return paneW > 0 && paneH > 0 && zoom > 0 ? (w * zoom * h * zoom) / (paneW * paneH) : 0;
}

export function decideOpenFolders(
  folders: readonly FolderFootprint[],
  view: { zoom: number; paneW: number; paneH: number; fileW: number },
  interest: { explicit: ReadonlySet<string>; anchorIn: string | null },
  prev: ReadonlySet<string>,
  p: FolderRevealParams = DEFAULT_FOLDER_REVEAL,
): Set<string> {
  const out = new Set<string>();
  if (!(view.zoom > 0)) {return out;}
  const ranked: { f: FolderFootprint; score: number }[] = [];
  for (const f of folders) {
    if (f.files < 1) {continue;}
    const subject = interest.explicit.has(f.id) || interest.anchorIn === f.id;
    const was = prev.has(f.id);
    const share = folderShare(f.w, f.h, view.zoom, view.paneW, view.paneH);
    const threshold = (subject ? p.interestShare : p.openShare) * (was ? p.closeRatio : 1);
    if (!(share >= threshold)) {continue;}
    if (view.fileW * view.zoom < p.minFilePx * (was ? 0.85 : 1)) {continue;}
    ranked.push({ f, score: share + (subject ? 1 : 0) + (was ? 0.05 : 0) });
  }
  ranked.sort((a, b) => b.score - a.score || (a.f.id < b.f.id ? -1 : 1));
  let files = 0;
  for (const { f } of ranked) {
    if (out.size >= p.maxOpen) {break;}
    if (files + f.files > p.maxFiles && out.size > 0) {continue;}
    out.add(f.id);
    files += f.files;
  }
  return out;
}
