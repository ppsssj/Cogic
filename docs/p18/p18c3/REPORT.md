# P18-C3A — Selective obstacle-aware hybrid edge routing

## Verdict: **ROUTING_PARTIAL**

**What works**
- A selective hybrid router keeps the canonical route whenever it is clear. Otherwise it tries a local detour, then a
  bounded orthogonal search, then keeps the canonical route with the reason.
- It is integrated behind the hidden setting `cogic.experimental.edgeRouting` = `canonical` (default) | `hybrid`.
- Node positions are never changed. Anchors, relation IDs and lanes are kept.
- WebGL, React Flow and the SVG export share one route (parity 37 / 37, ≤ 1 px).

**The gain in real VS Code is real but mixed**
- **Better:** edges through unrelated cards, rows and headers −27 … −100 %; obstacle intersections −29 … −100 %.
- **Worse:**
  - **overlap +30 … +148 %;**
  - crossings −20 … +24 % depending on graph and level;
  - length +6 … +13 %;
  - many more (rounded) bends.

**Recommendation:** keep canonical routing as the default. Offer `hybrid` for the user's visual review. Before any
default change, add the two limited improvements the data points to (below).

**Unchanged:** the product default, layout (Option C kept), analyzer, contract, GT, scorer, relations, anchors' meaning,
trace, runtime debug, telemetry, version. No dependency added. No PR merged.

## Base and #93

**Branch:** `feat/p18c3-hybrid-routing` from **#92** (`6673c79`), as the spec prefers. Draft PR onto #92's branch.

**PR #93 (P18-C2B) is a research record, not merged.** Its product code is not in this branch:
- no relation orders, layout worker, layout setting or order cache;
- no `layoutQuality.ts`.

Only two things were taken from C2B:
- the equal-valued fast geometry counting idea, rewritten inside `obstacleRoute.ts` and covered by tests;
- the live review tools, adapted as `c3-*`.

**Why branch from #92:** the layout decision is Option C. Branching from #93 would have carried the experimental layout
worker, setting and cache into the product line.

## Baseline (same graphs, layout, profile, IDs; P18-C1 `measureGeometry` definition)

- **Lab** (headless P18-B / C1 reproduction, aspect 1.6): ROUTING-COMPARISON.md, R0 rows. For example, Hono Symbol:
  448 edges pass unrelated obstacles (3,742 card, 35 row, 73 header hits; 175 own re-entries).
- **Live** (isolated VS Code, default views): LIVE-VERIFICATION.md, canonical columns. For example, Hono Symbol: 98
  through-node edges of 198.
- **Not mixed with P18-A / B / C1 figures**, which came from other graphs and definitions.

## Answers

**1. Which candidate?**
- **R3**: reuse → local detour (R1) → bounded orthogonal search (R2) → keep R0.
- R1 alone is weak. R2 does most of the work.
- Channel-share costs were rejected: they lost the through-node gains.
- Channel nudging (R3n) helps overlap in the lab but needs a batch step. It is **not in the product yet**.

**2. How much better?** Lab Symbol, R3n:
- through-node edges −71 … −100 % on small and medium graphs; −86 % on the new holdout; −82 % on 650; −39 % on vite;
- own re-entries −70 … −100 %.

Live hybrid (R3, no nudging): through-node edges −27 … −100 %.

**3. What got worse?**
- **Overlap** (live +30 … +148 %): orthogonal detours share obstacle-boundary channels.
- **Crossings:**
  - Symbol: +5 … +24 % on 6 of 7 live graphs (vite −5 %);
  - File: −5 … −20 % on Hono, query, the holdout and vite.
- **Length** +6 … +13 %.
- **Bends:** each rounded corner counts.
- **Fallbacks** (no acceptable improvement): 22–59 % of the live edges that had hits.

**4. Reuse, detour, search and fallback shares** (live, Symbol)
- reuse, including same-card brackets: 8–50 %;
- detour 13–30 %;
- search 3–35 %;
- fallback 16–49 % of all drawn edges.

Per graph: `raw/live/live-tables.md`.

**5. Cost and scale**
- **Lab, per state:** 0.5–0.7 s (medium graphs), 1.9 s (650), 5.3 s (vite).
- **Live:** 21–112 ms of refinement on small and medium states; 1.6 s on vite. It is spread over ≤ 6 ms frame budgets
  and 8 ms idle slices, and it never runs during transitions.
- **The P18-C1 650-node transition p95 (25.8 ms vs 10 ms) stays open:**
  - routing does not run in transitions;
  - the C1 benchmark was not re-run.

**6. Stability**
- Routing never moved a node.
- A state always returns with identical routes: level round trips, Auto SZ, depth and root round trips.
- Edge Focus and Multi-Focus (two nodes, asserted) and Inspector resize do no routing work beyond showing edges.

