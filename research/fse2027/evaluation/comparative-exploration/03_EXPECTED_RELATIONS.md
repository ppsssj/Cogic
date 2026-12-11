# 03. 소스에서 직접 확인한 기대 관계 (Cogic 출력이 아님)
제한된 과제용 기대 결과이며 Corpus A/B 정확도 평가가 아니다.
## W1 (docs/demo-workspace)
- E1.1 정의: `CheckoutService.priceCart`, `src/app/checkout.ts` 30행(클래스 `CheckoutService` 14행). 호출자: `placeOrder`(22행 `this.priceCart(cart, couponCode)`).
- E1.2 priceCart 호출 4개: `calculateSubtotal`(src/pricing/subtotal.ts), `applyDiscount`(src/pricing/discount.ts), `estimateShipping`(src/shipping/shipping.ts), `addTax`(src/pricing/tax.ts). `cart: Cart`(src/cart/cart.ts) 참조.
- E1.3 인자→매개변수: calculateSubtotal `items ← cart.items`; applyDiscount `subtotal ← subtotal`, `couponCode ← couponCode`; estimateShipping `items ← cart.items`, `region ← cart.region`; addTax `amount ← discounted + shipping`, `taxRate ← TAX_RATE`.
- E1.4 S4: `applyDiscount` 선언 `src/pricing/discount.ts` 1행.
## W1 compareDemo (src/debug/compareDemo.ts)
- E3.1 정적 호출: checkoutCart→{sumLines, applyCoupon, quoteShipping(조건 `subtotal > 500`), addVat}, quoteShipping→addVat.
- E3.2 START checkoutCart, END addVat 경로 2개: (a) checkoutCart→addVat, (b) checkoutCart→quoteShipping→addVat.
- E5.1 실행(subtotal 76): 관찰 가능 호출 checkoutCart→sumLines, checkoutCart→applyCoupon, checkoutCart→addVat; **quoteShipping 및 quoteShipping→addVat는 실행되지 않음**(정지 샘플에서 관찰 안 됨이 기대).
## W2 (Hono cd50668)
- E2.1 정의: `setCookie`(src/helper/cookie/index.ts), `generateCookie`(같은 파일), `serialize`·`_serialize`(src/utils/cookie.ts 262, 174행).
- E2.2 경로: setCookie→generateCookie→serialize→_serialize(호출 3개; `c.header(...)`·`generateCookie` 분기들 별도).
- E2.3 인자: `value`가 setCookie→generateCookie→serialize 로 전달; serialize 내부 `value = encodeURIComponent(value)` 후 `_serialize(name, value, opt)`로 전달.
