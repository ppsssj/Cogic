# P18-C2A2 — 02 Direct coordinate compound layout (RQ1)

## Method

**C4-Order (reproduction of C2A)**
- Same force simulation as C2A: `forceOrder`, seeded.
- The resulting coordinates give only an order per container; the product packer places the cards.

**C4-Direct**
- Same simulation inputs, same seeds, same parameters, same weights. Code: `src/lab2.ts directForce`.
- The **coordinates themselves** become the desired centres:
  1. **cards:** a simulation per file (120 iterations). External attraction comes from every partner's current centre.
  2. **groups:** a simulation per folder and at the top level (150 iterations). External attraction comes from
     relation pairs with one end inside, using raw kind weights.
  3. **constraints** via `compose()`, deepest container first:
     - pairwise card legalization with product gaps (cards 80 / 32 px);
     - group padding and minimum sizes from the product (file 28 / 124 top, minimum 396 × 342; folder 34 / 122 top,
       minimum 420 × 188);
     - group legalization (folder items 170 / 180, top 220 / 220);
     - top-down placement.
- **Variant +compact (S5):** shrink desired centres 50 % toward the container centroid, then legalize; 3 rounds. Added
  because free coordinates blew the area up (Hono 36×).

**Hard constraints, checked on every row by `hardCheck`:**
- containment, sizes unchanged, ownership, no overlaps;
- relation ID set equal to C0.

**Result: 1,064 of 1,064 layout rows pass all hard constraints**, with the relation set unchanged. The other 26 rows
are reproducibility records, not layouts.

**Kept from the product unchanged:**
- method declaration order: member rows are part of the card;
- real card and row sizes;
- P18-B anchors and P18-C1 canonical routes.

**Not changed:** relation direction, merging, deletion.

## RQ1 result — C4-Direct vs C4-Order (Symbol, uniform, 3 iterations, seed 1)

| graph | C4-Order cross / thru / len | C4-Direct | C4-Direct +compact | C4-Direct area | C4-Direct+compact area |
|---|---|---|---|---|---|
| anchor-fixture | −51.6 / +7.1 / +5.7 | −30.1 / −28.6 / +7.0 | −32.3 / +71.4 / −12.3 | +79 % | +15 % |
| demo-d1 | +70.3 / −21.1 / +19.2 | −8.7 / −36.8 / −10.4 | +26.8 / −21.1 / −25.1 | +70 % | −22 % |
| demo-d2 | +7.9 / −11.1 / +41.4 | −8.1 / −18.5 / −0.5 | +22.0 / +14.8 / +4.1 | +145 % | −5 % |
| synthetic-650 | −0.1 / +4.0 / +0.9 | +1.4 / −42.5 / +735 | +2.8 / +7.9 / +63.2 | +8,639 % | +245 % |
| hono-context | +59.0 / −23.7 / +9.9 | +44.0 / −10.3 / +288 | −8.5 / +16.7 / −22.5 | +3,563 % | +42 % |
| query-client (holdout) | +2.1 / −8.7 / −4.1 | −17.3 / −36.7 / +248 | −9.4 / +2.1 / −12.6 | +3,572 % | +29 % |
| vite-server | +2.4 / +2.4 / +1.1 | **FAILED: out of memory (3 GB heap)** | — | — | — |

**File level (seed 1, uniform):**
- C4-Direct beats C4-Order on crossings in 4 of 6 graphs: demo-d2 −47.5 vs −5.6; Hono −56.1 vs −27.3; query −40.3 vs
  −23.9; demo-d1 +15.2 vs +60.8.
- It loses on the fixture (+27.3 vs 0) and on 650 (+5.2 vs −0.8).
- Full table: `raw/raw2/tables.md` §2.

**Answer to RQ1: C4-Direct is better than C4-Order on crossings and through-node edges more often than not (Symbol 4 /
6, File 4 / 6).**
- **It is not a usable layout as is.** On graphs of 255 nodes or more, the area grows 37–88× and the total length
  3.5–8.3×.
- **Compaction makes the area acceptable (+15 … +245 %), but gives the crossing gain back** on 4 of 6 graphs. Hono and
  query keep −8 / −9 %, but through-node edges or bends rise.
- **In the seed-1 rows, no C4-Direct variant beats C0 on crossings, through, length and area at the same time on
  any graph above 100 nodes.**

## One-iteration rows (RQ1 control)

With `iterations = 1`, the simulation is almost the initial layout. Direct and Order then differ only by the packer.
- Direct is better than Order on demo-d1 and demo-d2 (both weights).
- Order is better on the fixture and on Hono (both weights).
- 650 and query are split by weight.
- So the packer step alone does not consistently favour either side. The difference at 3 iterations comes from what
  the simulation does to the 2D neighbourhood, and from the containment step (01). See §2 of `tables.md`.

## Timing (lab Node process; see the caveat in 06)

- C4-Direct is **5–30× faster** than C4-Order on the same input: Hono 229 vs 1,917 ms; 650 339 vs 6,597 ms. The cost of
  C4-Order is the product layout re-run per order evaluation, not the simulation.
- C4-Direct on vite-server (1,371 nodes, 4,849 relations): **heap exhausted at 3 GB**. The cause was not investigated (most likely the per-stage box maps and metrics kept for all configs). Recorded as a failure, not retried with a larger heap.
