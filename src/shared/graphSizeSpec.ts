/**
 * P17-C graph size specification: the layout reserves exactly what the cards draw. Values come from the card CSS
 * (CanvasPane.css; the WebGL design in webgl.css changes colours only, never these metrics) and are what WebGL's
 * style probe measures: a class card's first member row starts 104 px below its top, rows are 56.5 px high with an
 * 8 px gap (64.5 px pitch), and the card closes 11 px under the last row (10 px padding + 1 px border). Before P17-C
 * the layout assumed a 62 px pitch, so cards with many members were drawn taller than their layout box (16 members:
 * 1139 px drawn in a 1086 px box) and ran into what lay below.
 */
export const CODE_CARD = {
  /** layout cell width of a code card column */
  columnWidth: 340,
  /** class card width (cards with member rows): .cgNode's max-width caps it at 260 px; the layout gave 272 before */
  classWidth: 260,
  /** minimum row height reserved for a code card without members */
  minRowHeight: 190,
  /** vertical slack between a class card and the next row */
  rowSlack: 32,
} as const;

/**
 * P18-B: where a class card's OWN relations meet its left / right border, from the card top (world px): the middle of
 * the header (caption and name) above the member list. One constant for both renderers, so the class header anchor
 * cannot drift between them (it was the height of a probed plain card in WebGL and the card middle in React Flow).
 */
export const CLASS_HEADER_ANCHOR_Y = 44;

export const CLASS_ROWS = {
  firstTop: 104,
  rowHeight: 56.5,
  pitch: 64.5,
  bottom: 11,
} as const;

/** Drawn height of a class card with `members` rows (whole pixels, rounded up). */
export function classCardHeight(members: number): number {
  if (members <= 0) {return 0;}
  return Math.ceil(CLASS_ROWS.firstTop + (members - 1) * CLASS_ROWS.pitch + CLASS_ROWS.rowHeight + CLASS_ROWS.bottom);
}

/** Layout row height for a file group row containing a card with `members` rows (0 = plain card). */
export function codeRowHeight(members: number): number {
  return members > 0 ? Math.max(CODE_CARD.minRowHeight, classCardHeight(members) + CODE_CARD.rowSlack) : CODE_CARD.minRowHeight;
}
