# Cogic documentation demo workspace

A small, self-explanatory TypeScript project used to record the README screenshots and GIFs in `docs/media/`.
It is not part of the extension package (`docs/**` is excluded from the VSIX).

| file | used for |
|---|---|
| `src/app/checkout.ts` | main graph, Semantic Zoom (folders `app`, `pricing`, `receipt`, `orders`, `models`), Multi-Focus, Param Flow, Trace — Depth 2 |
| `src/debug/priceBreakdown.ts` | Runtime Debug (F5; launch configuration in `.vscode/launch.json`; Node 22.18+ runs `.ts` directly) |
| `src/diagnostics/invoice.ts` | Diagnostics (two deliberate type errors) |

Type check: `npx tsc --noEmit -p .` reports only the two deliberate errors in `src/diagnostics/invoice.ts`.
