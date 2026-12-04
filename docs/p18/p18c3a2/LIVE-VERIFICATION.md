# P18-C3A2 — Live verification (isolated VS Code)

## Environment

- Profile `C:\dev\p13\p18c3-review`, verification VSIX installed. Launcher `docs/p18/tools/c3-launch.ps1`, CDP 9353,
  profile-only diagnostics on.
- **The user's own VS Code windows were not touched.**

**Fixed per graph:** one window, one analysis, one layout profile (taken at first draw), the same levels and Fit for
the three modes of `cogic.experimental.edgeRouting`:

| mode | what it is |
|---|---|
| C = `canonical` | P18-C1 canonical routes (default) |
| H = `hybrid` | P18-C3A |
| R = `refined` | P18-C3A2: simplification + G2 crossing guard + validated nudging |

**Metric:** `__cogicWebglDebug.metrics()`, P18-C1 `measureGeometry` on the webview's routes. Live values are not mixed
with lab values.

## Readability (C / H / R)

| graph | level | edges | through-node edges | crossings | overlap | length | bends |
|---|---|---|---|---|---|---|---|
| anchor-fixture | Symbol | 32 | 4 / 4 / 4 | 159 / 192 / **160** | 7,444 / 10,477 / 9,457 | 24,959 / 27,063 / 26,778 | 28 / 57 / 55 |
| demo-d2 | Symbol | 37 | 8 / 2 / **3** | 159 / 175 / **138** | 4,381 / 9,643 / 9,759 | 26,352 / 28,342 / 29,288 | 10 / 43 / 61 |
| hono-context | Symbol | 198 | 99 / 33 / **74** | 3,134 / 3,627 / **2,895** | 61,513 / 133,939 / 98,271 | 232,440 / 259,407 / 249,342 | 60 / 438 / 306 |
| hono-context | File | 53 | 17 / 5 / 12 | 386 / 365 / **306** | 17,605 / 34,325 / 34,045 | 47,968 / 53,698 / 53,510 | 20 / 101 / 89 |
| query-client | Symbol | 254 | 71 / 43 / **61** | 8,566 / 10,626 / **7,504** | 184,583 / 312,470 / 284,778 | 441,661 / 497,662 / 470,887 | 106 / 434 / 366 |
| query-client | File | 101 | 27 / 11 / 23 | 1,418 / 1,303 / **922** | 53,068 / 106,873 / 113,528 | 126,751 / 141,868 / 144,446 | 26 / 232 / 184 |
| **typeorm (holdout)** | Symbol | 319 | **0 / 0 / 4** | 15,482 / 21,324 / **15,436** | 347,218 / 667,213 / 368,301 | 794,235 / 965,452 / 803,243 | 124 / 808 / 261 |
| typeorm (holdout) | File | 28 | 7 / 1 / 2 | 115 / 119 / **90** | 5,003 / 8,971 / 7,683 | 23,249 / 24,940 / 24,940 | 4 / 31 / 28 |
| excalidraw-scene | Symbol | 138 | 49 / 27 / 39 | 2,591 / 2,733 / **2,303** | 80,341 / 104,293 / 121,463 | 218,771 / 238,018 / 236,779 | 44 / 217 / 190 |
| synthetic-650 | Symbol | 130 | 9 / 0 / 6 | 1,959 / 2,152 / **1,834** | 71,927 / 97,191 / 93,562 | 120,765 / 129,439 / 126,422 | 58 / 179 / 148 |
| vite-server | Symbol | 884 | 562 / 288 / **420** | 97,018 / 92,254 / **88,515** | 1,485,719 / 2,192,680 / 1,972,830 | 2,647,968 / 2,894,179 / 2,828,671 | 146 / 1,714 / 1,104 |
| vite-server | File | 663 | 376 / 376 / 376 | identical | identical | identical | identical |

- **vite File is identical in all three modes:** the measurement ran before vite's File batch swapped (batch about
  1.6 s; the harness waited 1.5 s after the level switch). It is **not evidence**.
- All rows, with Folder: `raw/live/live-tables.md`.

## What the refined mode changes against canonical

**Better**
- **Crossings at Symbol are lower on 7 of 8 graphs** (−6 … −13 %). The anchor fixture is +1 (159 → 160).
  - File: −7 … −40 % on 6 graphs; but the anchor fixture's File rose 17 → 22 (+29 %).
  - In C3A hybrid, Symbol crossings rose on 6 of 7 graphs.
- **Through-node edges fall on 6 of 8 graphs** (−25 … −63 %: Hono 99 → 74, vite 562 → 420, demo 8 → 3). The
  reduction is smaller than hybrid's (−27 … −100 %).

**Worse**
- **On the holdout (typeorm Symbol) through-node edges rise from 0 to 4.** A selected detour or search clears
  headless-model hits but crosses cards in the live geometry.
- **Overlap** is still above canonical (+6 … +123 % Symbol; demo-d2 is the worst) but below hybrid on 6 of 8 graphs.
- **Length** +1 … +11 %.
- **Bends** ×2–7.6 against canonical, below hybrid on 7 of 8 graphs.

**Visual review**
- `screenshots/<graph>-<level>-<mode>.png`: three modes, same canvas and Fit command, Inspector hidden.
- Refined is visibly calmer than hybrid where many detours ran in parallel: fewer stacked orthogonal runs, more of
  the canonical curves kept.
- **The user's review decides.**

## Renderer parity and export

- **WebGL vs React Flow under refined mode** (`parity-check`, demo-d2 Symbol, after the swap): 37 / 37 edges,
  structure mismatches 0, max 1 px.
- The SVG export snapshots React Flow's DOM, so it carries the same routes.
- E2E export-viewport runs under React Flow in both modes (REPORT.md). **The WebGL routes are checked by the parity
  comparison, not by the React Flow suites.**

## Stability (demo-d2, refined; raw `raw/live/stability-demo-d2-refined.json`)

| step | nodes moved | Symbol routes vs reference |
|---|---|---|
| level round trips (× 2), Auto SZ | 0 | identical |
| Edge Focus, **Multi-Focus (two cards, asserted)** | 0 | subsets of the same routes |
| Inspector shown / hidden **with the Multi-Focus selection still active** | 0 | **identical (37 / 37)**: focus did not change lanes or choices |
| collapse → expand one file | 0 | not comparable (a selection was still active: 30 edges shown) |
| depth 2 → 1 → 2, root → other → back | 0 | identical on return |

**Routing never moved a node. Every return to a state gave identical routes.**

## Not verified live

- Renderer fallback / Retry under refined mode.
- Runtime Debug.
- Long-session memory.
- The 650-node transition benchmark.
- Lane stability when a relation is added after the swap.
