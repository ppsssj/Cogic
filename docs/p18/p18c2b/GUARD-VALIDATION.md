# P18-C2B — Guard validation (G0 vs G1)

**What was measured**
- The product module (`src/shared/relationOrder.ts`), not the lab copy. Before any guard run it was checked to give
  the same boxes as the P18-C2A2 lab C5-lite: 0 differences on 6 graphs.
- Lab measure: headless P18-B anchors and P18-C1 routes and metric (`layoutQuality.ts`). Profile aspect 1.6,
  revision 1.
- One order set, computed on the Symbol state and checked on Symbol, File and Folder.
- Raw data: `raw/lab/raw-c2b/*.json`. Tables: `raw/lab/raw-c2b/guard-tables.md`.

## Policies (fixed in code and in the spec before the holdout)

| policy | gates on every checked level |
|---|---|
| **G0** (P18-C2A2) | hard constraints and relation set; crossings ≤ C0; edges through unrelated boxes ≤ C0 |
| **G1** (strengthened) | G0 + bends ≤ 1.25 × C0 + 10 + bounding-box area ≤ 1.15 × C0 |

**Fallback:** full C5-lite orders → card orders only (B) → original (C0).

A candidate that places every box exactly where C0 does is "no change" and is not counted as accepted. This was added
after the first runs, when demo-d1's "B" turned out to be identical to C0. It does not change any decision on the
holdout; the holdout was re-run to check.

## Order of events (no tuning on the holdout)

1. The 7 known graphs were run with G0 and G1. They are tuning and validation graphs from P18-C2A / C2A2, so they are
   **not** independent evidence. query-client was the C2A2 holdout and is now known.
2. On those 7 graphs **the policy (G0) and the budget (≤ 1,200 relations, ≤ 900 cards) were fixed**, in
   `raw/lab/raw-c2b/PREREGISTRATION.md`.
3. **New holdout:** `excalidraw-scene` (excalidraw `packages/element`, `src/Scene.ts`, depth 2; 292 nodes, 626
   relations). It was chosen and its depth rule written before any C2B run on it.
   - Only its C0 measure timing (c2b-prof) ran before the note; no order or guard result was seen.
   - It was then run once with G0 and G1.

## Decisions (mode "guarded")

| graph | role | relations | G0 | G1 | why the improvement was rejected (first failing gates) |
|---|---|---|---|---|---|
| anchor-fixture | validation | 40 | C0 | C0 | C5-lite: Symbol through 14 → 24; B: Symbol crossings 322 → 324 |
| demo-d1 | tuning | 42 | C0 | C0 | C5-lite: Symbol crossings 138 → 143; B: no change |
| demo-d2 | tuning | 64 | C0 | C0 | C5-lite: **Folder** crossings 101 → 135 (Symbol was −29.9 %); B: Symbol 431 → 435 |
| hono-context | validation | 675 | **B** | C0 | G0: C5-lite Symbol crossings +59 %. G1: B bends 238 → 668 (> 1.25 × 238 + 10) |
| query-client | C2A2 holdout (known) | 942 | **C5-lite** | C0 | G1: area +23.6 % (> 1.15 ×) |
| synthetic-650 | tuning | 1,266 | C0 (budget) | C0 (budget) | without budget: through 1,063 → 1,070 / 1,092 |
| vite-server | validation | 4,849 | C0 (budget) | C0 (budget) | without budget: crossings +6.9 % / +7.0 % |
| **excalidraw-scene** | **new holdout** | 626 | **C0** | **C0** | C5-lite: Symbol through 429 → 473, Folder through 4 → 5; B: Symbol through 429 → 470 |

**Counts over the 8 graphs:**

| policy | C5-lite | B | C0 |
|---|---|---|---|
| **G0** | 1 | 1 | 6 (including 2 by budget) |
| **G1** | 0 | 0 | 8 |

**Surviving improvements.**
- **G0** keeps two:
  - query-client: Symbol −9.3 % crossings, −10.7 % through, −12.7 % length, bends 330 → 308, but area +23.6 %;
    File −7.8 % crossings.
  - Hono B: Symbol −11.4 % crossings, −25.2 % through, −5.1 % length, area −6.8 %, but bends 238 → 668 (+181 %).
- **G1** removes both.
- **The new holdout keeps nothing under either policy.**

## The holdout in detail: improvements the guard does not let through

| level | candidate | crossings | through | bends | length | area | aspect |
|---|---|---|---|---|---|---|---|
| Symbol | C0 | 26,618 | 429 | 164 | 2,436,319 | 102.1 M | 1.72 |
| Symbol | C5-lite | **−13.1 %** | **+10.3 %** | 112 (−32 %) | **−37.7 %** | **−36.3 %** | 1.60 |
| Symbol | B | −18.8 % | +9.6 % | 120 | −25.2 % | −18.5 % | 1.49 |
| File | C5-lite | −31.1 % | −5.6 % | 14 | −15.6 % | 0 | 1.77 |
| Folder | C5-lite | −21.2 % | +25 % (4 → 5) | 0 | −26.5 % | 0 | 1.58 |

On the holdout, C5-lite improves crossings, length, area and bends at Symbol, and crossings at every level. It is
rejected only because 44 more edges pass through an unrelated card, row or header at Symbol, and one more at Folder.
G0 treats through-node edges as a hard "no worse" gate, as P18-C2A2 defined it.

**The threshold was not changed after seeing this.** Whether "+10 % through-node edges for −13 % crossings and −38 %
length" is acceptable is a readability judgement for the user's visual review, not something to tune now.

## Why the shared order set costs some lab wins

C2A2 measured C5-lite **per level**, with independent orders for File and Symbol. The product computes one order set
and checks it on every level, so the levels cannot disagree.

That removes improvements where one level gets better and another worse:
- **demo-d2:** Symbol −29.9 %, but Folder +33.7 % → C0.
- **Hono:** C5-lite Symbol +59 %, File +45 % → B.

This is the consistency the spec asks for ("레벨별 독립 최적화로 인한 충돌 금지"). The price is that C2A2's per-level
results do not carry over.

## G1 is not the better policy

G1 keeps **no** improvement on any of the 8 graphs, including both G0 survivors. G1's two extra gates reject
exactly the trade-offs C5-lite makes:
- the Hono B fallback straightens member routes into more bends;
- query-client packs into a wider box.

With G1 the integration would ship code that always falls back. **G0 is the product policy.** Bends and area are
reported, not gated.

## What this means for adoption

See REPORT.md:
- Under the policy fixed before the holdout, the guarded layout changed **1 of 8** lab graphs fully (C5-lite) and 1
  partly (B), and **none** of the new holdout.
- The guard works as a safety net: no accepted result is worse than C0 in crossings or through-node edges on any
  level.
- But it rarely lets anything through.
