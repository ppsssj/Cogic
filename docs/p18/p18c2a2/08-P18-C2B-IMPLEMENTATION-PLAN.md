# P18-C2A2 — 08 P18-C2B implementation plan (Option A: guarded C5-lite)

This plan replaces the "Option A" path of `docs/p18/p18c2a/07-P18-C2B-IMPLEMENTATION-PLAN.md`. It keeps that plan's
architecture (an orders argument, no positions) and adds what C2A2 found.

**C2B starts only after the user reviews these results.**

**Out of scope:**
- a layout engine replacement, coordinates or new runtime dependencies (no ELK, no fCoSE in the VSIX);
- routing, analyzer, contract, GT or scorer changes;
- relation ID changes, trace, telemetry, version or Marketplace work.

## What is built

```text
src/shared/canvasLayout.ts
  computeCanvasLayout(..., orders?: LayoutOrders)          ← optional; empty = identical to today
src/shared/relationOrder.ts (new, pure, deterministic, uniform weights, log multiplicity, no semantic presets)
  computeRelationOrders(graph, root, profile) → { orders, decision, reasons }
    1. member-aware card order per file                     (B)
    2. hybrid container orders (barycenter + bounded swap)  (C5-lite)
    3. local guard per container: keep only if proxy cost ≤ path order
    4. global guard on the whole level, P18-C1 measureGeometry:
         crossings ≤ C0, through-node edges ≤ C0                  (as in C2A2)
         NEW: bends ≤ 1.25 × C0 + 10, bbox area ≤ 1.15 × C0       (C2A2 found +181 % bends on Hono, +24 % area on query)
       fail → retry with cards only (B) → fail → C0 (no orders)
    decision ∈ {C5-lite, B, C0} and the failed gate are kept for the Inspector / debug log (no telemetry)
```

**The new bends / area thresholds are proposals made after seeing the C2A2 results, so they are not blind.** C2B
must treat them as provisional:
- fix them before C2B measures anything;
- check them on a new holdout graph that C2A2 did not use;
- report how many graphs fall back to B or C0.

## When the orders are computed and kept

- **Computed:**
  - on first open of a (root, depth) state;
  - on explicit **Re-layout**;
  - on a profile change, which is a Re-layout.
- **Off the frame path:** in the extension host after analysis, or a worker. Until it is ready, show C0, then apply the
  orders once with the P17-F transition.
- **Sticky per-container orders** (C2A: 100 % kept). Cache per (root, depth, level). New items are appended in path
  order.
- **Never recomputed** on zoom, Auto SZ, level change, expand / collapse, Edge Focus, Multi-Focus or Inspector resize.
- Vite-size graphs: C5-lite took 2.1 s in the lab and fell back to C0. Skip the guard above a relation budget and keep
  C0; record it as a reason.

## Tests and gates

1. **Unit tests:**
   - determinism;
   - empty orders → identical boxes, 0 px difference;
   - no overlaps;
   - relation set unchanged;
   - member row order unchanged;
   - P18-B anchor tests unchanged;
   - guard fallback paths: C5-lite → B → C0.
2. **Lab regression:** `docs/p18/layout-lab` C5-lite rows on 7 graphs. Gate: never worse than C0 in crossings and
   through-node edges, and the new bends / area gates hold.
3. **Live re-measure in VS Code** (not done in C2A2):
   - P18-C1 `parity-check` on fixture / demo / Hono / query, before and after;
   - check-42 snapshot counts;
   - P17-E camera anchor and P17-F transition checks.
4. **Stability:** sticky orders keep 1.00 across level, collapse, Focus and resize; the round trip is exact. This
   needs a per-state cache, not chained steps.
5. **Performance:** no added per-frame work. The P18-C1 650-node p95 item (25.8 ms vs 10 ms) stays open and must not
   be hidden.

## Risks

| risk | mitigation |
|---|---|
| Modest gain: holdout Symbol −9 % crossings, File −34 % | Set the expectation; the user decides after a visual review in the playground |
| Area +24 % on the holdout | the new area gate (≤ 1.15 ×) → falls back to B / C0 |
| Bends +181 % (Hono B fallback) | the new bends gate |
| Users lose the alphabetical mental map | name search and Inspector unchanged; default decided after the user's review |
| Cost on large graphs | relation budget → C0, off the frame path |

## Follow-up research (not C2B)

- ELK Layered as an optional off-thread Re-layout, after a licence (EPL-2.0) and bundle review.
- A hierarchy-aware force.
- Degree normalization with a length guard.
- An exact-gap legalize.
- New holdout graphs.
