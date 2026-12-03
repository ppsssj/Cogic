# P18-C3B — stability and performance

## Live benchmark after both fixes (VSIX ce0b85ef…, WebGL, 9 graphs × canonical / refined × 3 levels)

- Each view is measured **after its own swap** (`c3-live.mjs` now waits for `pending = 0` and `settledAt`). This fixes
  the C3A2 vite File measurement.
- Raw data: `raw-live/`. Screenshots: `screenshots/`.

### Route quality, canonical → refined

| graph | view | through c→r | crossings c→r | overlap c→r | bends c→r | length c→r |
|---|---|---|---|---|---|---|
| anchor-fixture | symbol | 4 → 4 (+0 %) | 159 → 170 (+7 %) | 7,444 → 9,661 (+30 %) | 28 → 54 (+93 %) | 24,959 → 26,358 (+6 %) |
| anchor-fixture | file | 0 → 0 | 17 → 20 (+18 %) | 1,567 → 5,015 (+220 %) | 6 → 18 (+200 %) | 7,702 → 8,059 (+5 %) |
| demo-d2 | symbol | 8 → 2 (-75 %) | 159 → 137 (-14 %) | 4,381 → 8,081 (+84 %) | 10 → 60 (+500 %) | 26,352 → 29,319 (+11 %) |
| demo-d2 | file | 6 → 2 (-67 %) | 80 → 68 (-15 %) | 2,512 → 6,539 (+160 %) | 6 → 41 (+583 %) | 18,264 → 19,920 (+9 %) |
| demo-d1 | symbol | 5 → 1 (-80 %) | 120 → 116 (-3 %) | 2,741 → 5,549 (+102 %) | 10 → 55 (+450 %) | 19,578 → 21,533 (+10 %) |
| demo-d1 | file | 3 → 0 (-100 %) | 47 → 47 (+0 %) | 2,015 → 4,285 (+113 %) | 4 → 31 (+675 %) | 12,401 → 13,223 (+7 %) |
| hono-context | symbol | 103 → 66 (-36 %) | 3,112 → 2,815 (-10 %) | 63,494 → 116,197 (+83 %) | 63 → 267 (+324 %) | 263,858 → 280,490 (+6 %) |
| hono-context | file | 5 → 1 (-80 %) | 144 → 144 (+0 %) | 4,932 → 17,462 (+254 %) | 14 → 84 (+500 %) | 29,503 → 34,106 (+16 %) |
| query-client | symbol | 71 → 31 (-56 %) | 8,566 → 7,383 (-14 %) | 184,583 → 259,642 (+41 %) | 106 → 456 (+330 %) | 441,661 → 466,144 (+6 %) |
| query-client | file | 27 → 2 (-93 %) | 1,418 → 872 (-39 %) | 53,068 → 103,988 (+96 %) | 26 → 262 (+908 %) | 126,751 → 144,811 (+14 %) |
| typeorm-entity-manager | symbol | 0 → 0 | 15,482 → 15,380 (-1 %) | 347,218 → 373,984 (+8 %) | 124 → 311 (+151 %) | 794,235 → 803,869 (+1 %) |
| typeorm-entity-manager | file | 7 → 1 (-86 %) | 115 → 105 (-9 %) | 5,003 → 7,503 (+50 %) | 4 → 40 (+900 %) | 23,249 → 24,919 (+7 %) |
| excalidraw-scene | symbol | 49 → 25 (-49 %) | 2,591 → 2,245 (-13 %) | 80,341 → 106,348 (+32 %) | 44 → 198 (+350 %) | 218,771 → 231,979 (+6 %) |
| excalidraw-scene | file | 17 → 4 (-76 %) | 925 → 586 (-37 %) | 38,033 → 89,565 (+135 %) | 14 → 195 (+1293 %) | 108,853 → 125,797 (+16 %) |
| synthetic-650 | symbol | 9 → 4 (-56 %) | 1,959 → 1,854 (-5 %) | 71,927 → 88,763 (+23 %) | 58 → 172 (+197 %) | 120,765 → 126,877 (+5 %) |
| synthetic-650 | file | 26 → 13 (-50 %) | 2,057 → 2,026 (-2 %) | 66,283 → 84,635 (+28 %) | 64 → 170 (+166 %) | 110,425 → 116,538 (+6 %) |
| vite-server | symbol | 562 → 293 (-48 %) | 97,018 → 83,388 (-14 %) | 1,485,719 → 1,948,269 (+31 %) | 146 → 1,587 (+987 %) | 2,647,968 → 2,836,811 (+7 %) |
| vite-server | file | 376 → 171 (-55 %) | 54,217 → 46,946 (-13 %) | 996,258 → 1,370,682 (+38 %) | 68 → 1,215 (+1687 %) | 1,756,832 → 1,888,903 (+8 %) |

