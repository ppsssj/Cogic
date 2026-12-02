import type { Order } from "../models/order";
import { formatMoney } from "./formatMoney";

export function formatReceipt(order: Order): string {
  const lines = order.items.map((item) => `${item.quantity} x ${item.name}`);
  return [...lines, `Total: ${formatMoney(order.total)}`].join("\n");
}
