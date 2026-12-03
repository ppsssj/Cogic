# P18-C3D — benchmark results

**Raw data:** `raw/orient-*.json` (copied from `docs/p18/layout-lab/raw-c3d/`). The protocol is in
EXPERIMENT-PROTOCOL.md. All figures are whole-graph, against O0 of the same graph unless stated. Lab obstacles use
the drawn-header-width estimate (as in C3C).

## Decision by the pre-registered rule

| step | outcome |
|---|---|
| **Screening O1 / O2 / O3 / O1m / O2m / O3m** (tuning) | **no arm qualifies.** Length falls on all 5 tuning graphs for every arm, but every arm breaks a bound on some tuning graph. |
| — O1 / O2 / O3 | hono own-row intersections rise (90 → 103–107); demo-d2 through-node +7.7 % (26 → 28) |
| — O1m / O2m / O3m | demo-d2 through-node +7.7 %; query unrelated overlap +19–20 % |
| **O4 trigger** | met: estimate-vs-real Spearman < 0.5 on synthetic-650 (0.21–0.30) and query (0.495) |
| **O4 screening** (tuning) | **qualifies.** Length falls on 5 / 5 (−0.0 … −1.5 %), and by construction no bounded metric rises. |
| **O4 holdout** (excalidraw-history) | **passes**: length −0.2 %, through-node −0.5 %, crossings −1.0 %, unrelated overlap −0.0 %, own-row 0 → 0 |
| **O4 + refined** (against O0 + refined) | holdout passes; **tuning fails on 3 / 5** (fixture, demo-d2, query) |
| **Verdict by the rule** | **ORIENTATION_PARTIAL** |

### Tuning, cheap policies (canonical, vs O0)

