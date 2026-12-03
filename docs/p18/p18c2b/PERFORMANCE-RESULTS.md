# P18-C2B — Performance

## Correction to P18-C2A2

**The P18-C2A2 C5-lite times left out the global guard.**
- C2A2 reported Hono 108 ms, query 204 ms, 650 307 ms and vite 2,074 ms for C5-lite.
- Those are the ordering and local-guard times only.
- The global guard measures every candidate with the P18-C1 metric, and that measure dominates. At the time it cost
  0.8 s (Hono), 3.5 s (query), 5.5 s (650) and 63 s (vite) **per pass**, with 2–3 passes per decision.

**The C2A2 timings were also contaminated** by a duplicate batch. The numbers below are re-measured alone.

## What changed to make the guard affordable

`layoutQuality.guardGeometry` computes the guard's subset of `measureGeometry` with the same definitions and
arithmetic:
- numeric grid keys;
- a bounding-box test before each segment pair;
- an early exit once an edge is known to hit an obstacle;
- no parallel-overlap pass.

**Equal to `measureGeometry`** on crossings, through-node edges, bends and length on all 7 lab graphs and the holdout
(c2b-prof), and in a unit test.

| graph | measureGeometry, no overlap (ms) | guardGeometry (ms) | route points |
|---|---|---|---|
| hono-context | 607 | 130 | 91,480 |
| query-client | 2,353 | 319 | 296,201 |
| synthetic-650 | 3,364 | 527 | 436,559 |
| excalidraw-scene (C0 only) | 2,402 | 332 | 283,217 |

The excalidraw row is C0 timing only; it was run before pre-registration and shows no order result.

## Product path, measured alone (lab Node, `docs/p18/layout-lab/build/c2b-perf.mjs`)

- G0, budget on, non-exhaustive (stops at the first failing gate), as the worker runs it.
- 1 warm-up and 5 runs; median (min–max).
- **No other batch was running.** The isolated VS Code instance was idle.

| graph | relations | decision | total ms | aggregate | card order | group order | local guard | guard baseline (C0, 3 levels) | global guard | fallback guard |
|---|---|---|---|---|---|---|---|---|---|---|
| anchor-fixture | 40 | C0 | 15.7 (14–21) | 0.0 | 0.3 | 2.2 | 0.2 | 5.8 | 2.9 | 3.9 |
| demo-d1 | 42 | C0 | 15.5 | 0.0 | 0.4 | 4.2 | 0.3 | 6.6 | 3.4 | 0.4 |
| demo-d2 | 64 | C0 | 36.5 | 0.0 | 0.5 | 6.6 | 0.4 | 10.1 | 12.5 | 5.6 |
| hono-context | 675 | B | 457 (450–481) | 0.2 | 13.1 | 30.7 | 1.5 | 142 | 141 | 126 |
| query-client | 942 | C5-lite | 854 (844–902) | 0.4 | 35.1 | 43.8 | 4.0 | 408 | 358 | — |
| **excalidraw-scene** | 626 | C0 | **971** (946–1,005) | 0.2 | 22.7 | 46.5 | 3.8 | 402 | 191 | 299 |
| synthetic-650 | 1,266 | C0 (budget) | **0** | — | — | — | — | — | — | — |
| vite-server | 4,849 | C0 (budget) | **1.6** | — | — | — | — | — | — | — |

**Applying cached orders (Symbol layout, ms):**

| graph | original | with orders |
|---|---|---|
| hono | 1.1 | 0.8 |
| query | 1.5 | 1.2 |
| excalidraw | 1.3 | 0.7 |
| 650 | 2.8 | 2.9 |
| vite | 29.4 | 30.8 |

Applying stored orders costs the same as the product layout.

**Peak RSS** of the lab guard runs (one Node process per graph; `raw-c2b/*.json`, `peakRssMB`): 51–580 MB, and 1,566 MB for vite measured without the budget. The worker in the product runs only within the budget.

## In the real product (isolated VS Code, worker thread)

| graph | first usable graph (Generate → first draw, ms) | full optimization done (request → reply, ms) | in the worker (ms) |
|---|---|---|---|
| anchor-fixture | 944 | 71 | 34 |
| demo-d2 | 1,063 | 94 | 55 |
| query-client | 4,103 | 1,424 | 1,352 |
| excalidraw-scene | 4,455 | 948 | 867 |
| hono / 650 / vite | 6,404 / 1,876 / 22,049 | 0 (budget, no request) | — |

**The first usable graph is the original layout and does not wait for the optimization.** The ordering runs after it,
in an extension-host `worker_threads` Worker:
- a separate thread, so it is truly parallel to both the extension host's event loop and the webview;
- not a `setTimeout` or Promise on the same thread.

**Cancellation terminates the thread.**

**Frame path**
- Nothing is added per frame.
- The webview only packs with the stored orders when the layout state changes, as it already did.
- The cost of that packing is in the table above.

## Budget and "seconds that end in C0"

- **The budget (≤ 1,200 relations, ≤ 900 cards) is checked before any work,** in the webview (no request) and again in
  the worker.
- **650 and vite now cost 0–2 ms instead of about 3 s and 20 s** of work that ended in C0.
- **Within the budget the worst case is the new holdout:** about 1 s of background work, ending in C0. It is off the
  frame path and does not block, but it is still work without a result. A tighter budget would also cut query-client
  (942 relations, the only C5-lite acceptance). The budget was fixed before the holdout and not changed after it.

## The P18-C1 frame-time item stays open

- **650-node edge rebuild p95: 25.8 ms vs the 10 ms target.** Not addressed and not claimed.
- P18-C2B adds no per-frame work.
- The C1 frame benchmark was not re-run in this phase (see REPORT, unverified).
