# P18-E — experiment protocol (edge interaction)

Fixed at 2026-12-04T11:43+09:00, **before the edge interaction was implemented or measured**. The P18-D follow-up
has its own pre-registration (P18D-VISUAL-FOLLOWUP.md §2).

## 1. Graphs and states

**Graphs** (as in P18-D, opened by the live harness in the review profile, `docs/p18/tools/p18e-*.mjs`):

| graph | file | depth |
|---|---|---|
| Cogic demo | checkout.ts | 2 |
| Hono | Context | — |
| TanStack Query | QueryClient | — |
| TypeORM | EntityManager | 1 |
| Vite | server index | — |
| Excalidraw | Scene | — |
| Synthetic 650 | — | 3 |

**States:**
- Symbol / File / Folder;
- canonical and refined routing;
- fit view and a zoomed view (≥ 1.0).

**Largest states:** vite File / Folder and synthetic-650 Folder.

## 2. Baseline (B0, the P18-D build before P18-E)

Measured in the same harness, so the change can be judged:
- **pointermove cost**: the existing `hitTest` (badges, headers, rows, cards) plus the hover update, per event,
  during a scripted sweep of 400 pointer positions over the canvas;
- **pan / zoom frame times**: the existing stats during a scripted pan and zoom;
- **JS heap** after the graph is drawn;
- **long tasks > 50 ms** during the sweep and the pan.

## 3. Metrics after P18-E

| metric | what is measured |
|---|---|
| index build | edge hit index build / update time per drawn state (full build on a new state; after a route swap) |
| pointermove cost | the whole pointermove path (hit test including edges, hover update), p50 / p95 / p99 / max |
| candidates | edges and segments examined per query, p50 / p95 / max |
| hover change | the cost when the hovered edge changes (highlight and tooltip) |
| click → Inspector | from the click to the relation panel being in the DOM |
| pan / zoom | frame time p50 / p95 / max, long tasks |
| extra heap | after the index is built, minus B0 (same graph, same state) |
| accuracy | §4 |

## 4. Accuracy (independent oracle)

**The oracle does not use the implementation's code.**
- The probe reads each drawn edge's route **commands** (`debugRoutes`).
- It evaluates M / L / Q / C itself, densely: 256 steps per curve.
- For any screen point it finds the nearest edges **by brute force over all routes**.

**Samples per state:**
1. **On-route:** 300 points exactly on drawn routes (random edge, random arc fraction). The oracle's nearest edge is
   the expected hit when it is unambiguous: the second-nearest edge is more than 2 screen px farther.
2. **Ambiguous:** on-route points where the oracle finds two or more edges within 1 screen px.
3. **Off-route:** 200 points farther than tolerance + 2 px from every edge and outside every node, header and badge.
4. **Edge classes:** straight and curved; parallel (same pair); crossing; same-card brackets; very short (< 60 px)
   and long (> 1,500 px); near a node border (≤ 8 px); with and without a drawn badge.
5. **After a canonical → refined swap and after a collapse / expand,** the on-route samples again, on the new routes.

## 5. Criteria

| id | criterion |
|---|---|
| **H1** | on-route, unambiguous: the hovered edge equals the oracle's nearest edge in ≥ 99 % of samples, per state |
| **H2** | ambiguous: the hit is one of the oracle's near edges in 100 %, and the UI says that more than one relation is under the pointer |
| **H3** | off-route: no edge is hit in 100 % |
| **H4** | after a route swap and after a collapse / expand, H1 holds on the new routes (no stale geometry) |
| **P1** | pointermove cost p99 ≤ 1 ms and max ≤ 4 ms on the largest states (the frame budget is 16 ms) |
| **P2** | index build p95 ≤ 30 ms on the largest states, and no new long task > 50 ms attributable to it |
| **P3** | pan / zoom frame time p95 within B0 + 10 %, and no new long tasks |
| **P4** | extra heap ≤ 20 MB on the largest state |
| **P5** | click → Inspector relation panel p95 ≤ 100 ms |
| **F1** | selection transitions behave as specified in EDGE-INTERACTION-DESIGN.md §4 (scripted live checks, each pass / fail) |
| **F2** | aggregate counts in the Inspector equal the badge count, per kind, for every selected aggregate in the scripted checks |

**Tolerance.** The pointer hits an edge within max(6, stroke half-width + 3) screen px of the drawn centreline. That
is a policy value: a 12 px wide target, close to common pointer-target guidance. It was not tuned on these graphs.

## 6. Reporting

- p50 / p95 / p99 / max for every timing.
- Failed criteria stay in the report with their numbers.
- States that could not be measured (memory, environment) are listed as not verified.
