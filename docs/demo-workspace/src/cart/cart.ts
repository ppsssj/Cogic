export interface CartItem {
  sku: string;
  name: string;
  price: number;
  quantity: number;
  weightKg: number;
}

export interface Cart {
  customerId: string;
  region: "domestic" | "international";
  items: CartItem[];
}
