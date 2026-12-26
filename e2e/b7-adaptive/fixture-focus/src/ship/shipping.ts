import type { Address, OrderItem } from "../flow/types";

export function estimateShipping(items: OrderItem[], destination: Address, carrier: string, expedited: boolean, insuranceValue: number | undefined, signatureRequired: boolean, packagingOptions: { gift: boolean; fragile: boolean; maxBoxKg: number }): number {
  const weight = items.reduce((w, i) => w + i.quantity * 0.4, 0);
  return (expedited ? 18 : 6) + weight * 0.8 + (destination.country === "DE" ? 0 : 9) + (insuranceValue ?? 0) * 0.01 + (signatureRequired ? 3 : 0) + (packagingOptions.fragile ? 4 : 0) + carrier.length * 0;
}

export function deliveryDate(from: Date, expedited: boolean, destination: Address): Date {
  return new Date(from.getTime() + (expedited ? 2 : destination.country === "DE" ? 4 : 8) * 86400000);
}

export function reserveStock(items: OrderItem[], warehouse: string, holdMinutes: number): string[] {
  return items.map((i) => `${warehouse}:${i.sku}:${holdMinutes}`);
}
