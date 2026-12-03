# P18-C3C — routing congestion reduction and adaptive class geometry

## Verdicts

| phase | verdict | one line |
|---|---|---|
| 1. Remaining batch bottlenecks and obstacle model | **PERF_PARTIAL** | Batch units are ≤ 1.3 ms live and identical to C3B, and headers use their drawn width. One candidate's refinement, the vite swap frame (39 ms) and the 650 transition p95 (27.1 ms) remain. |
| 2. Congestion-aware routing | **CONGESTION_PARTIAL** | R4-A is adopted in `refined`: unrelated-relation overlap −4 … −81 % (lab). Total overlap falls only 0.3–11 % and stays well above canonical. R4-B and R4-C fail; no bundling (R4-D). |
| 3. Adaptive class geometry | **GEOMETRY_NOT_ADOPTED** | Two columns raise text scale by up to 30 % where one tall class dominates, but crossings rise in most runs. S2 picks the same classes as S1 there. Exploration stops, per the spec. |

**Default unchanged** (`canonical`). `refined` is ready for the user's visual review (FINAL-ROUTING-DECISION.md).

**Unchanged:**
- analyzer, contract, GT, scorer;
- relation ids and meaning, anchors' meaning, Trace, Runtime Debug;
- version, Marketplace.

No merge, no force push. #93 is not reintegrated.

## Base and commits

Branch `feat/p18c3c-congestion-geometry` from #96 (`176fe6f`). Draft PR onto `feat/p18c3b-local-layout`.

| commit | phase |
|---|---|
| `85ee899` | Phase 1: crossing grid, resumable units, drawn header widths, swap-frame instrument |
| `c89bd9f` | Phase 2: R4-A adopted; R4-B / R4-C lab options; holdout; harnesses |
| `92edd5e` | Phase 3: lab only; two-column geometry |
| (docs commit) | live verification, harness `EDGE_ROUTING`, reports |

## Answers (spec §9)

**1. Are the remaining synchronous bottlenecks gone?**
- **Mostly.**
  - The crossing grid was the real cost: 80 % of batch work on vite.
  - Packed, versioned, stamped cells and resumable chunks cut batch work by 22–52 % with identical routes (9 / 9
    graphs, hash-equal to C3B).
  - Live, the largest batch unit is 0.7–1.3 ms (C3B: up to 15.2 ms), and there are 0 long tasks on 9 graphs.
- **What remains:**
  - one candidate's refinement as a single unit (≤ 9.3 ms live, ≤ 29.5 ms on the headless vite graph);
  - slices that end one unit past 8 ms (max 14.5 ms live);
  - the swap frame (2–17 ms, vite 39 ms);
  - major GC in the lab process.
- **The 650-node transition p95 is unchanged** (27.1 ms, target 10). It is a separate path that C3C did not touch.

**2. Can congestion and overlap be reduced?**
- **Partly.**
  - Total overlap is 75–99.7 % fans that share an endpoint, which read as one bundle.
  - R4-A spreads detours per edge without coupling routes. Unrelated-relation overlap falls **−81 % demo-d2,
    −32 % query, −17 % excalidraw, −6 % hono, −4 % datefns** (holdout).
  - Live, overlap falls against C3B refined on 6 of 8 comparable graphs (demo-d2 −20 %).
- **Total overlap stays well above canonical** (live +10 … +220 %). The remaining overlap sits in channels too narrow
  for lanes; R4-B shows lanes are rarely possible there.

**3. Is the through-node reduction kept?**
- **Yes.** Live through-node edges are never above canonical. At Symbol they are −28 … −73 % on the large graphs.
- typeorm stays at 0, so §13 does not regress.
- Against C3B refined: query 31 → 19, vite 293 → 314 (+7 %), the rest equal or ±2.
- R4-A's lab cost on through-node edges is ≤ +2.4 % (query).

**4. Do two-column classes make a more readable graph than one column?**
- **Not in general.**
  - Text scale rises by up to 30 % only where one very tall class sets the graph height (SelectQueryBuilder,
    EntityManager).
  - Crossings rise in about 4 of 5 runs (median +9 … +13 %).
- **Cause:** a right-column member must reach left-side partners across a card that is now twice as wide.
- **The single clear win** is EntityManager at aspect 1.6: through-node −6 %, crossings −13 %, own-row crossings
  −67 %. It does not generalise.

