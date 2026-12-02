import type { Cart } from "../cart/cart";

export interface Order {
  id: string;
  cart: Cart;
  total: number;
  paymentId: string;
}

export function createOrder(cart: Cart, total: number, paymentId: string): Order {
  return { id: `order-${Date.now()}`, cart, total, paymentId };
}
