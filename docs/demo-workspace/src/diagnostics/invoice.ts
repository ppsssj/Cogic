// Diagnostics demo: two deliberate type errors (a string where a number is expected).
import { addTax } from "../pricing/tax";
import { formatMoney } from "../receipt/formatMoney";

export function printInvoice(amount: number): string {
  const taxRate: number = "10%";
  return formatMoney(addTax(amount, taxRate));
}

export function printTotal(total: string): string {
  return formatMoney(total);
}
