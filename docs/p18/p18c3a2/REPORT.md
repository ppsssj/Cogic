# P18-C3A2 — Hybrid routing quality refinement

## Verdict: **ROUTING_REFINEMENT_PARTIAL**

**What improved**
- **Crossings:** the refined mode cuts crossings against canonical on 7 of 8 live graphs at Symbol (−6 … −13 %),
  where C3A hybrid raised them on 6 of 7.
- **Hybrid's costs come down:** less overlap and fewer bends than hybrid on 6–7 of 8 graphs.
- **Through-node edges:** −25 … −63 % on 6 of 8 graphs.
- Anchors, relation meaning and renderer parity are kept.

**Not ready to become the default:**
1. **The selection + nudging batch is one synchronous task.** It takes 787 ms on the new holdout and 1,623 ms on vite,
   so a visible pause at the swap is likely on large states.
2. **On the new holdout, refined raises Symbol through-node edges from 0 to 4,** while its crossings stay level.
3. **Overlap is still above canonical** (+6 … +123 %).
4. **Most E2E suites stayed BLOCKED_ENV** (memory).

**Recommendation**
- Keep `canonical` as the default.
- Fix the batch (chunk it across idle slices) before the user decides between `canonical` and `refined`.
- Stop routing-only exploration here and hand the remaining spatial conflicts to C3B / C3C.

**Unchanged:** the default, node positions (none moved), analyzer, contract, GT, scorer, relations, anchor meaning,
trace, runtime debug, telemetry, version. No merge, no force push. #93 stays a research record.

## Base and state

**Branch:** `feat/p18c3a2-routing-refinement` from #94 (`c18dbb3`); draft PR onto `feat/p18c3-hybrid-routing`.
- **PR #94 before work:** draft, `mergeable: MERGEABLE`, `mergeStateStatus: CLEAN`. No conflict.

**Leftover processes from C3A**
- PID 19556 was `sh.exe /c/dev/p13/p18c3-e2e-retry.sh` and 18096 was `tail -F /c/dev/p13/p18c3-e2e-retry.log`.
  Both were verified by their command lines as mine (no PID-only decision) and stopped.
- Two more tails of my own E2E log were stopped the same way.
- No user process was touched.
- The new E2E run was a single pass, with no retry loop.

## Answers (spec §12)

**1. Does product nudging reduce overlap in real VS Code?**
- **A little.** Validated nudging is applied to only part of the routes that share a channel, for example Hono 37
  applied (failed: 13 crossings, 4 clearance) and vite 140 / 120.
- Lab R3 → R3n: overlap −3 … −12 %.
- Live, refined's overlap is below hybrid's on 6 of 8 graphs. That comes mostly from the guard keeping canonical
  routes, not from lanes.
- **Overlap stays above canonical.** Channels between boxes are too narrow for separate lanes (clearance failures).
  That is a layout limit.

**2. Does the through-node reduction survive crossing control?**
- **Partly.**
  - Lab, G2 keeps 16–63 % of R0's through-node edges removed, against 40–100 % without the guard.
  - Live: −25 … −63 % on 6 of 8 graphs.
  - **Holdout: no** (0 → 4).
- **The per-edge guard is myopic.** On Hono, R3 already lowered the graph's crossings, but G2 rejected 194 detours
  (2,896 avoided hits) because each added crossings against the routes decided before it.
- **G2's rule failed its own pre-declared test.** No grid point kept ≥ 75 % of G0's reduction. G2 = rate 2, cap 6 is
  a post-hoc choice, labelled and fixed before the holdout (CROSSING-GUARD-VALIDATION.md).

**3. Can bends be reduced?**
- **Somewhat.** Simplification cuts directional corners by 12–35 % against R3, and rounded corners / waypoints about
  ×4–9.
- Live bends are ×2–7.6 canonical, below hybrid on 7 of 8 graphs.
- **Simplification also raises overlap** on some graphs (shortcuts pull routes onto shared lines), so it is not free
  (ROUTE-SIMPLIFICATION.md).

**4. Are cost and memory acceptable?**
- **Candidate refinement is.** It is idle-sliced; the largest single edge took 35 ms (vite).
- **The batch is not.** It is a single 9–1,623 ms task.
- **Memory** is bounded by the state's edges; long-session memory was not measured.
- **The P18-C1 650-node transition p95 (25.8 ms vs 10 ms) stays open, not re-measured.**

