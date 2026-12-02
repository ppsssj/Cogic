import type { CartItem } from "../cart/cart";

const stock = new Map<string, number>();

export function reserveStock(items: CartItem[]): void {
  for (const item of items) {
    const available = stock.get(item.sku) ?? 100;
    stock.set(item.sku, available - item.quantity);
  }
}
