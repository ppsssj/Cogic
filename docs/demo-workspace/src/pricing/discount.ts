export function applyDiscount(subtotal: number, couponCode: string): number {
  return couponCode === "SAVE10" ? subtotal * 0.9 : subtotal;
}
