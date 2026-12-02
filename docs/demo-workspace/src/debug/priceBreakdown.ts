// Runtime Debug demo: press F5. The debugger stops in checkout(); Step Over, then Step Into calculateSubtotal()
// and watch `subtotal` grow item by item. Self-contained so Node can run it directly (type stripping).
interface CartItem {
  name: string;
  price: number;
  quantity: number;
}

function calculateSubtotal(items: CartItem[]): number {
  let subtotal = 0;
  for (const item of items) {
    subtotal += item.price * item.quantity;
  }
  return subtotal;
}

function addTax(amount: number, taxRate: number): number {
  return amount * (1 + taxRate);
}

function checkout(items: CartItem[]): number {
  debugger;
  const subtotal = calculateSubtotal(items);
  const total = addTax(subtotal, 0.1);
  return total;
}

const total = checkout([
  { name: "Notebook", price: 12, quantity: 2 },
  { name: "Pen", price: 3, quantity: 4 },
]);
console.log(`Total: ${total.toFixed(2)}`);
