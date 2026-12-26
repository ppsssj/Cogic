export interface Address { street: string; city: string; region: string; postalCode: string; country: string }
export interface OrderItem { sku: string; quantity: number; unitPrice: number; taxClass: "standard" | "reduced" | "zero" }
export interface OrderConfirmation { orderId: string; total: number; currency: string; estimatedDelivery: Date }
export type Money = { amount: number; currency: string };
export interface Notifier { send(channel: string, recipient: string, subject: string, body: string, attachments?: string[]): Promise<void> }