**7. Is it worth making the default? Not yet.** The hybrid router fixes what users notice first: lines through cards
and method rows. But the extra overlap and the extra crossings at Symbol are visible costs.

**Limited improvement recommended next (inside C3A's scope, no new algorithm):**
1. **Bring channel nudging into the product.** It needs a batch per state: the refiner already has every route once
   the queue drains. In the lab it cut overlap by 11–28 % against R3.
2. **Crossing-aware acceptance.** Reject a detour that adds more than k crossings with already-drawn routes.
   `evaluateRoutes` and the index already give the counts.

Re-measure live after both. Then let the user decide on the default.

## P18-C3B / C3C readiness (spec §15)

Reusable without moving any node (ROUTING-ARCHITECTURE.md, "Interfaces"):
- blockers per edge (node / group ids);
- crossing positions;
- the spatial index and per-cell signatures;
- route corridors;
- `affectedRoutes` for a moved box;
- `RouteRefiner.next` for local re-routing;
- `evaluateRoutes` for quality and cost.

**Planned**
- **C3B (edge-aware local layout):** propose small box moves for the top blockers, evaluate with these interfaces, keep
  only improving moves.
- **C3C (joint optimization):** iterate layout proposals and routing under one quality and cost budget.

## Verification

| check | result |
|---|---|
| Unit tests (this branch) | **336 passing** = 327 existing (#92) + 9 new P18-C3A; lint and typecheck clean (extension and the stricter webview build) |
| Lab invariants | 128 runs: NaN-free, every anchor kept |
| Live benchmark | 7 graphs × 2 modes × 3 levels, screenshots |
| Renderer parity (hybrid) | 37 / 37, 0 structure mismatches, max 1 px |
| Live stability | demo-d2: levels, Auto SZ, Edge Focus, two-node Multi-Focus, Inspector, collapse → expand, depth, root (LIVE-VERIFICATION) |
| **E2E export-viewport** (JSON / SVG / JPG export, viewport kept) | **52 / 52 hybrid, 52 / 52 canonical** (React Flow renderer, which the suite reads) |
| E2E focus-context | hybrid 2 / 4 (not attributed); canonical BLOCKED_ENV |
| E2E aggregate-inspector, trace-steps, trace-exit | **BLOCKED_ENV** in both modes (memory preflight 1,900 MiB < 2,200 MiB; nothing bypassed) |

## E2E details

- The suites read React Flow's DOM; they predate WebGL as the default renderer. With the default renderer they wait
  for React Flow nodes that never appear, so they were run with the React Flow renderer. The shared refiner makes
  React Flow draw the hybrid routes.
- Each suite has a free-memory preflight (2,200 MiB). It was **not bypassed**, and no user process was closed.
- Suites stopped by it are **BLOCKED_ENV**, meaning unverified, not passed.

**Retry**
- focus-context canonical, retried after waiting 600 s for memory: **stopped again by its memory preflight**.
- I stopped further retries. A retry would open E2E VS Code windows by itself whenever memory freed up.

**Final E2E status**

| suite | hybrid | canonical |
|---|---|---|
| export-viewport (JSON / SVG / JPG export, viewport kept) | **52 / 52** | **52 / 52** |
| focus-context | 2 / 4 (a node click timed out) | BLOCKED_ENV |
| aggregate-inspector | BLOCKED_ENV | BLOCKED_ENV |
| trace-steps | BLOCKED_ENV | BLOCKED_ENV |
| trace-exit | BLOCKED_ENV | BLOCKED_ENV |

**focus-context hybrid 2 / 4 is not attributed:** without a canonical run on the same machine state, it cannot be told
apart from a pre-existing suite or environment problem. The failing step clicks a React Flow node titled `process`
and times out; the routes do not change nodes.

**Trace and Runtime Debug** are therefore unverified end to end in this phase.

## Unverified

1. The P18-C1 transition benchmark under hybrid mode (650 nodes, all groups open).
2. Long-session memory.
3. Runtime Debug and renderer fallback / Retry live under hybrid mode. Code paths: the refiner survives a scene
   rebuild; nothing in recovery was changed.
4. Temporary obstacle passes during transitions (ghost edges and moving ends are drawn canonical).
5. Readability: needs the user's visual review in the isolated profile (below).

## How to review

```powershell
powershell -File C:\dev\p13\p18-edge-audit\docs\p18\tools\c3-launch.ps1 -Workspace C:\dev\p11\projects\hono
```

- This opens a separate VS Code instance with its own profile (`C:\dev\p13\p18c3-review`); your own windows are not
  used.
- In that window's settings set `"cogic.experimental.edgeRouting": "hybrid"` (or `"canonical"`). The canvas switches
  live.
- Verification VSIX: `cogic-p18c3.vsix`.
