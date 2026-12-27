/**
 * D2 (B7): the centred name and summary of a File / Folder group whose content is hidden. Renderer-independent geometry, shared by the painter (the
 * WebGL scene) and by everything that must keep clear of the text: edge routing (the label is a protected region, not the whole group) and edge label
 * placement. A renderer only supplies the measured text widths.
 *
 * The label is painted at a scale that follows the zoom (screen-space label scaling, up to CENTER_LABEL_MAX_SCALE), so the region it covers in world
 * units changes with the zoom. Routing works in world space and must not change with every wheel step, so its protected region is the text block at
 * the LARGEST scale the box holds (what is drawn at the lowest zoom, where it is biggest), plus a pad.
 */
export type CLBox = { x: number; y: number; w: number; h: number };
export type CenterLabelMetrics = { titleW: number; countW: number; lineT: number; lineC: number };

/** The most the label name may be scaled (the adaptive policy's File / Folder cap). */
export const CENTER_LABEL_MAX_SCALE = 3;
/** Space between the name line and the summary line (before scaling). */
export const CENTER_LABEL_GAP = 4;
/** Clear space kept around the text block by routes and labels (world px). */
export const CENTER_LABEL_PAD = 10;

/** The block of a group of size W x H the label is laid out in (capped so its texture stays small), relative to the group. */
export function centerLabelBox(W: number, H: number): CLBox {
  const w = Math.min(0.92 * W, 900), h = Math.min(0.8 * H, 220);
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

/** The scale the label is drawn at: the wanted one (>= 1), limited by the width of its name and the height of the block. */
export function centerLabelScale(box: CLBox, m: CenterLabelMetrics, wanted: number): number {
  const natural = m.lineT + CENTER_LABEL_GAP + m.lineC;
  return Math.max(1, Math.min(wanted, (box.h * 0.95) / natural, (box.w * 0.96) / Math.max(1, m.titleW)));
}

/** The text block drawn at scale `s`, centred in `box` (relative to the group): name line plus summary line. */
export function centerLabelTextBlock(box: CLBox, m: CenterLabelMetrics, s: number): CLBox {
  const h = (m.lineT + CENTER_LABEL_GAP + m.lineC) * s;
  const w = Math.min(box.w * 0.96, s * Math.max(m.titleW, m.countW));
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** What routes and labels keep clear of: the text block at the largest scale, with a pad, inside the group box. */
export function centerLabelProtected(W: number, H: number, m: CenterLabelMetrics, pad = CENTER_LABEL_PAD): CLBox {
  const box = centerLabelBox(W, H);
  const t = centerLabelTextBlock(box, m, centerLabelScale(box, m, CENTER_LABEL_MAX_SCALE));
  const x = Math.max(0, t.x - pad), y = Math.max(0, t.y - pad);
  return { x, y, w: Math.min(W, t.x + t.w + pad) - x, h: Math.min(H, t.y + t.h + pad) - y };
}
