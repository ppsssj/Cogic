# P18-C2A2 — 06 Stability and scalability (RQ6, final questions 6 and 7)

## Stability method (`src/stability2.ts`, output `raw/raw2/stability2.json`)

**Candidates:** C0, C5-lite, C4-Direct uniform s1, C4-Direct+compact s1, fCoSE s1, ELK RIGHT.

**Modes**
- **recompute:** the candidate runs again in the new state.
- **sticky:** the new state's desired centres are the previous state's final centres. New boxes get their C0 centre
  shifted by the mean offset. Then the same legalize / compose runs, with no simulation.

**Scenarios on demo-d2, Hono and synthetic-650:**
- Symbol → File → Symbol (round trip);
- Symbol → Folder;
- collapse the largest file → expand (round trip);
- viewport resize, aspect 1.6 → 1.0, as an explicit Re-layout;
- Depth 1 → 2 on the demo.

**Measures**, on boxes present in both states:
- **order kept:** same-container row-major pairs;
- **relative kept:** sibling left/right and above/below relations;
- **mean displacement**;
- **anchored displacement:** the camera is anchored on the most-connected box, standing in for the selected node;
- **round-trip error**.

## Results — Hono (255 nodes); other graphs in `stability2.json`

| scenario | candidate | mode | order kept | relative kept | mean disp px | anchored px | round trip px |
|---|---|---|---|---|---|---|---|
| Symbol → File → Symbol | C0 | recompute | 1.00 | 0.70 | 4,202 | 2,775 | 0 |
| | C5-lite | recompute | 0.52 | 0.07 | 4,513 | 3,846 | 0 |
| | C4-Direct | recompute | 0.71 | 0.15 | 35,391 | 24,961 | 0 |
| | C4-Direct | sticky | 0.88 | 0.67 | 1,689 | 1,022 | **4,215** |
| | fCoSE | recompute | 0.54 | 0.15 | 10,120 | 7,437 | 0 |
| | fCoSE | sticky | 0.96 | 0.71 | 1,668 | 162 | 1,591 |
| | ELK | recompute | 0.54 | 0.52 | 6,605 | 4,618 | 0 |
| | ELK | sticky | 1.00 | 0.64 | 220 | 186 | 744 |
| collapse → expand | C0 | recompute | 1.00 | 0.99 | 826 | 1,068 | 0 |
| | C5-lite | recompute | 0.97 | 0.96 | 3,744 | 3,756 | 0 |
| | C4-Direct | recompute / sticky | 0.79 / 1.00 | 0.34 / 1.00 | 8,983 / 0 | 28,273 / 0 | 0 / 1,824 |
| | fCoSE | recompute / sticky | 0.70 / 1.00 | 0.19 / 1.00 | 8,920 / 32 | 17,983 / 969 | 0 / 428 |
| | ELK | recompute / sticky | 0.62 / 1.00 | 0.59 / 1.00 | 2,482 / 0 | 2,960 / 0 | 0 / 272 |
| resize 1.6 → 1.0 | C0 | recompute | 0.85 | 0.82 | 1,326 | 10,590 | — |
| | C5-lite | recompute | 0.83 | 0.79 | 3,690 | 4,054 | — |
| | C4-Direct | recompute | 0.45 | 0.26 | 24,737 | 26,518 | — |
| | fCoSE, ELK | recompute | 1.00 | 1.00 | 0 | 0 | — (**they ignore the aspect**) |

**synthetic-650, collapse → expand, recompute:**

| candidate | order kept | relative kept | mean disp px | time |
|---|---|---|---|---|
| C0 | 1.00 | 0.99 | 271 | — |
| C5-lite | 0.89 | 0.68 | 4,297 | — |
| C4-Direct | 0.44 | 0.23 | 31,979 | — |
| fCoSE | 0.54 | 0.15 | 11,761 | — |
| ELK | 0.35 | 0.35 | 21,706 | 4.3 s |

## Reading (RQ6, question 7)

1. **Recomputing a coordinate layout on every exploration step is not acceptable.**
   - On the 255+ node graphs, force and library candidates keep only 35–79 % of sibling orders and 4–59 % of
     relative positions.
   - They move boxes by thousands to tens of thousands of px, even with the camera anchored on the selected node.
   - This matches the spec's rule: no continuous simulation and no full re-layout per zoom or click.
