# Cogic documentation demo workspace

A small, self-explanatory TypeScript project used to record the README screenshots and GIFs in `docs/media/`.
It is not part of the extension package (`docs/**` is excluded from the VSIX).

| file | used for |
|---|---|
| `src/app/checkout.ts` | main graph (`CheckoutService.placeOrder` → `priceCart` → `pricing`, `shipping`; `payments`, `inventory`, `orders`, `notifications` → `receipt`), Semantic Zoom, Multi-Focus, Param Flow, Trace (Current Depth) — Depth 1 |
| `src/debug/priceBreakdown.ts` | Runtime Debug: set a breakpoint on `const subtotal = calculateSubtotal(items);` in `checkout()`, F5, F11 / F10 (launch configuration in `.vscode/launch.json`; Node 22.18+ runs `.ts` directly; prints `Total: 75.24`) |
| `src/debug/compareDemo.ts` | Graph Debugger Static and Compare: `checkoutCart()` reaches `addVat()` directly and, for carts over 500, through `quoteShipping()`; a small-cart run walks only the direct path, so Compare shows one **Static + Runtime** and one **Static Only** relation (`.vscode/launch.json`: "Run compare demo") |
| `src/diagnostics/invoice.ts` | Diagnostics (two deliberate type errors) |

Type check: `npx tsc --noEmit -p .` reports only the two deliberate errors in `src/diagnostics/invoice.ts`.
