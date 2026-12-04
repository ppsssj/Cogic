# P18-C3C Phase 3 — adaptive class geometry (one vs two member columns)

Lab only: `layout-lab/src/c3c-shape.ts` and the two-column anchors in `layout-lab/src/lab.ts`. Raw data:
`raw-phase3/shape-<graph>.json`; the full table is in `raw-phase3/tables.md`.

## What was built (lab)

**Shapes**

| shape | definition |
|---|---|
| S0 | the product: one member column, 260 px wide, height `classCardHeight(n)` |
| S1 | two columns for every class with ≥ 2 members: 481 px wide (42 + 205 + 16 + 205 + 13), height `classCardHeight(⌈n/2⌉)` |
| S2 | adaptive, using the existing LayoutProfile logic (below) |

In S1 and S2, declaration order runs down the left column, then down the right. Row size, header and padding are
unchanged.

**S2 decision rule.** For each file:
1. take its classes with ≥ 2 members, largest first;
2. switch a class to two columns;
3. re-run the file's adaptive card layout;
4. keep the switch only if the file's packing score improves. The score is the one `chooseRowWidth` uses:
   `aspectMiss(w, h, fileTargetAspect(profile)) + 0.08·log(area)`.

The rule therefore uses the member count, the class's two sizes, the file's target aspect from the canvas profile,
and the horizontal room the file layout gives it.
- **Relation distribution is not used.** No cheap signal for it was found; see "Anchors".
- **Cost: 0.1–1.7 ms per state.**

**Layout.** The existing adaptive layout (`layoutChildrenAdaptive`'s grid / depth-level policy, through the lab's
`orders.cards` hook) with one generalisation: a column advances by its widest card instead of a fixed 340 px.
- The product's layout would need the same change. A 481 px card would otherwise overlap the next column.
- Files and folders are re-packed by the existing adaptive code. **No new layout algorithm.**

**Geometry kept consistent** (layout, anchors and obstacles together):
- **Member anchors.** A left-column row's relations use the card's **left** border, in and out; a right-column row's
  use the **right** border.
- **Port lanes.** Members sharing a border side are grouped per side as in P18-B.
- **Same-card brackets.**
  - Both ends in the left column: a mirrored bracket on the left.
  - Across the columns: out of the left border, over the card top, into the right border. Never through rows.
- **Routing obstacles.** Rows are placed per column.
- **The class header anchor** (y = 44) is unchanged on both borders.

**Profiles.** Canvas aspect 0.6 / 1.0 / 1.6 / 2.4 (experimental profiles, not product thresholds).

**Routing.** R0 (canonical) and R3q (the product refined batch including R4-A).

## Hard constraints

**0 overlaps between siblings and 0 boxes outside their parent, in all 96 runs** (8 graphs × 4 profiles × 3 shapes).
Membership, row ids and declaration order, row size, relation ids, kind and direction are unchanged.

## Results (change against S0 of the same graph and profile)

Columns per shape: number of two-column classes, fit-to-view text scale change, R3q through-node change, R3q crossing
change.

| graph | aspect | S1 | S2 |
|---|---|---|---|
| anchor | 0.6 / 1.0 / 1.6 / 2.4 | 1 class: fit −18 / −4 / +13 / +14 %; through +17 / −62 / −38 / +50 %; crossings +23 / +11 / +17 / +90 % | 2-col only at 1.6 / 2.4 (same as S1 there) |
| demo-d2 | — | 3 classes (2 members each): fit ±2 %; through −43 … 0 %; crossings −20 … +11 % | 1 class: through −22 … +22 %; crossings −12 … +5 % |
| hono | — | `Context` + `HonoRequest` (16 each): fit −6 … +2 %; through −14 … +10 %; crossings **+10 … +21 %** | 0–1 class: at 1.0 through −53 %, crossings −28 %; at 1.6 crossings +21 % |
| query | — | 8 classes (`QueryClient` 34, `Query` 21, …): fit −3 … +10 %; through −23 … +12 %; crossings **+11 … +28 %** | 3–5 classes: crossings **+7 … +25 %** |
| typeorm-data-source | — | `DataSource` (23): fit 0 … +9 %; through −35 … **+86 %**; crossings **+10 … +38 %** | same as S1 |
| typeorm-em | — | `EntityManager` (48) + 1: fit **+2 … +15 %**; through −6 … +30 %; crossings −14 … +9 % | `EntityManager` only: same as S1 |
| typeorm-select-qb | — | `SelectQueryBuilder` (92): fit **+14 … +30 %**; through 0 … **+84 %**; crossings −1 … **+34 %** | same as S1 |
| datefns | — | no class with ≥ 2 members: identical | identical |

