# 05 — Layout stability during exploration

**Initial layout quality (04) and stability while exploring are separate questions.** `src/stability.ts`
(`raw/stability.json`) compares two states of the same session.

**Measures**
- **Order kept:** the share of same-container pairs whose row-major order is unchanged (1 = the picture's order
  survives).
- **Mean displacement:** of card centres, in world px. For collapse it counts only cards in *other* files.

**Modes**
- **recompute:** the candidate runs again in the new state.
- **sticky:** orders computed once in the first state and reused. New items fall back to the product order.

## Results

| scenario | graph | C0 | C2 swap re / sticky | C1 layered re / sticky | C3 force re / sticky | C4 degNorm re / sticky | C5 hybrid re / sticky |
|---|---|---|---|---|---|---|---|
| Symbol → File (order of groups) | hono | 1.00 | 0.36 / **1.00** | 1.00 / 1.00 | 0.33 / 1.00 | 0.75 / 1.00 | 0.67 / 1.00 |
| Symbol → File | demo-d2 | 1.00 | 0.51 / 1.00 | 1.00 / 1.00 | 0.29 / 1.00 | 0.88 / 1.00 | 0.46 / 1.00 |
| collapse largest file (order; displacement px) | hono | 1.00; 826 | 0.69; 3,766 / 1.00; **67** | 1.00; 2,398 / 1.00; 2,398 | 0.56; 4,095 / 1.00; 182 | 0.65; 2,529 / 1.00; 4,349 | 0.99; 2,149 / 1.00; 556 |
| collapse largest file | 650 | 1.00; 271 | 0.45; 4,208 / 1.00; 213 | 1.00; 271 / 1.00; 271 | 0.54; 3,902 / 1.00; 0 | 0.77; 1,199 / 1.00; 255 | 0.88; 5,048 / 1.00; **26** |
| resize aspect 1.6 → 1.0 | hono | 0.85; 1,326 | 0.82 / 1.00 | 0.80 / 1.00 | 0.52 / 1.00 | 0.66 / 1.00 | 0.78 / 1.00 |
| resize aspect 1.6 → 1.0 | demo-d2 | 1.00; 981 | 0.61 / 1.00 | 1.00 / 1.00 | 0.74 / 1.00 | 0.39 / 1.00 | 0.91 / 1.00 |
| Depth 1 → 2 (graph grows) | demo | 1.00; 0 | 0.48; 444 / 1.00; 0 | 0.59; 0 / 1.00; 0 | 0.48; 612 / 1.00; 680 | 0.79 / 1.00 | 0.52; 756 / 1.00; **0** |

(Resize displacement is large for every candidate, because rows re-wrap by design: 975–3,502 px sticky vs 1,326 C0.)

## Findings

1. **Every relation-aware candidate in recompute mode breaks the user's picture.** A level change or a collapse
   reorders up to 70 % of group pairs (force: order kept 0.29–0.56). The baseline is stable because path order does not
   depend on the state.
2. **Sticky orders fix that completely.** Order kept is 1.00 in every scenario. Displacement after a collapse even drops
   below the baseline in several cases, e.g. C5 sticky on 650: 26 px vs 271; C2 sticky on Hono: 67 vs 826.
   - Sticky orders are a property of the integration, not of the algorithm; any candidate can use them.
   - Exception: C4 degreeNorm sticky on Hono collapse, 4,349 px. The sticky card order is reused for a file whose size
     changed, so the packing differs. This is a reminder that orders must be stored per container, not as positions.
3. **Layered (C1) is the only candidate that is naturally stable,** because its group order depends only on relations.
   One exception: Depth 1 → 2 (0.59), where the graph changes.
4. **Not measured by script, argued from the code:**
   - Edge Focus / Multi-Focus are style-only in the product (no layout call), so they are stable for every candidate as
     long as C2B does not tie layout to focus.
   - Folder level: the same mechanism as File.
   - Root change: a new graph, so a new initial layout is expected; sticky orders keyed by path survive for the files
     that stay.
   - Inspector resize: does not change `LayoutProfile` (fixed per session, P17-G.1b), so no re-layout.
   - Auto SZ zoom: picks a level, so it falls under the level-change row above.
5. **Consequence for C2B:**
   - split **"Initial relationship-aware layout"**: computed once per (root, depth, profile) and on explicit Re-layout;
   - from **"Stable incremental layout"**: the stored per-container orders, applied by the product packing.
   - Zoom, Auto SZ, level, focus, expand / collapse and Inspector resize never recompute the orders. New items are
     appended in product order.
