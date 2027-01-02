/**
 * Screen-space names of File and Folder groups (adaptive + D2 + WebGL, experiment; pure and renderer-free).
 *
 * The group's own label (the centred name of a closed group, the header of an open one) is drawn inside the layout box, so at a low zoom it is as small as that box is: a huge folder
 * can carry a name of 2 px. The layout box is not touched (nodes, edge anchors, aggregates stay as they are); instead the name is also drawn at a fixed readable size on the screen, and
 * the group's own label is left out while that is shown, so one name is seen, never two.
 *  - when: the group's own name would be smaller than `wantedPx` on screen; it stays on down to the wanted size (hysteresis), then the group's own label takes over at about the same size;
 *  - room: a closed group needs a box on screen big enough for the name (at least `minChars` characters, else the name is not drawn); an open one needs a header wide enough. Otherwise the
 *    name is shortened with an ellipsis, the summary line is left out first, and nothing is enlarged beyond the wanted size;
 *  - never over the content: a closed group's name is in its (empty) body; an open group's name sits on its header and grows upward from the header's lower edge, outside the box;
 *  - hierarchy: folders are one px larger than files and win a collision; a name that would cover a stronger one is not drawn (its own label stays).
 * The decision to show depends on the whole box against the zoom (not on what the pan has brought into view); only the place of a closed group's name follows the visible part.
 */
export type GroupNameParams = { folderPx: number; filePx: number; minChars: number; on: number; off: number };
export const DEFAULT_GROUP_NAME: GroupNameParams = { folderPx: 13, filePx: 12, minChars: 5, on: 0.85, off: 1 };

export const wantedNamePx = (kind: "folder" | "file", p: GroupNameParams) => (kind === "folder" ? p.folderPx : p.filePx);

/** Show the screen-space name: the group's own name is under the wanted size (`on` of it), and it stays shown until the own name reaches `off` of it. */
export function nameWanted(ownPx: number, wantedPx: number, wasOn: boolean, p: Pick<GroupNameParams, "on" | "off"> = DEFAULT_GROUP_NAME): boolean {
  if (!(wantedPx > 0) || !Number.isFinite(ownPx)) {return false;}
  return ownPx < wantedPx * (wasOn ? p.off : p.on);
}

/**
 * The width (screen px) a name may take, or 0 when there is no room. `boxW`, `boxH`: the group's whole box on screen; `charPx`: the mean width of a character at the wanted size;
 * closed groups need the height for the name line, open ones only the width of the header.
 */
export function nameRoom(closed: boolean, boxW: number, boxH: number, px: number, charPx: number, minChars: number): number {
  const avail = boxW * 0.9;
  if (!(avail > 0) || !(charPx > 0)) {return 0;}
  if (avail < charPx * minChars) {return 0;}
  if (closed && boxH < px * 1.8) {return 0;}
  return avail;
}

export type NameRect = { id: string; left: number; top: number; right: number; bottom: number; priority: number };

/** The ids whose rect is kept: in priority order (higher first), a rect that overlaps one already kept is dropped. Deterministic (ties by id). */
export function resolveNameCollisions(rects: readonly NameRect[], pad = 2): Set<string> {
  const order = [...rects].sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const kept: NameRect[] = [];
  for (const r of order) {
    if (kept.every((k) => r.right + pad <= k.left || k.right + pad <= r.left || r.bottom + pad <= k.top || k.bottom + pad <= r.top)) {kept.push(r);}
  }
  return new Set(kept.map((k) => k.id));
}

/** The centre of a closed group's name: the centre of the part of its box in view, or null when that part cannot hold the name block (w x h screen px). */
export function visibleCentre(box: { x: number; y: number; w: number; h: number }, view: { w: number; h: number }, block: { w: number; h: number }): { x: number; y: number } | null {
  const l = Math.max(box.x, 0), t = Math.max(box.y, 0), r = Math.min(box.x + box.w, view.w), b = Math.min(box.y + box.h, view.h);
  if (r - l < block.w + 8 || b - t < block.h + 6) {return null;}
  return { x: (l + r) / 2, y: (t + b) / 2 };
}

/**
 * Who names a file while the scroll-linked picture is between File and Symbol: the closed look (centre name) and the open look (header name) hand over to each other
 * (scrollZoom.ts `reveal`), so no screen-space name is added then. Folders are not part of that picture and are always allowed.
 */
export function screenNameAllowed(kind: "folder" | "file", blending: boolean): boolean {
  return kind === "folder" || !blending;
}