**5. Are anchors, relation meaning and renderer parity kept?**
- **Yes.**
  - Every lab run (9 graphs × 2 levels × 10 variants) keeps every anchor and is NaN-free.
  - Stubs, lanes and same-card brackets are untouched.
  - WebGL / React Flow parity under refined is 37 / 37 (≤ 1 px).
  - Routing never moved a node; returning to a state gives identical routes.
- **Focus does not change lanes:** after a two-node Multi-Focus, the 37 Symbol routes were identical to the reference.

**6. Is it worth adopting refined as the default?** **Not yet.**
- Its crossing results are the first routing gain without a crossing cost, a real improvement on C3A.
- But the swap pause on large states, the holdout regression in through-node edges, and the remaining overlap need
  fixing or the user's acceptance first.

**7. Where does routing alone fail?**
- **Around large central class / interface cards** with many member rows in the root file's folder (Hono `Context`,
  query `QueryClient` and `types.ts` declarations, typeorm `DataSource`).
- **In narrow channels between them:** the busiest carry 100–200 runs.
- **In a few dense 512 px cells** where fallbacks concentrate.

These are spatial limits (P18-C3B-HANDOFF.md).

**8. C3B first candidates, as hypotheses to evaluate, not conclusions:**
- the top blocker cards per graph and their crowded channels:
  - Hono: `Context` and the interfaces in `context.ts`;
  - query: `QueryClient`, `types.ts`;
  - typeorm: `DataSource.ts` members;
  - synthetic-650: `src/f4`.
- Evaluate each candidate move with `affectedRoutes` → `routeBatch` → `evaluateRoutes` at graph level.

## Verification

| check | result |
|---|---|
| Unit tests | **339 passing** = 336 (C3A branch) + 3 new C3A2 tests (2 refiner tests rewritten for the new refiner); lint and typecheck clean; strict webview build passes |
| Lab | 9 graphs × 2 levels × 10 variants: all anchors kept, NaN-free |
| Live benchmark | 8 graphs × 3 modes × 3 levels, screenshots |
| Renderer parity (refined) | 37 / 37, 0 structure mismatches, ≤ 1 px |
| Live stability (refined) | levels, Auto SZ, Edge Focus, two-node Multi-Focus (asserted), Inspector, depth, root: no node moved, identical routes on return |
| **E2E focus-context** | **canonical 2 / 4**, failing first on "all groups expanded", the same as C3A hybrid's 2 / 4. **The failure is not caused by routing:** the suite expects a state the current product does not produce by default. The suite needs updating (not in this scope). refined: BLOCKED_ENV |
| E2E export-viewport, aggregate-inspector, trace-steps, trace-exit (both modes) | **BLOCKED_ENV**: memory preflight 1,924–2,015 MiB < 2,200 MiB. Not bypassed; nothing closed. (C3A had export-viewport 52 / 52 in canonical and hybrid.) |

## Unverified

- **Renderer fallback / Retry and Runtime Debug** under refined.
- **Long-session memory.**
- **The 650-node transition benchmark.**
- **Lane stability when relations are added after the swap.**
- **Live collapse → expand route identity:** a selection was still active, so routes were not comparable.
- **vite File in live:** measured before the batch swapped.
- **Trace, aggregate inspector and exports under refined:** blocked by memory.

## Documents

| file | content |
|---|---|
| NUDGING-ARCHITECTURE.md | settle-then-swap refiner, validated nudging, focus independence, cache |
| CROSSING-GUARD-VALIDATION.md | G0 / G1 / G2, the tuning, rejected detours and lost reduction, order sensitivity, holdout |
| ROUTE-SIMPLIFICATION.md | corners, waypoints, detour ratio, simplification effects |
| PERFORMANCE-RESULTS.md | timing model, live slices and batch, the batch defect, cache |
| LIVE-VERIFICATION.md | three-mode live metrics, parity, stability |
| P18-C3B-HANDOFF.md | where routing fails, blockers, channels, interfaces for C3B / C3C |
| `raw/`, `screenshots/`, `cogic-p18c3a2.vsix` | data, three-mode screenshots, verification VSIX |

## How to review

```powershell
powershell -File C:\dev\p13\p18-edge-audit\docs\p18\tools\c3-launch.ps1 -Workspace C:\dev\p11\projects\hono
```

In that window's settings set `"cogic.experimental.edgeRouting"` to `"canonical"`, `"hybrid"` or `"refined"`. The
canvas switches live.