| graph | arm | units switched (nodes + members) | decide ms | length | through | crossings | unrel. overlap | own-row | corners | detour p95 | port max | est~real ρ (n, real gain > 0) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| orientation-fixture | O0 | 0 + 0 | 0.22 | 151,943 | 44 | 529 | 21,881 | 5 | 89 | 1.518 | 14 | None (0, 0) |
| orientation-fixture | O1 | 8 + 0 | 1.34 | -1.1 % | -2.3 % | -13.4 % | +0.1 % | -40.0 % | +2.2 % | +0.0 % | +0.0 % | 0.643 (8, 8) |
| orientation-fixture | O2 | 9 + 0 | 2.58 | -1.2 % | -4.5 % | -12.3 % | +1.7 % | -40.0 % | +2.2 % | +0.0 % | +0.0 % | 0.833 (9, 9) |
| orientation-fixture | O3 | 15 + 0 | 1.95 | -1.8 % | -4.5 % | -12.1 % | -16.4 % | -40.0 % | +2.2 % | +0.0 % | +0.0 % | 0.911 (15, 15) |
| orientation-fixture | O1m | 8 + 3 | 0.63 | -1.9 % | -2.3 % | -11.5 % | -0.1 % | -100.0 % | -1.1 % | +0.0 % | +0.0 % | 0.364 (11, 11) |
| orientation-fixture | O2m | 9 + 3 | 0.55 | -2.0 % | -4.5 % | -10.4 % | +1.5 % | -100.0 % | -1.1 % | +0.0 % | +0.0 % | 0.566 (12, 12) |
| orientation-fixture | O3m | 15 + 3 | 1.4 | -2.6 % | -4.5 % | -10.2 % | -16.6 % | -100.0 % | -1.1 % | +0.0 % | +0.0 % | 0.785 (18, 18) |
| demo-d2 | O0 | 0 + 0 | 0.05 | 88,932 | 26 | 431 | 0 | 7 | 69 | 1.658 | 36 | None (0, 0) |
| demo-d2 | O1 | 3 + 0 | 0.61 | -1.3 % | +7.7 % | -1.9 % | 0 | -42.9 % | +0.0 % | -8.0 % | +0.0 % | 0.5 (3, 3) |
| demo-d2 | O2 | 3 + 0 | 0.72 | -1.3 % | +7.7 % | -1.9 % | 0 | -42.9 % | +0.0 % | -8.0 % | +0.0 % | 0.5 (3, 3) |
| demo-d2 | O3 | 8 + 0 | 1.76 | -2.2 % | +7.7 % | -1.9 % | 0 | -42.9 % | +0.0 % | -9.8 % | +0.0 % | 0.905 (8, 7) |
| demo-d2 | O1m | 3 + 1 | 0.58 | -1.6 % | +7.7 % | -2.6 % | 0 | -57.1 % | -1.4 % | -8.0 % | +0.0 % | 1 (4, 4) |
| demo-d2 | O2m | 3 + 1 | 0.82 | -1.6 % | +7.7 % | -2.6 % | 0 | -57.1 % | -1.4 % | -8.0 % | +0.0 % | 1 (4, 4) |
| demo-d2 | O3m | 8 + 1 | 1.63 | -2.5 % | +7.7 % | -2.6 % | 0 | -57.1 % | -1.4 % | -9.8 % | +0.0 % | 0.933 (9, 8) |
| hono-context | O0 | 0 + 0 | 0.22 | 2,082,603 | 446 | 15,981 | 57,580 | 90 | 688 | 1.623 | 249 | None (0, 0) |
| hono-context | O1 | 23 + 0 | 2.98 | -0.3 % | +0.0 % | -0.9 % | -12.9 % | +18.9 % | +0.0 % | -1.5 % | +0.0 % | 0.7 (23, 17) |
| hono-context | O2 | 23 + 0 | 3.3 | -0.3 % | +0.4 % | -1.9 % | -12.9 % | +14.4 % | +0.0 % | -1.7 % | +0.0 % | 0.659 (23, 19) |
| hono-context | O3 | 27 + 0 | 7.99 | -0.3 % | -0.2 % | -1.2 % | -12.8 % | +18.9 % | -0.1 % | -1.7 % | +0.0 % | 0.669 (27, 21) |
| hono-context | O1m | 23 + 10 | 2.03 | -0.5 % | +0.0 % | -0.1 % | -15.1 % | -27.8 % | -4.1 % | -1.7 % | +0.0 % | 0.755 (33, 30) |
| hono-context | O2m | 23 + 10 | 3.09 | -0.6 % | +0.4 % | -1.1 % | -15.0 % | -32.2 % | -4.1 % | -1.7 % | +0.0 % | 0.731 (33, 32) |
| hono-context | O3m | 27 + 10 | 7.03 | -0.6 % | -0.2 % | -0.5 % | -14.9 % | -27.8 % | -4.2 % | -2.4 % | +0.0 % | 0.758 (37, 35) |
| synthetic-650 | O0 | 0 + 0 | 0.22 | 6,167,126 | 1,048 | 218,749 | 6,272,607 | 0 | 1,818 | 1.446 | 8 | None (0, 0) |
| synthetic-650 | O1 | 29 + 0 | 4.85 | -0.1 % | -0.8 % | -0.5 % | -8.2 % | 0 | +0.9 % | +0.0 % | +0.0 % | 0.236 (29, 28) |
| synthetic-650 | O2 | 32 + 0 | 5.38 | -0.1 % | -0.7 % | -0.6 % | -8.9 % | 0 | +0.9 % | +0.0 % | +0.0 % | 0.299 (32, 31) |
| synthetic-650 | O3 | 55 + 0 | 19.61 | -0.2 % | -0.6 % | -0.8 % | -14.9 % | 0 | +1.3 % | +0.0 % | +0.0 % | 0.208 (55, 52) |
| synthetic-650 | O1m | 29 + 0 | 4.56 | -0.1 % | -0.8 % | -0.5 % | -8.2 % | 0 | +0.9 % | +0.0 % | +0.0 % | 0.236 (29, 28) |
| synthetic-650 | O2m | 32 + 0 | 5.1 | -0.1 % | -0.7 % | -0.6 % | -8.9 % | 0 | +0.9 % | +0.0 % | +0.0 % | 0.299 (32, 31) |
| synthetic-650 | O3m | 55 + 0 | 20.31 | -0.2 % | -0.6 % | -0.8 % | -14.9 % | 0 | +1.3 % | +0.0 % | +0.0 % | 0.208 (55, 52) |
| query-client | O0 | 0 + 0 | 0.3 | 2,606,759 | 620 | 43,412 | 120,847 | 586 | 853 | 1.53 | 284 | None (0, 0) |
| query-client | O1 | 48 + 0 | 2.9 | -0.6 % | -1.6 % | +1.5 % | -0.0 % | -6.5 % | +0.0 % | -4.1 % | +0.0 % | 0.495 (48, 42) |
| query-client | O2 | 48 + 0 | 4.47 | -0.6 % | -0.6 % | +1.4 % | -0.0 % | -6.5 % | +0.0 % | -4.2 % | +0.0 % | 0.572 (48, 44) |
| query-client | O3 | 67 + 0 | 16.73 | -0.7 % | -0.5 % | +1.8 % | -0.9 % | -4.8 % | +0.0 % | -5.8 % | +0.0 % | 0.741 (67, 61) |
| query-client | O1m | 50 + 25 | 5.64 | -1.1 % | +0.5 % | -1.1 % | +20.3 % | -26.6 % | -12.0 % | -4.2 % | +0.0 % | 0.761 (75, 68) |
| query-client | O2m | 50 + 25 | 6.42 | -1.2 % | +1.5 % | -1.2 % | +20.4 % | -26.6 % | -12.0 % | -4.2 % | +0.0 % | 0.775 (75, 70) |
| query-client | O3m | 69 + 25 | 20.32 | -1.3 % | +1.8 % | -1.0 % | +19.3 % | -26.6 % | -12.0 % | -5.6 % | +0.0 % | 0.815 (94, 88) |

