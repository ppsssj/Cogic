export function addTax(amount: number, taxRate: number): number {
  return amount * (1 + taxRate);
}