**5. How do class height and width affect the outer layout?**
- The existing adaptive layout absorbs them once columns advance by their widest card. Without that change a 481 px
  class would overlap its neighbour. There were 0 overlaps and 0 containment breaks in 96 runs.
- **Height:** the graph height falls when a tall class sets it.
- **Width:** a wider card pushes the file wider. The file's aspect moves towards the target in S2 by construction,
  but the routing around the wider card gets worse.

**6. What would product integration of two columns cost?**
- **Decision and layout are cheap:** S2 decides in ≤ 1.7 ms and the layout takes ≤ 4 ms.
- **Integration is one phase across both renderers:**
  - size spec;
  - width-aware columns;
  - React Flow card grid and handles;
  - WebGL probe, child boxes and anchors;
  - left brackets;
  - obstacles, export and tests.
- **Not proposed**, given answer 4.

**7. Is refined routing good enough to be the default?**
- **Not yet, and that is the user's call.**
  - It is consistently better on through-node edges and crossings.
  - Its batch no longer blocks, and it keeps every anchor and relation.
  - It still costs overlap, bends and length (the Pareto trade-off in PARETO-TRADEOFF.md), which should be weighed
    on screen.
- **Recommendation:** run the visual review in `refined` on real projects. If accepted, flip the default in a
  separate change. FINAL-ROUTING-DECISION.md documents the routing contract for P18-D / E / F / G.

## Verification

| check | result |
|---|---|
| Unit tests | **345 passing**: 341 + 4 new (packed grid = brute force; drawn header width; R4-A determinism and independence; R4-C border move). Lint and typecheck are clean; the strict webview build passes. |
| Batch equivalence | identical final routes to C3B on 9 graphs (hash); sliced = sync; 1 swap |
| Header parity | WebGL vs React Flow drawn headers within 0.03 px (14 / 14); the SVG export uses React Flow's DOM |
| Live benchmark | 9 graphs × 2 modes × 3 levels after each view's swap; long tasks, frame gaps, swap frame. The first demo-d2 attempt hit a harness timeout (`fill`) and passed on rerun. |
| Phase 2 lab | pre-registered rule, 9 graphs including the new holdout (date-fns) |
| Phase 3 lab | 8 graphs × 4 profiles × 3 shapes × 2 routings; 0 hard violations |
| E2E (refined) | export-viewport **52 / 52**, trace-steps **20 / 20** |
| E2E failing in canonical too | **root cause found:** Auto Semantic Zoom folds groups after the suites' expand + fit. With SZ off, focus-context goes 2/4 → **55/56**, aggregate-inspector 2/6 → **18/19**, trace-exit 17/19 → **18/19**. Remaining: a stale `external:` expectation (focus-context), a covered badge click (aggregate-inspector) and a missing `/src/app` folder (trace-exit; cause not established). No assertion was relaxed. |
| webgl-compare | 650 check 16: transition rebuild p95 **27.1 ms** (not solved); check 43 canonical and **refined**: pass (renderer switch / fallback, determinism, memory over 10 round trips); Runtime Debug canonical and **refined**: ok |

**Memory preflight.** It was never bypassed. Two suites hit it once while the Phase 3 lab was running and were rerun
later. No user process was touched: only my own lab node processes, verified by their command lines, were stopped.

## Unverified

- **Lane stability when a relation is added after the swap.**
- **Collapse → expand route identity, live.**
- **Long-session memory** beyond check 43's 10 round trips.
- **The swap frame's GPU raster time.** Only CPU rebuild and submit are measured.
- **Two failing E2E checks** whose cause was not established (aggregate-inspector badge click, trace-exit
  `/src/app`).

## Documents

| file | content |
|---|---|
| ROUTING-PERFORMANCE.md | Phase 1: profile of the batch units, crossing grid rewrite, header widths, swap frame |
| CHANNEL-OPTIMIZATION.md | Phase 2: diagnosis, R4-A / B / C / D, pre-registered decision |
| CLASS-GEOMETRY-EXPERIMENT.md | Phase 3: S0 / S1 / S2, geometry, results, integration cost |
| PARETO-TRADEOFF.md | trade-offs across routing, geometry and performance |
| LIVE-VERIFICATION.md | live benchmark, timing, E2E root causes, webgl-compare |
| FINAL-ROUTING-DECISION.md | decision and the routing contract for P18-D / E / F / G |
| raw-phase1/2/3/, raw-live/ | data |
| (desktop) layout-playground/, screenshots/ | Phase 3 playground (aspect 1.6), lab crops, live screenshots |
