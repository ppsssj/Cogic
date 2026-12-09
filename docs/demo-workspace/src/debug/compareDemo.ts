// Compare demo: checkoutCart() can reach addVat() two ways. A small cart takes the direct call; a large cart (over 500)
// also goes through quoteShipping(), which taxes the shipping fee. Static analysis lists both paths; a run with a
// small cart only ever walks the direct one. Self-contained so Node can run it directly (type stripping, Node 22.18+).
interface CartItem {
  name: string;
  price: number;
  quantity: number;
}

function sumLines(items: CartItem[]): number {
  let subtotal = 0;
  for (const item of items) {
    subtotal += item.price * item.quantity;
  }
  return subtotal;
}

function applyCoupon(subtotal: number, couponCode: string): number {
  return couponCode === "SAVE10" ? subtotal * 0.9 : subtotal;
}

function addVat(amount: number, vatRate: number): number {
  return amount * (1 + vatRate);
}

function quoteShipping(items: CartItem[]): number {
  return addVat(5 + items.length * 2, 0.1);
}

function checkoutCart(items: CartItem[], couponCode: string): number {
  const subtotal = sumLines(items);
  const discounted = applyCoupon(subtotal, couponCode);
  const shipping = subtotal > 500 ? quoteShipping(items) : 0;
  const total = addVat(discounted + shipping, 0.1);
  return total;
}

const grandTotal = checkoutCart(
  [
    { name: "Notebook", price: 12, quantity: 2 },
    { name: "Pen", price: 3, quantity: 4 },
    { name: "Backpack", price: 40, quantity: 1 },
  ],
  "SAVE10",
);
console.log(`Total: ${grandTotal.toFixed(2)}`);
