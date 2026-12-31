/**
 * WebGL code-card geometry shared by the scene, the model and the tests.
 *
 * A card has two sizes. The TARGET size (`tw` x `th`) is what the model decided for the current graph state; it never
 * changes during a transition and is what the texture key encodes. The CURRENT size (`w` x `h`) is what a transition
 * interpolates, and what edge anchors use. A texture is always painted at the target size and then shown scaled to
 * the current size, so the drawn border and the edge ends cannot disagree, during a transition or after it.
 */

export type CardSizes = {
  /** the drawn card box of a class card (fixed, from its member rows); plain cards have none */
  card?: { w: number; h: number };
  /** current (interpolated) layout size */
  w: number;
  h: number;
  /** target size from the model */
  tw: number;
  th: number;
};

/** Size the card texture is painted at: the class card box, otherwise the TARGET size (never an interpolated one). */
export function paintedCardSize(v: Pick<CardSizes, "card" | "tw" | "th">): { w: number; h: number } {
  return v.card ? { w: v.card.w, h: v.card.h } : { w: v.tw, h: v.th };
}

/**
 * How much the painted texture is stretched to match the current geometry. Plain cards follow the interpolated
 * size; class cards keep their own drawn box (scale 1).
 */
export function cardSpriteScale(v: CardSizes): { sx: number; sy: number } {
  if (v.card || v.tw <= 0 || v.th <= 0) {return { sx: 1, sy: 1 };}
  return { sx: v.w / v.tw, sy: v.h / v.th };
}

/**
 * The caption that sizes a plain card. Detail shows a signature in the secondary line, but the card keeps the width
 * it has at Symbol (the signature is ellipsized), so Symbol <-> Detail never resizes a card.
 */
export function cardSizingCaption(d: { subtitle?: string; sizeCaption?: string }): string {
  return d.sizeCaption ?? d.subtitle ?? "";
}

export type PlainCardWidthInput = {
  titleW: number;
  badgesW: number;
  badgeCount: number;
  topGap: number;
  captionW: number;
  padL: number;
  padR: number;
  borderL: number;
  borderR: number;
  minWidth: number;
  maxWidth: number;
};

/**
 * Where a line of height `lineH` starts to sit centred in the caption + name block of a card (`blockTop` to `blockBottom`, from the card's own geometry). That block is also where
 * the symbol icon is centred, so a name drawn here lines up with its icon when the caption row above it is left out.
 */
export function centredLineTop(blockTop: number, blockBottom: number, lineH: number): number {
  return blockTop + (blockBottom - blockTop - lineH) / 2;
}

/** Width of a plain code card: its content, within [minWidth, maxWidth]. */
export function plainCardWidth(p: PlainCardWidthInput): number {
  const content = Math.max(p.titleW + (p.badgeCount ? p.topGap + p.badgesW : 0), p.captionW);
  return Math.min(p.maxWidth, Math.max(p.minWidth, content + p.padL + p.padR + p.borderL + p.borderR));
}
