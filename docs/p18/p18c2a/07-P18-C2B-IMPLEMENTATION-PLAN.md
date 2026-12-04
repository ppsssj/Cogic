# 07 — P18-C2B implementation plan (if Option A or B is chosen)

The scope is the layout order only:
- no analyzer, contract or GT change;
- no routing change (C3);
- no new runtime dependency.

## Architecture

```text
src/shared/canvasLayout.ts
  computeCanvasLayout(graph, collapsedFiles, collapsedFolders, root, profile, orders?: LayoutOrders)   ← new optional arg
    cards:        orders.cards[file]         ?? layoutChildrenAdaptive (today)
    folder items: orders.folderItems[folder] ?? path order (today)
    tops:         orders.tops                ?? path order (today)
    (items missing from a stored order are appended in path order → order-preserving packing kept)

src/shared/relationOrder.ts   (new, pure, deterministic, no Math.random)
  computeRelationOrders(graph, root, profile, opts) → LayoutOrders
    group order: weighted barycenter + bounded greedy swap (≤ 40 items / container), uniform|degreeNorm, log multiplicity
    card order: member-aware layered (cycle break by DFS, longest path, 4 sweeps), product column split and gaps
    keep-better guard per container (Option A): candidate vs path order with the shared metric on that container's routes
```

## State and when the orders change

- `LayoutOrders` is stored with the session's layout state, next to `LayoutProfile`, keyed by path / card id. It is
  **not** stored as positions.
- **Computed:**
  - on first open of a (root, depth) graph;
  - on explicit Re-layout;
  - when the profile changes (Re-layout).
- **Never recomputed** on zoom, Auto SZ, level, expand / collapse, Edge Focus, Multi-Focus or Inspector resize.
- New nodes after a depth or root change are appended in product order. A container whose item set changed by more
  than 50 % is recomputed on the next Re-layout only.

## Performance

| measured in the lab | Hono | Vite |
|---|---|---|
| File level | 26 ms | 0.8 s |
| Symbol level | 87 ms | 1.8 s |

- These lab costs are for a TS implementation that is not optimised.
- C2B target: ≤ 50 ms for ≤ 300 nodes on the extension host, or move it to a worker. A web worker is already a
  P17-G.1b option.
- On Vite-size graphs: run async, show the path order first, then apply the orders once with the P17-F transition.
- The P18-C1 item stays open and must not be hidden: **650-node p95 frame time 25.8 ms vs the 10 ms target**, a
  P18-F / pre-C3 performance item. C2B must not add per-frame work. Orders are computed off the frame path.

## Tests and gates

1. **Unit tests:**
   - determinism (same input, same orders);
   - identity when `orders` is empty;
   - no overlap;
   - the relation set is unchanged;
   - member row order is unchanged;
   - P18-B anchor tests unchanged.
2. **Lab regression:** run `docs/p18/layout-lab` on all 6 graphs. Gate: no validation graph worse than C0 in crossings
   and in through-node edges at File and Symbol, which is the keep-better guard's promise.
3. **Stability:** `stability.ts` sticky rows must stay at order kept 1.00.
4. **Live checks:**
   - P17-E camera anchor and P17-F transitions;
   - check-42 snapshot counts unchanged;
   - P18-B anchor-check on fixture / demo / Hono.
5. **Live crossings re-measured** with `parity-check` (C1 definition) on fixture / demo / Hono, before and after.

## Risks

| risk | mitigation |
|---|---|
| Users lose the alphabetical mental map | the Inspector / search still find by name; a setting `cogic.layout.relationOrder` (default decided after the user's visual review) |
| Guard cost on large graphs | per-container measure only; skip the guard above N relations and keep the path order |
| Tighter columns reduce routing room | keep product gaps; C3 decides corridors |
| Over-fitting to Hono | validation graphs are held out; no weight tuning on them |
