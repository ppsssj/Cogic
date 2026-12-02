import type { Cart } from "../cart/cart";
import { createOrder, type Order } from "../orders/order";
import { OrderRepository } from "../orders/orderRepository";
import { calculateSubtotal } from "../pricing/subtotal";
import { applyDiscount } from "../pricing/discount";
import { addTax } from "../pricing/tax";
import { estimateShipping } from "../shipping/shipping";
import { PaymentGateway } from "../payments/paymentGateway";
import { reserveStock } from "../inventory/stock";
import { sendReceipt } from "../notifications/mailer";

const TAX_RATE = 0.1;

export class CheckoutService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly payments: PaymentGateway,
  ) {}

  placeOrder(cart: Cart, couponCode: string): Order {
    reserveStock(cart.items);
    const total = this.priceCart(cart, couponCode);
    const payment = this.payments.charge(cart.customerId, total);
    const order = createOrder(cart, total, payment.id);
    this.orders.save(order);
    sendReceipt(order);
    return order;
  }

  private priceCart(cart: Cart, couponCode: string): number {
    const subtotal = calculateSubtotal(cart.items);
    const discounted = applyDiscount(subtotal, couponCode);
    const shipping = estimateShipping(cart.items, cart.region);
    return addTax(discounted + shipping, TAX_RATE);
  }
}

export function checkout(cart: Cart, couponCode: string): Order {
  const service = new CheckoutService(new OrderRepository(), new PaymentGateway());
  return service.placeOrder(cart, couponCode);
}
