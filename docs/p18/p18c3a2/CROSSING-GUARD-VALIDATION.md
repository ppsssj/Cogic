# P18-C3A2 — Crossing-aware acceptance (G0 / G1 / G2)

## Policies

`selectRoutes`, over every edge of a state, in edge-id order:
- every edge starts on its canonical route;
- an edge with a candidate (detour or search) takes it if the policy allows, **given the routes already decided**.

**Definitions**
- **Δcross** = crossings of the candidate − crossings of the canonical route, both against the current choice of every
  other edge.
- **Δhits** = obstacles the candidate avoids.

| policy | accept when |
|---|---|
| **G0** | always (P18-C3A) |
| **G1** strict | Δcross ≤ 0 |
| **G2** bounded trade-off | Δcross ≤ min(cap, rate × Δhits) |

**G2 tuning, on the tuning graphs only.**
- Graphs: demo-d1, demo-d2, synthetic-650; Symbol. Grid: rate {0.5, 1, 2} × cap {1, 3, 6}.
- **The rule was written in the harness header before the grid ran:** keep the configs that retain ≥ 75 % of G0's
  through-node reduction, then take the lowest crossings.
- **No grid point met it.** synthetic-650 kept at most 41 %.
- **Post-hoc, and labelled so:** G2 = rate 2, cap 6, the most permissive point. It was fixed in
  `raw/lab/raw-c3a2/PREREGISTRATION.md` **before the holdout ran**.

**Holdout:** typeorm-entity-manager (typeorm `EntityManager.ts`, depth 1; 146 nodes, 509 relations). It was chosen
and generated before any C3A2 run and never used for tuning. **excalidraw-scene is not independent any more** (seen in
C2B and C3A).

## Results — Symbol, change vs R0 (lab; C0 layout; anchors kept and NaN-free in every run)

| graph | R3 (G0) through / crossings / overlap | R3+G1 | R3+G2 | guard rejections G2 (lost hit reduction) |
|---|---|---|---|---|
| anchor-fixture | −71 % / +11 % / +29 % | −36 % / −7 % / +11 % | −50 % / −5 % / +11 % | 6 (24 hits) |
| demo-d1 | −100 % / +15 % / +3 % | −37 % / −8 % / 0 | −89 % / +2 % / +1 % | 3 (4) |
| demo-d2 | −96 % / +13 % / +7 % | −41 % / −4 % / −1 % | −67 % / +2 % / +4 % | 9 (13) |
| hono-context | −94 % / **−14 %** / +22 % | −31 % / −11 % / +8 % | −51 % / −10 % / +14 % | 194 (2,896) |
| query-client | −77 % / +10 % / +99 % | −21 % / −5 % / +30 % | −34 % / −4 % / +39 % | 286 (1,462) |
| excalidraw-scene | −86 % / −9 % / +135 % | −35 % / −14 % / +66 % | −59 % / −14 % / +83 % | 129 (484) |
| synthetic-650 | −82 % / +1 % / +39 % | −23 % / −6 % / +8 % | −34 % / −6 % / +13 % | 515 (2,908) |
| vite-server | −40 % / +1 % / +5 % | −11 % / −1 % / +1 % | −16 % / −1 % / +2 % | 887 (4,683) |
| **typeorm (holdout)** | −95 % / **+53 %** / +79 % | −14 % / −2 % / +9 % | −25 % / −1 % / +10 % | 223 (1,203) |

## Reading

1. **The guards do what they say.**
   - With G1 or G2, crossings stay at or below R0 on every graph except demo-d1 / demo-d2 under G2 (+2 %).
   - Overlap stays much closer to R0.
2. **They discard most of the gain, as in P18-C2B.**
   - Under G2 the through-node reduction falls from 71–100 % to 16–89 %. On the dense graphs only a third to a half
     survives: 650 −34 % (was −82 %), query −34 % (was −77 %), the holdout −25 % (was −95 %).
   - G1 keeps even less.
3. **A per-edge guard is myopic.**
   - On Hono, R3 already lowers the graph's crossings (−14 %), yet G2 rejects 194 detours (2,896 avoided hits) because
     each one adds crossings against the routes decided so far.
   - Accepting all of them is better for the whole graph's crossings.
   - **A better individual route does not imply a better graph, and the reverse is true too.**
4. **The holdout shows why some guard is needed.**
   - Unguarded, typeorm's crossings rise by 53 %. G2 brings that to −1 %, at the price of keeping only a quarter of the
     through-node reduction.
5. **Order sensitivity** (R3q vs R3q with reversed edge order):
   - small on most graphs: Hono through −49 % vs −45 %; query −32 % vs −33 %; typeorm −22 % vs −21 %;
   - larger on demo-d1: −63 % vs −79 %.
   - **The result depends on order, so the order is fixed (edge id) and the result is reproducible.** Unit-tested:
     the same input gives the same choices.

## Decision recorded

- **Product `refined`** = R3q = simplification + **G2** + nudging, as pre-registered.
  - It keeps crossings below R0 on all 9 graphs (−1 … −16 %).
  - It keeps a part of the through-node reduction: −16 … −63 %.
- **R3q-G0** (simplification + nudging, no guard) is reported alongside: −71 … −100 % through on small and medium
  graphs, but crossings up to +30 % and overlap up to +161 %.
- **Neither dominates.** The choice between "fewer lines through cards" and "fewer crossings / overlaps" is a
  readability judgement for the user's review (REPORT.md).
