# P18-C3B — resumable refined batch, obstacle-model fix, edge-aware local layout (lab)

## Verdicts

- **BATCH_FIX_PARTIAL**
- **LOCAL_LAYOUT_PARTIAL**

**Batch fix.**
- The select + nudge batch is now resumable. Its result is identical to the synchronous one on every edge of 8 graphs,
  and the swap still happens once.
- Live, no long task above 50 ms remains on any of 9 graphs (C3A2: single 192–1,623 ms tasks).
- **Partial because:**
  - a slice is 8 ms plus one step (max slice 18.7 ms live);
  - one step on the full headless vite graph still takes 108 ms;
  - the swap frame itself was not timed separately.

**§13 (typeorm 0 → 4 through-node regression): fixed.**
- **Cause, measured live:** the routing model put group headers where the old compatibility style draws them. Both
  renderers draw them with `.cgDesign` inside the group at its top-left.
- **Result:** typeorm refined at Symbol now has 0 through-node edges (was 4), and fallbacks fell 49 → 0. After the fix,
  refined raises through-node edges on no graph.

**Local layout.**
- The lab pipeline works, and every hard constraint held on every graph.
- At the pre-registered 10 s budget, local moves:
  - gave −0.2 … −10 % through-node edges on 6 / 10 graphs, and nothing on 4;
  - found **nothing on the new holdout**;
  - found **nothing on any graph at product budgets (≤ 500 ms)**.
- A post-hoc 120 s run found one move on the holdout worth −19 % through-node edges. It removes a route bus riding a
  card border, a narrow effect.
- **No review-only product mode is proposed.**

**Unchanged:**
- the default (`canonical`);
- node positions in the product;
- analyzer, contract, GT, scorer;
- relation ids, anchor meaning, Trace, Runtime Debug;
- the version.

No merge, no force push. #93 stays a research record.

## Base

- Branch `feat/p18c3b-local-layout` from #95 (`2baf510`). Draft PR onto `feat/p18c3a2-routing-refinement`.
- **Commits:**
  - `fccb382` resumable batch (Phase 1);
  - `e194968` §13 header model;
  - the local-layout lab and docs commit.

## Answers

**1. Is the synchronous bottleneck fixed?**
- **Largely.** The whole-state batch no longer runs as one task.
- **Live, on 9 graphs:**
  - 0 long tasks above 50 ms;
  - max frame gap 17–25 ms on everything up to synthetic-650, and 51 ms on vite, where canonical itself has 58 ms;
  - batch work of 14–1,851 ms spread over 2–185 slices, with the canonical routes drawn until the single swap.
- **Not fully:**
  - slices exceed 8 ms by one step (8.7–18.7 ms live);
  - the full headless vite graph has a 108 ms step (one huge channel or one long route);
  - the swap frame was not separated.
- Total compute did not fall. It is spread, not reduced.

**2. Do small node moves make edges more readable?**
- **Slightly, and only where a blocker sits on a route bus.**
  - With canonical routes, the best moves cut through-node edges by 0.2–10 % and crossings by 0–3.5 %.
  - Length, overlap and bends stay equal or fall a little.
- **The biggest single effect** (new holdout, 120 s sensitivity, −19 %) is a tall card moved 64 px off a route bus
  that ran along its border. A real but narrow improvement.

**3. Does it beat routing alone?**
- **No.** Refined routing alone gives −15 … −64 % through-node and up to −16 % crossings.
- Layout plus routing beats routing alone by 0.2–4.6 points of through-node on 6 / 10 graphs, and by up to 4 points of
  crossings (hono).
- The two add up, but layout is the minor term.

**4. Can length, bends and overlap all be reduced?**
- **Not together against canonical.**
  - Local moves never raised them, because accepted moves had to keep length ≤ +1 %.
  - Refined routing raises overlap (+0.3 … +73 % lab, +8 … +254 % live) and bends, and the moves do not offset this.
- Only the small demo moves under canonical routing lowered all three, by 0.1–15 %.

**5. Are hierarchy and stability kept?**
- **Yes:**
  - every accepted move kept parent membership, interior bounds, the 32 px sibling gap, sizes, rows, relations and
    anchors (`hard` checks all true);
  - groups moved with their children;
  - the area is unchanged.
