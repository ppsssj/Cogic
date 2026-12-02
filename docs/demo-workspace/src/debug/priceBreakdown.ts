// Runtime Debug demo: set a breakpoint in checkout(), press F5, then Step Into calculateSubtotal() and watch
// `subtotal` grow item by item. Self-contained so Node can run it directly (type stripping, Node 22.18+).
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

function applyDiscount(subtotal: number, couponCode: string): number {
  return couponCode === "SAVE10" ? subtotal * 0.9 : subtotal;
}

function addTax(amount: number, taxRate: number): number {
  return amount * (1 + taxRate);
}

function checkout(items: CartItem[], couponCode: string): number {
  const subtotal = calculateSubtotal(items);
  const discounted = applyDiscount(subtotal, couponCode);
  const total = addTax(discounted, 0.1);
  return total;
}

const total = checkout(
  [
    { name: "Notebook", price: 12, quantity: 2 },
    { name: "Pen", price: 3, quantity: 4 },
    { name: "Backpack", price: 40, quantity: 1 },
  ],
  "SAVE10",
);
console.log(`Total: ${total.toFixed(2)}`);
