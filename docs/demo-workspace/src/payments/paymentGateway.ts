export interface Payment {
  id: string;
  amount: number;
}

export class PaymentGateway {
  charge(customerId: string, amount: number): Payment {
    return { id: `pay-${customerId}-${Date.now()}`, amount };
  }

  refund(payment: Payment): void {
    console.log(`refunded ${payment.amount}`);
  }
}