**Readings**
- **Through-node edges.** Refined never raises the count on any graph or level; this was the C3A2 typeorm regression.
  It cuts it by 36–93 % on the large graphs.
- **Crossings.**
  - Refined lowers them on 7 / 9 graphs at Symbol, by 1–14 %.
  - Anchor rises 159 → 170 at Symbol and 17 → 20 at File, a small fixture.
- **The costs are unchanged in kind:** overlap +8 … +254 %, bends ×1.5–17, length +1 … +16 %.

### Phase 1 timing (live)

| graph | long tasks >50 ms (c / r) | longest | max frame gap ms (c / r) | settle ms r | max slice | max step | batch slices | batch wall / work ms | restarts | fallback |
|---|---|---|---|---|---|---|---|---|---|---|
| anchor-fixture | 0 / 0 | 0 | 10 / 18 | 1519 | 9 | 2.9 | 2 | 31.9 / 14.2 | 0 | 3 |
| demo-d2 | 0 / 0 | 0 | 10 / 17 | 1520 | 8.8 | 2.4 | 3 | 53.5 / 20.1 | 0 | 3 |
| demo-d1 | 0 / 0 | 0 | 16 / 18 | 1526 | 8.7 | 1.6 | 2 | 31.6 / 14.8 | 0 | 2 |
| hono-context | 0 / 0 | 0 | 26 / 18 | 1552 | 10.2 | 8 | 18 | 431.7 / 146.3 | 0 | 19 |
| query-client | 0 / 0 | 0 | 25 / 22 | 1528 | 12.5 | 5.2 | 24 | 602.1 / 213.6 | 0 | 50 |
| typeorm-entity-manager | 0 / 0 | 0 | 10 / 25 | 2841 | 15.9 | 15.2 | 81 | 2245.4 / 900.2 | 0 | 0 |
| excalidraw-scene | 0 / 0 | 0 | 21 / 19 | 1552 | 12.4 | 9.9 | 15 | 362.8 / 127.4 | 0 | 33 |
| synthetic-650 | 0 / 0 | 0 | 16 / 18 | 1571 | 8.9 | 3.4 | 8 | 180.3 / 64.0 | 0 | 2 |
| vite-server | 0 / 0 | 0 | 58 / 51 | 7798 | 18.7 | 14.2 | 185 | 4991.6 / 1851.4 | 0 | 146 |

**Readings**
- **No long task (> 50 ms) in any mode on any graph.** C3A2 had single batches of 192–1,623 ms.
- **Max frame gap while refined settles.**
  - 17–25 ms on graphs up to synthetic-650, and 51 ms on vite.
  - Canonical vite is 58 ms (scene rebuild of 4,752 routes), so on vite **the refined pass is not the worst frame**.
- **Slices.**
  - The max slice is 8.7–18.7 ms, so the 8 ms target is exceeded by one step.
  - The largest step was 15.2 ms (typeorm, the validated nudge of one long route).
- **Compute time vs time to the final routes.** Batch work 14–1,851 ms is spread over 2–185 slices, and the swap
  arrives 32 ms – 5.0 s after the batch starts. The canonical routes are drawn during that time.
- **Restarts:** 0. No edge became known mid-batch in these runs.
- **The swap frame.**
  - The swap's own cost (route keys rebuilt, GPU mesh rebuilt) is inside the max frame gap.
  - It was **not separated** from other frame work by these probes, so it is an open item.

## Stability

- **Unchanged from C3A2:**
  - routing never moves nodes;
  - final routes are a pure function of the state's boxes and edges, so returning to a state gives identical routes;
  - Edge Focus / Multi-Focus do not change lanes.
- **The batch split does not change results:**
  - the unit test and the lab check (8 graphs, every edge) show identical routes;
  - so the C3A2 stability results carry over.
- **Local layout moves were not integrated.** No product state moves a node. A product mode would have to:
  - compute moves once per state;
  - cache them by state key (level / Auto SZ / expand-collapse / root / depth);
  - never move nodes during exploration;
  - keep the camera anchor.

  It is not proposed, because the gains do not justify it (REPORT.md).

## Lab cost of local layout (Node)

| graph | evaluated in 10 s | ≈ ms / candidate | accepted moves at 50 / 100 / 250 / 500 / 2,000 ms | peak RSS |
|---|---|---|---|---|
| demo-d2 | 338 | 11 | 0 / 0 / 0 / 0 / 1 | 244 MB |
| hono | 40 | 250 | 0 at every checkpoint (move committed at 10.3 s) | 401 MB |
| typeorm-select-qb | 1 | > 1,000 (incl. state rebuild) | 0 | 634 MB |
| vite | 2 | > 1,000 | 0 | 3,031 MB (whole lab process incl. 2×2 baselines) |

**At the product-relevant budgets (≤ 500 ms) the search finds nothing on any graph.** It is not product-viable in this
form.