### Tuning, O4 (canonical, vs O0)

| graph | arm | units switched (nodes + members) | decide ms | length | through | crossings | unrel. overlap | own-row | corners | detour p95 | port max | est~real ρ (n, real gain > 0) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| orientation-fixture | O4 | 5 + 2 | 2,140.6 | -1.1 % | -4.5 % | -9.3 % | -0.1 % | -100.0 % | -2.2 % | +0.0 % | +0.0 % | 0.821 (7, 7) |
| demo-d2 | O4 | 6 + 1 | 489.92 | -1.5 % | -3.8 % | -4.2 % | 0 | -57.1 % | -1.4 % | -7.6 % | +0.0 % | 0.679 (7, 7) |
| hono-context | O4 | 5 + 2 | 62,639.24 | -0.2 % | -0.4 % | -1.9 % | -13.2 % | -6.7 % | -0.9 % | -1.5 % | +0.0 % | 0.964 (7, 7) |
| synthetic-650 | O4 | 10 + 0 | 180,818.27 | -0.0 % | -0.3 % | -0.2 % | -4.8 % | 0 | +0.4 % | +0.0 % | +0.0 % | 0.321 (10, 10) |
| query-client | O4 | 3 + 4 | 186,711.91 | -0.2 % | -1.9 % | -1.0 % | -0.9 % | -13.1 % | -1.2 % | -2.6 % | +0.0 % | 0.607 (7, 7) |

### Holdout excalidraw-history (canonical, vs O0)

| graph | arm | units switched (nodes + members) | decide ms | length | through | crossings | unrel. overlap | own-row | corners | detour p95 | port max | est~real ρ (n, real gain > 0) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| excalidraw-history | O0 | 0 + 0 | 0.34 | 909,316 | 218 | 8,460 | 27,338 | 0 | 179 | 1.297 | 98 | None (0, 0) |
| excalidraw-history | O4 | 9 + 0 | 39,327.96 | -0.2 % | -0.5 % | -1.0 % | -0.0 % | 0 | +0.0 % | +0.0 % | +0.0 % | -0.267 (9, 9) |

### Known validation graphs (canonical, vs O0)

