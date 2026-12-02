import type { Order } from "../orders/order";
import { formatReceipt } from "../receipt/formatReceipt";

export function sendReceipt(order: Order): void {
  const body = formatReceipt(order);
  console.log(`To ${order.cart.customerId}:\n${body}`);
}
