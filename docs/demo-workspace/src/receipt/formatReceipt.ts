import type { Order } from "../orders/order";
import { formatMoney } from "./formatMoney";

export function formatReceipt(order: Order): string {
  const lines = order.cart.items.map((item) => `${item.quantity} x ${item.name}`);
  return [...lines, `Total: ${formatMoney(order.total)}`].join("\n");
}