| graph | arm | units switched (nodes + members) | decide ms | length | through | crossings | unrel. overlap | own-row | corners | detour p95 | port max | est~real ρ (n, real gain > 0) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| anchor-fixture | O0 | 0 + 0 | 0.18 | 40,646 | 14 | 322 | 45 | 21 | 67 | 2.042 | 26 | None (0, 0) |
| anchor-fixture | O1 | 5 + 0 | 0.82 | -3.8 % | +0.0 % | -2.5 % | -66.7 % | -47.6 % | -6.0 % | +0.0 % | +0.0 % | 0.9 (5, 5) |
| anchor-fixture | O1m | 4 + 5 | 0.52 | -10.4 % | +7.1 % | -34.2 % | -33.3 % | -76.2 % | -20.9 % | -16.3 % | +0.0 % | 0.683 (9, 9) |
| anchor-fixture | O3m | 5 + 5 | 0.86 | -10.7 % | +7.1 % | -31.1 % | -66.7 % | -47.6 % | -20.9 % | -16.0 % | +0.0 % | 0.77 (10, 10) |
| anchor-fixture | O4 | 1 + 2 | 340.46 | -3.0 % | +0.0 % | -9.3 % | +0.0 % | -19.0 % | -9.0 % | -16.4 % | +0.0 % | -1 (3, 3) |
| typeorm-entity-manager | O0 | 0 + 0 | 0.19 | 2,038,413 | 266 | 28,400 | 0 | 730 | 767 | 1.697 | 554 | None (0, 0) |
| typeorm-entity-manager | O1 | 44 + 0 | 2.93 | -1.1 % | +16.9 % | +37.2 % | 0 | +47.7 % | +0.0 % | +0.0 % | +0.0 % | 0.409 (44, 42) |
| typeorm-entity-manager | O1m | 52 + 33 | 7.79 | -3.2 % | +12.4 % | +4.4 % | 0 | -64.7 % | -19.2 % | -3.9 % | +0.0 % | 0.857 (85, 84) |
| typeorm-entity-manager | O3m | 52 + 33 | 13.53 | -3.2 % | +13.2 % | +4.4 % | 0 | -64.8 % | -19.2 % | -3.9 % | +0.0 % | 0.857 (85, 85) |
| typeorm-entity-manager | O4 | 0 + 9 | 186,234.6 | -0.5 % | -7.5 % | -4.0 % | 0 | -29.5 % | -7.8 % | +0.0 % | +0.0 % | 0.317 (9, 9) |
| typeorm-select-qb | O0 | 0 + 0 | 0.67 | 4,739,295 | 302 | 103,638 | 0 | 1,039 | 1,448 | 1.992 | 990 | None (0, 0) |
| typeorm-select-qb | O1 | 12 + 0 | 1.95 | -0.1 % | +4.3 % | +4.0 % | 0 | +5.6 % | +0.0 % | +0.0 % | +0.0 % | 0.287 (12, 12) |
| typeorm-select-qb | O1m | 29 + 48 | 4.83 | -0.4 % | +11.3 % | -12.5 % | 0 | -38.7 % | -2.4 % | +0.0 % | +0.0 % | 0.568 (77, 75) |
| typeorm-select-qb | O3m | 32 + 48 | 9.91 | -0.4 % | +10.9 % | -12.6 % | 0 | -38.7 % | -2.4 % | +0.0 % | +0.0 % | 0.595 (80, 76) |
| typeorm-select-qb | O4 | 0 + 14 | 186,082.39 | -0.2 % | -0.7 % | -2.9 % | 0 | -16.2 % | -0.9 % | +0.0 % | +0.0 % | 0.099 (14, 14) |
| excalidraw-scene | O0 | 0 + 0 | 0.22 | 2,436,319 | 431 | 26,618 | 223,103 | 120 | 523 | 1.479 | 90 | None (0, 0) |
| excalidraw-scene | O1 | 58 + 0 | 3.76 | -0.4 % | -0.7 % | +1.1 % | -3.1 % | -18.3 % | +0.4 % | -5.7 % | +0.0 % | 0.309 (58, 50) |
| excalidraw-scene | O1m | 58 + 12 | 4.4 | -0.6 % | +0.2 % | +1.1 % | +0.4 % | -84.2 % | -6.5 % | -6.1 % | +0.0 % | 0.367 (70, 62) |
| excalidraw-scene | O3m | 68 + 12 | 15.44 | -0.7 % | +1.2 % | +1.5 % | +0.3 % | -89.2 % | -6.3 % | -6.1 % | +0.0 % | 0.487 (80, 72) |
| excalidraw-scene | O4 | 2 + 3 | 180,822.38 | -0.0 % | -0.2 % | -0.1 % | -0.0 % | -10.8 % | -1.0 % | +0.0 % | +0.0 % | 0.5 (5, 5) |
| datefns-format | O0 | 0 + 0 | 0.14 | 1,484,519 | 319 | 16,565 | 2,244,204 | 0 | 572 | 1.801 | 88 | None (0, 0) |
| datefns-format | O1 | 33 + 0 | 1.6 | -1.3 % | -0.3 % | -2.6 % | -15.7 % | 0 | +0.0 % | -1.0 % | +0.0 % | 0.861 (33, 33) |
| datefns-format | O1m | 33 + 0 | 1.16 | -1.3 % | -0.3 % | -2.6 % | -15.7 % | 0 | +0.0 % | -1.0 % | +0.0 % | 0.861 (33, 33) |
| datefns-format | O3m | 49 + 0 | 5.21 | -1.5 % | +1.6 % | +9.6 % | -74.9 % | 0 | +0.0 % | -11.3 % | +27.3 % | 0.823 (49, 46) |
| datefns-format | O4 | 12 + 0 | 101,524.68 | -0.4 % | -2.5 % | -2.2 % | -9.7 % | 0 | +0.0 % | -3.6 % | +0.0 % | 0.503 (12, 12) |
| vite-server | O0 | 0 + 0 | 1.24 | 40,897,349 | 3,547 | 1,559,601 | 41,415,558 | 881 | 7,203 | 1.556 | 282 | None (0, 0) |
| vite-server | O1 | 62 + 0 | 15.53 | -0.0 % | -0.1 % | -0.1 % | -0.2 % | +1.7 % | -0.3 % | -1.4 % | +0.0 % | 0.46 (62, 56) |
| vite-server | O1m | 62 + 40 | 18.61 | -0.1 % | +0.1 % | +0.3 % | -0.9 % | -18.7 % | -2.8 % | -4.2 % | +0.0 % | 0.761 (102, 95) |
| vite-server | O3m | 75 + 40 | 53.61 | -0.1 % | +0.2 % | +0.3 % | -1.0 % | -21.1 % | -3.0 % | -4.8 % | +0.0 % | 0.797 (115, 109) |
| vite-server | O4 | 0 + 0 | 233,770.57 | +0.0 % | +0.0 % | +0.0 % | +0.0 % | +0.0 % | +0.0 % | +0.0 % | +0.0 % | None (0, 0) |

