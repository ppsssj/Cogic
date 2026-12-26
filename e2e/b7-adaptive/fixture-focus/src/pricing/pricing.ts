import type { Money, OrderItem } from "../flow/types";

export function subtotalOf(items: OrderItem[], priceList: Record<string, number>, defaultCurrency: string, rounding: "up" | "down" | "nearest"): Money {
  const amount = items.reduce((sum, item) => sum + item.quantity * (priceList[item.sku] ?? item.unitPrice), 0);
  return { amount: rounding === "up" ? Math.ceil(amount) : rounding === "down" ? Math.floor(amount) : Math.round(amount), currency: defaultCurrency };
}

export function applyDiscount(subtotal: Money, couponCode: string | undefined, customerTier: "none" | "silver" | "gold", campaignIds: string[], now: Date): Money {
  const rate = (couponCode ? 0.1 : 0) + (customerTier === "gold" ? 0.05 : 0) + campaignIds.length * 0.01 + (now.getDay() === 0 ? 0.02 : 0);
  return { amount: subtotal.amount * (1 - rate), currency: subtotal.currency };
}

export function taxFor(net: Money, items: OrderItem[], region: string, vatNumber: string | undefined, reverseCharge: boolean, exemptions: string[], roundingMode: "up" | "down" | "nearest", precision: number): Money {
  const rate = reverseCharge || exemptions.includes(region) ? 0 : vatNumber ? 0.19 : 0.21;
  const factor = 10 ** precision;
  const raw = net.amount * rate;
  return { amount: (roundingMode === "up" ? Math.ceil(raw * factor) : roundingMode === "down" ? Math.floor(raw * factor) : Math.round(raw * factor)) / factor, currency: net.currency };
}

export function total(parts: Money[]): Money { return { amount: parts.reduce((s, p) => s + p.amount, 0), currency: parts[0]?.currency ?? "EUR" }; }
