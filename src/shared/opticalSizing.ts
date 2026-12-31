/**
 * Adaptive Zoom, optical sizing of a card's name (post-study, policy "adaptive" only; pure, shared by both renderers). The card, its place and its edge anchors do not change: what
 * changes is how the name and the icon are drawn inside the room the card has, as the size they reach on screen changes.
 *  - Weight: a name that stays small on screen (a long name that cannot be enlarged, or a zoom where the step cannot reach the target) is drawn one weight heavier.
 *  - Icon: the icon grows a little with the name step so that a large name does not sit beside a small icon, never beyond the slot the card keeps for it.
 *  - Step stability: a step changes only when the wanted size has clearly crossed the boundary, so a camera jitter around a boundary does not flicker between two sizes.
 */
export const OPTICAL = {
  /** A name under this many on-screen px gets the heavier weight. */
  weightBelowPx: 10,
  /** One weight step (CSS font-weight units) and the heaviest a card name reaches. */
  weightStep: 100,
  weightMax: 700,
  /** The icon grows by this share of the name's growth, up to iconMax (the card's icon slot, 12px + 18px + 9px gap, holds 1.25 anchored at its left edge). */
  iconGain: 0.25,
  iconMax: 1.25,
  /** Share of the lower step around a boundary inside which the step already shown is kept. */
  stepBand: 0.04,
} as const;

/** The weight to add to a card name that is drawn at `px` on screen (0 when it is large enough). */
export function opticalWeightAdd(px: number): number {
  return Number.isFinite(px) && px > 0 && px < OPTICAL.weightBelowPx ? OPTICAL.weightStep : 0;
}

/** The heavier weight, never above the maximum (a name already heavier than the maximum stays as it is). */
export function opticalWeight(base: number, add: number): number {
  return add > 0 ? Math.max(base, Math.min(OPTICAL.weightMax, base + add)) : base;
}

/** The icon's scale for a name step (1 = unchanged): grows with the name, limited by the slot the card keeps for the icon. */
export function opticalIconScale(step: number): number {
  if (!(step > 1)) {return 1;}
  return Math.min(OPTICAL.iconMax, 1 + (step - 1) * OPTICAL.iconGain);
}

/**
 * The step to draw. `candidate` is the step the zoom asks for (smallest step reaching the target), `wanted` the unrounded scale it was rounded from, `prev` the step drawn before
 * (null at the start). The previous step is kept while the wanted scale stays within the band around the boundary of two neighbouring steps.
 */
export function stableStep(prev: number | null, candidate: number, wanted: number, steps: readonly number[]): number {
  if (prev === null || prev === candidate) {return candidate;}
  const a = steps.indexOf(prev), b = steps.indexOf(candidate);
  if (a < 0 || b < 0 || Math.abs(a - b) !== 1) {return candidate;}
  const boundary = Math.min(prev, candidate);
  return Math.abs(wanted - boundary) <= boundary * OPTICAL.stepBand ? prev : candidate;
}