### Refined combination (product R3q incl. R4-A): O0+R3q vs O4+R3q

| graph | through O0 → O4 | crossings O0 → O4 | length O0 → O4 | unrel. overlap O0 → O4 | own-row O0 → O4 | pass (through ≤ +2 %, crossings ≤ +2 %, length falls) |
|---|---|---|---|---|---|---|
| orientation-fixture | 17 → 18 (+5.9 %) | 430 → 468 (+8.8 %) | 164,630 → 161,874 (-1.7 %) | 16,147 → 20,193 (+25.1 %) | 0 → 0 | **no** |
| demo-d2 | 7 → 7 (+0.0 %) | 399 → 412 (+3.3 %) | 96,844 → 95,079 (-1.8 %) | 953 → 953 (+0.0 %) | 0 → 0 | **no** |
| hono-context | 224 → 222 (-0.9 %) | 12,848 → 12,794 (-0.4 %) | 2,162,103 → 2,158,713 (-0.2 %) | 187,793 → 192,217 (+2.4 %) | 58 → 52 (-10.3 %) | yes |
| synthetic-650 | 681 → 684 (+0.4 %) | 202,311 → 202,239 (-0.0 %) | 6,371,955 → 6,355,621 (-0.3 %) | 6,514,802 → 6,264,370 (-3.8 %) | 0 → 0 | yes |
| query-client | 432 → 423 (-2.1 %) | 40,917 → 40,509 (-1.0 %) | 2,713,682 → 2,714,489 (+0.0 %) | 228,090 → 167,641 (-26.5 %) | 444 → 347 (-21.8 %) | **no** |
| excalidraw-history | 118 → 115 (-2.5 %) | 7,670 → 7,682 (+0.2 %) | 982,719 → 981,966 (-0.1 %) | 133,567 → 133,281 (-0.2 %) | 0 → 0 | yes |

## Reading

**1. The fixed port side is a real but small cause of detours at graph level.**
- With canonical routes, the cheap policies shorten total length by 0.1–2.6 % on the tuning set and by up to 10.7 % on
  the small anchor fixture.
- Every switched unit's own relations got shorter in most cases (`real gain > 0` column).
- **The user's observation reproduces:** on the fixture, nodes entered from the far side switch sides and their long
  wrap-arounds disappear (screenshots `orientation-fixture-O0-R0.png` vs `-O4-R0.png`).

**2. The cheap estimate is directionally right but blind to side effects.**
- It predicts the sign of a unit's own gain well: 74–100 % of switched units really gain, with Spearman 0.2–1.0 for the
  cheap policies.
- It does not see what the switch does to **other** relations:
  - **through-node edges:** they rise, e.g. demo-d2 +2 edges and typeorm-em +12–17 %. The likely mechanism is that
    the bezier from the new side crosses a neighbouring card; it was not traced edge by edge;
  - **own-row intersections:** hono's rise comes with class-header switches. The likely mechanism is header lines
    and member stubs sharing one border; it was not traced edge by edge;
  - **unrelated overlap:** member flips put more stubs into shared channels (query +20 %).

