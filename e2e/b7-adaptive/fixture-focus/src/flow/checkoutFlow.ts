import type { Address, Notifier, OrderConfirmation, OrderItem } from "./types";
import { applyDiscount, subtotalOf, taxFor, total } from "../pricing/pricing";
import { deliveryDate, estimateShipping, reserveStock } from "../ship/shipping";

export function validateOrder(items: OrderItem[], shippingAddress: Address, billingAddress: Address, couponCode: string | undefined): string[] {
  const problems: string[] = [];
  if (!items.length) problems.push("empty");
  if (!shippingAddress.postalCode) problems.push("shipping postal code");
  if (billingAddress.country !== shippingAddress.country && !couponCode) problems.push("cross-border without coupon");
  return problems;
}

export function processOrder(customerId: string, items: OrderItem[], shippingAddress: Address, billingAddress: Address, couponCode: string | undefined, giftMessage: string | undefined, expedited: boolean, notes: Record<string, string>, priceList: Record<string, number>, campaignIds: string[]): Promise<OrderConfirmation> {
  const problems = validateOrder(items, shippingAddress, billingAddress, couponCode);
  if (problems.length) throw new Error(problems.join(", "));
  const net = applyDiscount(subtotalOf(items, priceList, "EUR", "nearest"), couponCode, "none", campaignIds, new Date());
  const tax = taxFor(net, items, shippingAddress.region, undefined, false, [], "nearest", 2);
  const shipping = estimateShipping(items, shippingAddress, "dhl", expedited, undefined, false, { gift: Boolean(giftMessage), fragile: false, maxBoxKg: 20 });
  reserveStock(items, "main", 15);
  const sum = total([net, tax, { amount: shipping, currency: net.currency }]);
  return Promise.resolve({ orderId: `${customerId}-${Object.keys(notes).length}`, total: sum.amount, currency: sum.currency, estimatedDelivery: deliveryDate(new Date(), expedited, shippingAddress) });
}

export class OrderPipeline {
  constructor(private readonly notifier: Notifier, private readonly warehouse: string) {}

  run(customerId: string, items: OrderItem[], shippingAddress: Address, billingAddress: Address, expedited: boolean): Promise<OrderConfirmation> {
    return processOrder(customerId, items, shippingAddress, billingAddress, undefined, undefined, expedited, {}, {}, []);
  }

  confirm(confirmation: OrderConfirmation, recipient: string, channel: "email" | "sms", locale: string): Promise<void> {
    return this.notifier.send(channel, recipient, `Order ${confirmation.orderId}`, `${locale}: ${confirmation.total}`);
  }

  hold(items: OrderItem[], holdMinutes: number): string[] {
    return reserveStock(items, this.warehouse, holdMinutes);
  }
}

export function checkout(customerId: string, items: OrderItem[], address: Address, notifier: Notifier): Promise<void> {
  const pipeline = new OrderPipeline(notifier, "main");
  return pipeline.run(customerId, items, address, address, false).then((c) => pipeline.confirm(c, customerId, "email", "en"));
}
