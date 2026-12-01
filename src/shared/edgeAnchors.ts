/**
 * P17-F.1 semantic edge anchors (WebGL): where a relation meets what it belongs to.
 *   folder relation  -> the folder group's header row (side borders)
 *   file relation    -> the file group's header row; a file's own top-level (module) code -> its file header
 *   class relation   -> the class card's header (not the middle of the card, which is a member row)
 *   method relation  -> its member row (unchanged: row handles)
 *   function         -> its card (unchanged)
 *   collapsed group  -> the drawn representative (the group: header row, as above)
 * Relation kind, direction and owner are not changed; only the drawn end point.
 */

export type AnchorPos = "left" | "right" | "top" | "bottom";
export type AnchorPoint = { x: number; y: number; pos: AnchorPos };
type Box = { x: number; y: number; w: number; h: number };

/**
 * A group's end point for `handleId`, given the box-based point `atBox` (from the measured handle) and the group's
 * drawn header (relative to the group). Module code starts at the header: control to the right of the header box,
 * dataflow just below it, so the line never crosses the file name. A group's own control relations meet its side
 * border at the header's vertical middle.
 */
export function groupAnchor(group: Box, header: Box | null | undefined, handleId: string, atBox: AnchorPoint | null): AnchorPoint | null {
  if (header && handleId === "out-module") {return { x: group.x + header.x + header.w, y: group.y + header.y + header.h / 2, pos: "right" };}
  if (header && handleId === "out-module-dataflow") {return { x: group.x + header.x + header.w / 2, y: group.y + header.y + header.h, pos: "bottom" };}
  if (!atBox) {return null;}
  if (header && (handleId === "in-control" || handleId === "out-control")) {return { ...atBox, y: group.y + header.y + header.h / 2 };}
  return atBox;
}

/**
 * The height over which a code card's control points are placed: a class card (it has member rows) uses its header
 * area, the height of a plain card, so the class's own relations meet its header; any other card its full height.
 */
export function controlSpan(card: { h: number; members: number }, plainHeight: number): number {
  return card.members > 0 ? Math.min(plainHeight, card.h) : card.h;
}

/**
 * Edge labels and aggregate badges are world-space like nodes (P17-F.1): their sprite scale in the world is 1, so
 * on screen they scale by the camera zoom exactly as a node does. `screenScale` (the old badge policy) kept a
 * constant screen size when zoomed out, i.e. a world scale of max(1, 1/zoom).
 */
export function labelWorldScale(zoom: number, screenScale: boolean): number {
  return screenScale ? Math.max(1, 1 / zoom) : 1;
}