**3. Member-row swaps are the strongest single lever**, and the most double-edged.
- **Own-row intersections collapse:**

  | graph | own-row, O0 → O1m |
  |---|---|
  | typeorm-em | 730 → 258 |
  | typeorm-select-qb | 1,039 → 637 |
  | excalidraw-scene | 120 → 19 |
  | query | 586 → 430 |
  | anchor | 21 → 5 |
  | fixture | 5 → 0 |

  The member relations no longer leave on the side away from their partner and wrap back over the card.
- **But through-node edges rise:** typeorm-em +12 %, select-qb +11 %, anchor +7 %.

**4. O4 removes the side effects by checking real routes, and the gains shrink with them.**
- Length falls only 0–1.5 %, crossings 0.1–9.3 %, and through-node edges 0.2–7.5 %.
- It costs 0.3–234 s per graph in the lab (PERFORMANCE-ANALYSIS.md).
- **On vite it kept O0:** no candidate could be verified as a strict improvement within 180 s.

**5. Under refined routing the canonical gains mostly vanish.**
- The refiner already reroutes the wrap-arounds that orientation removes.
- What is left can even reverse: fixture crossings +8.8 %, demo-d2 crossings +3.3 %.
- Only hono, synthetic-650 and the holdout keep a small net gain.

## Sensitivity (post-hoc, not used for the verdict): cheap member policies + refined, against O0 + refined

| graph | arm | refined through | crossings | length | unrelated overlap | own-row |
|---|---|---|---|---|---|---|
| orientation-fixture | O1m | +23.5 % | +1.6 % | -3.0 % | +24.9 % | 0 → 0 |
| orientation-fixture | O3m | +23.5 % | +1.9 % | -3.8 % | +24.6 % | 0 → 0 |
| demo-d2 | O1m | +0.0 % | -1.0 % | -1.7 % | +51.7 % | 0 → 1 |
| demo-d2 | O3m | +14.3 % | -0.5 % | -2.7 % | +87.3 % | 0 → 1 |
| hono-context | O1m | +1.3 % | +2.4 % | -1.4 % | +4.2 % | +5.2 % |
| hono-context | O3m | +0.9 % | +1.9 % | -1.4 % | +3.8 % | +1.7 % |
| synthetic-650 | O1m | +0.1 % | -0.2 % | -0.3 % | -8.2 % | 0 → 0 |
| synthetic-650 | O3m | -3.2 % | -1.0 % | -0.2 % | -7.4 % | 0 → 0 |
| query-client | O1m | -4.4 % | -4.0 % | -0.3 % | +10.1 % | -37.4 % |
| query-client | O3m | -1.6 % | -3.8 % | -0.4 % | -8.3 % | -39.0 % |
| anchor-fixture | O1m | -25.0 % | -43.1 % | -8.6 % | 0 → 1209 | -100.0 % |
| anchor-fixture | O3m | -25.0 % | -40.4 % | -8.6 % | 0 → 1194 | -58.8 % |
| typeorm-entity-manager | O1m | -25.4 % | -14.5 % | +1.4 % | 0 → 0 | -92.7 % |
| typeorm-entity-manager | O3m | -25.0 % | -14.5 % | +1.4 % | 0 → 0 | -92.7 % |
| typeorm-select-qb | O1m | +6.3 % | -15.6 % | +0.5 % | 0 → 0 | -71.7 % |
| typeorm-select-qb | O3m | +9.7 % | -15.5 % | +0.4 % | 0 → 0 | -71.7 % |
| excalidraw-scene | O1m | -9.7 % | -3.7 % | +0.8 % | +18.1 % | -91.4 % |
| excalidraw-scene | O3m | -9.7 % | -3.0 % | +0.6 % | +1.1 % | -98.6 % |
| datefns-format | O1m | +8.0 % | -2.7 % | -0.3 % | -1.9 % | 0 → 0 |
| datefns-format | O3m | -12.3 % | -2.4 % | +0.0 % | -66.0 % | 0 → 0 |
| excalidraw-history | O1m | -2.5 % | +0.4 % | -0.5 % | +7.7 % | 0 → 0 |
| excalidraw-history | O3m | -0.8 % | +0.3 % | -0.6 % | -5.5 % | 0 → 0 |
