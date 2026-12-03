# P18-C3B — layout × routing 2×2

- **L0:** the existing Cogic layout (Symbol state).
- **Lopt:** L0 plus the accepted local moves. The **same Lopt coordinates** are used under both routings.
- **R0:** canonical routes.
- **R3q:** the product's refined batch (`routeBatch`, `ROUTING_CONFIG.refined`, with the §13 header fix).

All numbers are whole-graph and measured in full (`measureGeometry` + `evaluateRoutes`). Optimising a layout
separately for canonical and for refined routing was not run, because Lopt rarely moved more than one box.

**Lab through-node counts are higher than live ones.** The lab obstacle model takes each header's width upper bound;
live uses the drawn width.

Full tables: `layout-lab/raw-c3b/tables.md` (pre-registered, 10 s) and `layout-lab/raw-c3b/sens-120000/tables.md`
(120 s sensitivity).

## Pre-registered budget (10 s), change against L0-R0

| graph | through: L0-R3q | through: Lopt-R0 | through: Lopt-R3q | crossings: L0-R3q | crossings: Lopt-R0 | crossings: Lopt-R3q | overlap: Lopt-R0 | length: Lopt-R0 |
|---|---|---|---|---|---|---|---|---|
| anchor | −37.5 % | 0 (no move) | −37.5 % | −1.9 % | 0 | −1.9 % | 0 | 0 |
| demo-d1 | −63.6 % | −4.5 % | −68.2 % | −2.9 % | −0.7 % | −4.3 % | −2.7 % | −0.1 % |
| demo-d2 | −56.7 % | −10.0 % | −60.0 % | −4.6 % | −1.2 % | −4.6 % | −1.4 % | −0.2 % |
| hono | −31.8 % | −1.8 % | −34.5 % | −12.3 % | −3.5 % | −16.3 % | −0.0 % | −0.0 % |
| query (known holdout) | −30.7 % | −1.9 % | −32.2 % | −5.7 % | −0.1 % | −5.7 % | +0.0 % | −0.0 % |
| excalidraw (known holdout) | −44.9 % | −0.2 % | −45.1 % | −15.7 % | −0.0 % | −15.6 % | −0.0 % | −0.0 % |
| typeorm-em (known holdout) | −16.7 % | −1.4 % | −17.4 % | −1.5 % | −1.1 % | −2.5 % | −0.3 % | −0.0 % |
| synthetic-650 | −33.2 % | 0 (no move) | −33.2 % | −6.0 % | 0 | −6.0 % | 0 | 0 |
| **typeorm-select-qb (new holdout)** | −22.4 % | **0 (no move)** | −22.4 % | −6.4 % | 0 | −6.4 % | 0 | 0 |
| vite | −14.8 % | 0 (no move) | −14.8 % | −1.3 % | 0 | −1.3 % | 0 | 0 |

**The area is unchanged everywhere** (parents never grow). Bends and directional corners under Lopt-R0 are within
±1 % of L0-R0, except demo-d2 (−15 % bends).

## Sensitivity: 120 s budget (post-hoc, not the pre-registered result)

| graph | moves | through: Lopt-R0 | through: Lopt-R3q (L0-R3q) | crossings: Lopt-R0 | crossings: Lopt-R3q (L0-R3q) | overlap: Lopt-R3q (L0-R3q) |
|---|---|---|---|---|---|---|
| hono | 3 | −2.9 % | −35.9 % (−31.8 %) | −4.3 % | −17.0 % (−12.3 %) | +12.3 % (+12.8 %) |
| query | 1 | −2.4 % | −33.1 % (−30.7 %) | −0.2 % | −5.8 % (−5.7 %) | +35.4 % (+36.0 %) |
| typeorm-em | 1 | −1.4 % | −17.4 % (−16.7 %) | −1.1 % | −2.5 % (−1.5 %) | +12.2 % (+14.3 %) |
| synthetic-650 | 0 | 0 | −33.2 % | 0 | −6.0 % | +13.0 % |
| **typeorm-select-qb (new holdout)** | 1 | **−19.0 %** | **−42.4 % (−22.4 %)** | −0.0 % | −6.6 % (−6.4 %) | +9.8 % (+10.4 %) |

### The new holdout's large gain, read carefully

The one move on typeorm-select-qb is an L4 partner move: the very tall `SelectQueryBuilder.ts` card, with hundreds of
member rows, moved 64 px. The screenshots `screenshots/lab/typeorm-select-qb-L0-R0.png` and `-Lopt-R0.png` show why it
counts so much:
- a vertical bus of canonical routes ran **inside the 2 px inset of the card's right border**;
- the move takes the card off the bus.

**The count falls by 73 edges, but the visible change is small:** the bus moves from on the border to just beside it.
It is a real improvement, because an edge riding a card border is hard to read. It is not a broad untangling of the
graph.

## Answers from the 2×2

**Layout only (Lopt-R0)**
- At the pre-registered budget: through-node −0.2 … −10 % on the 6 graphs with a move, and 0 on the 4 without.
- Crossings: 0 … −3.5 %.

**Routing only (L0-R3q)**
- Through-node −15 … −64 % and crossings −1 … −16 %, on every graph.
- **Routing is the far stronger lever.**

**Both (Lopt-R3q) against routing only (L0-R3q)**
- Through-node is better on 6 / 10 graphs, by 0.2–4.6 points.
- Crossings are better on 4 / 10 (hono −4 points, the largest) and equal or within 0.1 point elsewhere (excalidraw +4 crossings, +0.1 point).
- **The gains add up roughly**: the moves and the routing fix different edges.

**Length, bends and overlap.**
- **Local moves reduce all three slightly or leave them unchanged** (accepted moves had to keep length within
  +1 %; most were −0.0 … −0.6 %).
- **Refined routing raises overlap (+0.3 … +73 %) and bends.** The layout moves do not remove that cost: Lopt-R3q
  overlap stays within 2 points of L0-R3q.
- **No configuration reduces length, bends and overlap together against canonical L0** except the small demo moves
  under R0.
