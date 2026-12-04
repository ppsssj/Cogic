# P18-C2A — Relationship-aware compound layout experiment: summary

**Verdict: LAYOUT_EXPERIMENT_PARTIAL**

- **Base:** `feat/p18c1-shared-geometry` @ `1d57c7d`, product `4099bf7`, release baseline `v0.1.0`.
- **Branch:** `research/p18c2a-layout-lab`.
- **Product code: unchanged.** No layout replacement, routing, analyzer, contract, GT, trace, telemetry or dependency
  change. No PR merged, no deploy, no process killed.

## What was done

1. **Current layout traced in code (01).**
   - Root cause: the order of file groups, sub-folders and top folders is **alphabetical and ignores all relations**.
   - Card order inside a file sees only top-level, non-dataflow intra-file relations. It misses the member-row
     relations, which are most relations.
   - Long, crossing edges follow from that, plus non-obstacle-aware routing (C3).
2. **47 vs 98 explained (01).**
   - Two definitions: P18-B counts cards only, in screen space; P18-C1 counts cards + member rows + group headers, in
     world space.
   - C2A fixes one definition: P18-C1 `measureGeometry`.
3. **Layout lab** (`docs/p18/layout-lab`).
   - A copy of the product layout with order hooks; identity with the product layout: 0 box differences on 6 graphs × 2
     levels.
   - Real analyzer graphs, real sizes, member rows, P18-B anchors and port ordering, P18-C1 routes and metrics.
   - Candidates change only orders inside real containers.
4. **Candidates:** C0 baseline, C1 layered (own Sugiyama), C2 barycenter ± greedy swap, C3 FR force (5 seeds), C4
   semantic-weighted force (6 presets + sensitivity), C5 hybrid (C1 cards + C2 groups). 156 benchmark runs, plus the stability and ablation runs. Results in 04.
5. **Graphs:**
   - tuning: demo d1 / d2 and synthetic-650;
   - validation, held out: anchor-fixture, Hono `context.ts` (255 / 675), Vite server (1,371 / 4,849).
6. **Stability (05):** level change, collapse, resize, depth growth; recompute vs sticky orders.
7. **Ablation (04):** card order vs group order.
8. **Libraries (02):** LICENSE files read at the source.

   | library | licence | version |
   |---|---|---|
   | ELK.js | EPL-2.0 | 0.12.2 |
   | fCoSE | MIT | 2.2.0 (2023) |
   | MSAGL.js | MIT | 1.1.25 |

9. **Playground** (`layout-playground/index.html`):
   - choice of graph, level and aspect; two candidates side by side with one camera;
   - weight sliders and presets; iteration stepping; Fix A / B (freeze); Fit;
   - metrics table and JSON export.
   - It runs the same lab code; its numbers match the batch runner.

## Main results

- **Hard constraints held in every run:**
  - 0 node and 0 group overlaps;
  - the relation id set is unchanged;
  - membership and member-row order are unchanged.
- **No candidate beats the baseline everywhere.** Each has a validation graph where it is clearly worse, so the best
  algorithm cannot be picked from the numbers alone.

**Best results by area:**

| area | result |
|---|---|
| File level | **C5 hybrid / C2 swap**: 11–12 wins vs 4–5 losses out of 18 comparisons. Hono File: −31 % crossings, −22 % length, −17 % through-node edges. |
| Symbol level | **C4 rawSum**: 10 / 3, e.g. Hono −18 % crossings and −45 % length, but **seed- and weight-sensitive**. Hono force crossings range −9 … +66 % by seed; presets range −18 … +114 %. |
| Regression-free part | **member-aware card order** (C5 card part): Hono −10 % crossings, −17 % through-node edges; ≈ 0 elsewhere |

**Failures and side effects:**

| candidate | problem |
|---|---|
| C2 swap | Hono Symbol +92 % crossings |
| C1 | Vite +21 % |
| C5 Symbol | area +23 %, min card gap 80 → 32 px |
| all candidates | bends up |

**Stability.** Recomputing any relation-aware candidate on a level change or collapse reorders up to 70 % of pairs.
**Sticky per-container orders** keep 100 % of the order in every scenario, so stability is solved by the integration,
not by the algorithm.

## Why PARTIAL

1. **ELK.js, fCoSE and MSAGL were not run.** C1 and C3 are own implementations of their families, with no installs and
   the product dependencies untouched. A real ELK run needs a separate lab `package.json` and approval of the install.
2. **Measured headless, in world space, on lab layouts.** Absolute values differ from the live P18-C1 numbers (fixture
   322 vs 159 crossings) because of the aspect at first draw and the drawn-CSS heights. The live baseline
   (159 / 120 / 3,253) was **not** re-measured in this phase; comparisons are within the lab only.
3. **Peak memory was not measured reliably.** The heap deltas are GC noise.
4. **Not measured by script:** Multi-Focus / Edge Focus, root change and Inspector resize. They are argued from the code
   in 05.
5. **The user's visual choice is pending.** Per the brief, the best algorithm is not presumed.

**Still open from P18-C1:** 650-node p95 25.8 ms vs the 10 ms target (P18-F / pre-C3), unchanged here.

## Decision requested

From 06; compare in the playground first.

| option | content |
|---|---|
| **A (recommended)** | C5-lite: group order (barycenter + swap, uniform / degreeNorm, log) + member-aware card order with product gaps; sticky orders; a keep-better guard per container |
| **B** | member-aware card order only |
| **C** | no layout change in C2B; go to C3 routing first |