2. **Sticky coordinates keep the exploration position.**
   - Order is kept at 0.88–1.00, collapse/expand moves 0–165 px, and resize moves 0 px.
   - **But the round trip does not return.** Hono Symbol → File → Symbol ends 744–4,215 px away from the start:
     legalization in the intermediate state accumulates. The coordinates need a per-level cache keyed by state, not
     a chain of sticky steps.
   - Sticky mode also does not re-optimize, so layout quality after the step is not measured here.
3. **C5-lite in recompute mode** is less stable than C0 on level changes: order kept 0.52 on Hono Symbol → File →
   Symbol. It is as stable as C0 on collapse/expand and resize. C2A already measured C5-lite's own mechanism, sticky
   per-container orders: **100 % order kept**. C2B uses that mechanism, not recompute.
4. **The hierarchy is kept in every mode.** Membership and containment are hard constraints, and they passed on all
   rows (02).
5. **fCoSE and ELK ignore the viewport aspect** in this setup. They cannot adapt the layout to a resized window the way
   the product profile does.

**Not measured, argued only:**
- Edge Focus, Multi-Focus, Inspector resize, Auto SZ and root change were not scripted here.
- In the product these change visibility, emphasis or the camera, not the layout input. C2A doc 05 argues this from the
  code.
- That holds only as long as the layout result is cached per (level, expansion, root, profile) state, so these
  actions do not trigger a re-layout.
- This is **unverified in a live VS Code session**.

## Scalability (question 6)

| graph (nodes / relations) | C0 | C5-lite | C4-Order | C4-Direct | fCoSE | ELK RIGHT |
|---|---|---|---|---|---|---|
| anchor-fixture | 73 MB / 0 ms | 73 MB / 10 ms | 97 MB / 60 ms | 163 MB / 10 ms | 133 MB / 71 ms | 154 MB / 253 ms |
| hono-context (255 / 675) | 153 MB | 251 MB / 108 ms | 368 MB / 1,917 ms | 670 MB / 271 ms | 425 MB / 507 ms | 473 MB / 1,408 ms |
| query-client (429 / 942) | 280 MB | 294 MB / 204 ms | 500 MB / 8,667 ms | 949 MB / 630 ms | 529 MB / 1,132 ms | 684 MB / 1,458 ms |
| synthetic-650 (650 / 1,266) | 364 MB | 440 MB / 307 ms | 571 MB / 7,004 ms | 2,070 MB / 344 ms | 822 MB / 647 ms | 1,888 MB / 3,922 ms |
| vite-server (1,371 / 4,849) | 984 MB | 1,501 MB / 2,074 ms | 1,801 MB / 77,623 ms | **OOM at 3 GB heap** | 2,081 MB / 12,643 ms | **timeout (>1,800 s per process)** |

**Peak RSS** is `process.resourceUsage().maxRSS` of one Node process per (graph, family). It includes graph loading,
all configurations of that family and the metric passes, so it is an upper bound for one layout. **Time** is the
slowest single layout of the family.

**Timing caveat (honest):**
- An earlier copy of the same batch, which I had started and could not stop (the stop was refused by the permission
  classifier), ran **concurrently for the entire batch** (09:39–12:30).
- Both used the same build. Metrics were identical where both finished; checked on the duplicated log rows.
- **Wall-clock times may be inflated by CPU contention, up to about 2×.** Peak RSS is per process, so it is not
  affected.
- The stability run and the screenshots ran alone.

**Feasibility:**
- **C5-lite is the only non-baseline candidate under ~0.3 s up to 650 nodes.** It takes 2.1 s on vite, where it
  falls back to C0 anyway.
- **ELK:** 1.4 s on Hono, 3.9 s on 650; vite did not finish.
- **C4-Direct** needs more than 3 GB on vite.
- **fCoSE:** 12.6 s on vite.
- None of these may run on the frame path. **The P18-C1 open item stays open:** 650-node p95 frame time 25.8 ms vs the
  10 ms target. Layout cost must stay off the frame path: compute once per state change in a worker or idle slice,
  cache per state, and never per frame.