- **Routing stability is unchanged:** results are identical to C3A2's synchronous batch, and no node moves in the
  product.
- Product stability of moved layouts (levels, Auto SZ, expand / collapse, focus, root / depth, camera) was **not
  tested**, because nothing was integrated.

**6. Is the cost product-viable?**
- **The resumable batch: yes for live states**, but the large-step tail still needs work.
- **Local layout: no.**
  - About 250 ms per candidate on hono, and more than 1 s on the largest graphs.
  - Zero accepted moves at 50 / 100 / 250 / 500 ms on every graph.
  - Up to 3 GB lab memory on vite, including the baselines.

**7. Is C3C worth doing?**
- **Yes, but aimed at routing, not layout.** The remaining costs are refined routing's overlap and bends in shared
  channels.
- **Next steps** (P18-C3C-HANDOFF.md):
  - channel-aware detours;
  - lanes sized to the channel;
  - bundling;
  - "bus on border" detection;
  - finish splitting the long steps;
  - drawn header widths.
- Local moves are not recommended for the product.

## Verification

| check | result |
|---|---|
| Unit tests | **341 passing**: C3A2's 339 plus 2 new tests (resumable batch equivalence; header obstacle placement). Lint and typecheck are clean, and the strict webview build passes. |
| Batch equivalence (lab) | identical routes on every edge of 8 graphs, 1 swap each, before and after the §13 fix |
| Live benchmark | 9 graphs × canonical / refined × Symbol / File / Folder, measured after each view's swap, with screenshots |
| §13 live probe | before the fix, 4 / 4 hits were the `src/util` header; after, 0 hits. Drawn vs modelled header coverage was measured. |
| Local-layout lab | 10 graphs, pre-registered policy; incremental vs full: crossings 98 / 98, through-node 95 / 98 (the 3 differ by definition); hard checks all true |
| E2E: export-viewport, trace-steps (refined) | **52 / 52** and **20 / 20** |
| E2E: trace-exit | 17 / 19 in **both** refined and canonical (same two failures) |
| E2E: aggregate-inspector | 2 / 6 in **both** refined and canonical |
| E2E: focus-context | 2 / 4 in **both** refined and canonical |

The trace-exit, aggregate-inspector and focus-context failures are identical in both modes, so routing is not the
cause. focus-context and aggregate-inspector fail first on "all groups expanded": the suites expect a default the
current product does not have, so they need updating (outside this scope). trace-exit fails on the graph shown after a
re-analysis and on a missing `/src/app` folder.

Memory preflight passed (free 2,644 MiB at start); nothing was bypassed.

## Unverified

**§15 items not retried:**
- the refined renderer fallback / Retry and Runtime Debug;
- long-session memory;
- lane stability when relations are added after the swap;
- live collapse → expand route identity;
- the 650-node transition p95 (25.8 ms).

**Retried:**
- **vite File after the swap.** Now measured after the swap: refined 376 → 171 through-node edges.
- **The refined export and Trace E2E.** export-viewport and trace-steps pass.
- **The focus-context suite.** It still fails identically in both modes, so it does not show that Focus works.

**Other open items:**
- The swap frame's own cost (route-key and GPU mesh rebuild) was not separated.
- Stability of a moved layout across product states was not tested (not integrated).

## Documents

| file | content |
|---|---|
| ROUTING-BATCH-FIX.md | resumable batch, equivalence, slice and step timings |
| LOCAL-LAYOUT-ARCHITECTURE.md | the local-move pipeline, constraints, incremental evaluation, harness fixes |
| BLOCKER-AND-CHANNEL-ANALYSIS.md | §13 cause and fix, the blockers the search selected, why local moves are limited |
| MOVE-CANDIDATE-VALIDATION.md | search outcome, budgets, incremental vs full, sensitivity |
| LAYOUT-ROUTING-2X2-RESULTS.md | L0 / Lopt × R0 / R3q on 10 graphs, and the holdout reading |
| STABILITY-AND-PERFORMANCE.md | live quality and timing after both fixes, stability, lab cost |
| P18-C3C-HANDOFF.md | what C3C should do, interfaces, open items |
| raw-live/, raw-probe/ | live JSON, §13 probe data |
| (desktop) layout-playground/, screenshots/ | 2×2 SVG playground, lab PNGs, live screenshots |
