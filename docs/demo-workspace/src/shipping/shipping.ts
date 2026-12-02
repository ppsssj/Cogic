import type { CartItem } from "../cart/cart";

const RATE_PER_KG = { domestic: 1.5, international: 6 };

export function estimateShipping(items: CartItem[], region: "domestic" | "international"): number {
  return totalWeight(items) * RATE_PER_KG[region];
}

function totalWeight(items: CartItem[]): number {
  return items.reduce((kg, item) => kg + item.weightKg * item.quantity, 0);
}
