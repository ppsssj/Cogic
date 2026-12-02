import type { CartItem, Order } from "../models/order";
import { calculateSubtotal } from "../pricing/subtotal";
import { applyDiscount } from "../pricing/discount";
import { addTax } from "../pricing/tax";
import { formatReceipt } from "../receipt/formatReceipt";
import { OrderRepository } from "../orders/orderRepository";

const TAX_RATE = 0.1;
const repository = new OrderRepository();

export function checkout(items: CartItem[], couponCode: string): string {
  const subtotal = calculateSubtotal(items);
  const discounted = applyDiscount(subtotal, couponCode);
  const total = addTax(discounted, TAX_RATE);
  const order = createOrder(items, total);
  repository.save(order);
  return formatReceipt(order);
}

function createOrder(items: CartItem[], total: number): Order {
  return { id: `order-${Date.now()}`, items, total };
}