**Summary over the runs where at least one class became two-column:**

| | S1 (28 / 32 runs) | S2 (25 / 32 runs) |
|---|---|---|
| fit text scale | −18 … +30 % | −3 … +30 % |
| R3q through-node, median | ±0 % (range −62 … +86 %) | ±0 % |
| R3q crossings, median | **+13 %** | **+9 %** |
| runs with fewer crossings | 6 / 28 | 6 / 25 |
| R0 length, median | −1.2 % | −0.9 % |

**Own-row crossings** (routes passing other rows of their own card, R3q, at 1.6):
- EntityManager: 196 → 65 routes;
- anchor: 5 → 0;
- query: 120 → 69 (S1) / 112 (S2);
- DataSource: 62 → 55;
- SelectQueryBuilder: 191 → 188;
- hono: 26 → 14 (S1) / 18 (S2).

**The user's EntityManager case**
- At 1.6 it is the one clear win: through-node −6 %, crossings −13 %, own-row crossings −67 %, text +2 %.
- At 0.6 and 1.0 the text is +12–15 % but through-node +22–30 %.

## Reading

1. **Two columns help the overall shape when one very tall class dominates the graph height.** SelectQueryBuilder and
   EntityManager gain up to +30 % fit-to-view text. Elsewhere the fit barely changes or gets worse.
2. **They make routing worse more often than better.** Crossings rise in about 4 runs out of 5.
   - The anchor rule forces half the members to one border. A right-column row whose partner lies to the left must go
     back around or over a card that is now twice as wide (the screenshots show the fans crossing the card).
   - The S0 card is narrow, so the same back-tracking is short.
3. **The adaptive rule (S2) does not fix this.** It chooses by packing shape, and for a single dominant class
   switching always improves packing. It therefore picks the same as S1 exactly where routing suffers most. A rule
   aware of relation distribution would need to know which side each member's partners lie on. That information only
   exists after layout, and using it would make columns depend on the routing, which the spec rules out.
4. **Hierarchy, membership and order are kept**, and the cost is negligible: decision ≤ 1.7 ms, layout ≤ 4 ms.

## Conclusion

**No consistent benefit.** Height falls and text grows on the dominant-class graphs, but edge quality is worse in most
runs and better in only a few profile / graph combinations. Following the spec, **no further shape algorithm is
explored** and **no product integration is proposed**. The integration cost is estimated below for the record only.

## Integration cost (if pursued later)

| part | change | size |
|---|---|---|
| Size spec | `classCardWidth / Height(n, cols)` in `graphSizeSpec.ts` | small |
| Layout | width-aware columns in `layoutChildrenAdaptive` and `layoutChildrenByFlow`; `canvasLayoutBoxes` sizes; the column choice stored with the LayoutProfile (same lifecycle: decided with the profile, never on zoom, SZ, Inspector resize or Focus) | medium |
| React Flow card | a two-column member grid in the card CSS / DOM; member handles per column side | medium |
| WebGL | style probe for the two-column grid; `buildVNodes` child boxes; `handleAnchor` per column | medium |
| Anchors / routing | `toReactFlowEdges` side per column; left brackets in `edgeRoute.ts`; `routeObstaclesOf` rows per column | medium |
| Export, Trace, Inspector, tests | geometry-dependent checks, E2E expectations | medium |

**Estimate:** one phase of work across both renderers. Risky only in anchor parity, which P18-B already guards with
tests.
