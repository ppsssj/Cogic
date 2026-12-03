# P18-C2B — Live benchmark in an isolated VS Code profile

## Setup

**The review environment** (`C:\dev\p13\p18c2b-review`):
- its own `user-data` and `extensions` folders, with the verification VSIX installed;
- maximized new windows; trust, update, git and telemetry off;
- the user's own VS Code windows were not touched.

**Settings and switching**
- The hidden setting `cogic.experimental.layoutOrder` = `original` | `cards` | `guarded` is written to the profile's
  `settings.json`.
- The webview switches live; the setting is not declared in `package.json`.

**Launcher and diagnostics** — `docs/p18/tools/c2b-launch.ps1`:
- CDP port 9352;
- profile-only diagnostics on: `COGIC_PIPELINE_PROFILE` (the debug snapshot);
- `COGIC_LAYOUT_ORDER_DUMP`: the worker's input graphs, to replay a live decision in the lab.

**Harness** — `docs/p18/tools/c2b-live.mjs`, run per graph by `c2b-live-all.sh`.
- One graph, one window: the same projection, profile, levels and metric for all three modes.
- The profile is taken once at the first draw and shared by the three modes.
- The metric is `window.__cogicWebglDebug.metrics()`: P18-C1 `measureGeometry` on the webview's own canonical routes
  and obstacles.
- **Live absolute values are not lab values and are not mixed with them.** The live graph is the workspace analysis
  of the real panel. The default Symbol view has the non-root folders collapsed. The canvas aspect is about 0.96 with
  the Inspector open at first draw, versus 1.6 in the lab.

**Screenshots** — `screenshots/<graph>-<level>-<mode>.png`:
- after "Fit Graph" on the same canvas size, so the same fit rule sets the scale (fit zoom listed below);
- Inspector hidden.

## Decisions in the real product

| graph | live nodes / relations sent | aspect | first usable graph (ms) | mode | decision | reason | worker round trip (ms) | boxes moved, default Symbol view |
|---|---|---|---|---|---|---|---|---|
| anchor-fixture | 20 / 38 | 0.83 | 944 | guarded | original | fallback | 71 | 0 / 7 |
| demo-d1 | 18 / 42 | 0.96 | 1,860 | guarded | original | no change | 72 | 0 / 12 |
| demo-d2 | 34 / 60 | 0.96 | 1,063 | guarded | **cards (B)** | accepted | 94 | **0 / 13** |
| hono-context | above budget, not sent | 0.96 | 6,404 | guarded | original | budget | — | 0 / 50 |
| query-client | 336 / 942 | 0.96 | 4,103 | guarded | original | fallback | 1,424 | 0 / 22 |
| excalidraw-scene (holdout) | 243 / 621 | 0.96 | 4,455 | guarded | original | fallback | 948 | 0 / 27 |
| synthetic-650 | above budget, not sent | 0.96 | 1,876 | guarded | original | budget | — | 0 / 11 |
| vite-server | above budget, not sent | 0.96 | 22,049 | guarded | original | budget | — | 0 / 118 |

`cards` mode gave the same decisions. Full table with both modes: `raw/live/live-tables.md`.

**What the user sees:** in 8 live graphs the guarded layout changed nothing in the default view.
- **Hono, 650 and vite** are above the budget: the live analysis of the whole workspace is larger than the lab's
  `src`-only graph.
- **query-client and the holdout:** the guard fell back. On query-client the live graph and the 0.96 aspect give a
  different result from the lab's 1.6, where C5-lite was accepted.
- **demo-d2:** the only accepted decision (B). It moves cards only inside files, and the default Symbol view shows
  those files collapsed.

## demo-d2 with every group expanded (where B shows)

`screenshots/demo-d2-symbol-expanded-original.png` / `-guarded.png`: same Fit zoom 0.155.

| | edges | crossings | through-node edges | bends | length | boxes moved |
|---|---|---|---|---|---|---|
| original | 60 | 366 | 28 | 19 | 74,952 | — |
| guarded (B) | 60 | 365 | **29** | 17 | 72,315 (−3.5 %) | 2 of 39 |

- The headless guard (canonical Symbol state, lab measure) accepted B.
- The live measure of the user-expanded state shows **one more through-node edge**.
- The guard compares canonical states with a headless reproduction of the routes. It does not guarantee the live
  numbers of every user state. Recorded as a limitation.

## Live metric per level (original; guarded identical except where noted)

| graph | level | edges | crossings | through-node edges | bends | length | fit zoom |
|---|---|---|---|---|---|---|---|
| anchor-fixture | Symbol / File | 32 / 11 | 159 / 17 | 4 / 0 | 28 / 6 | 24,959 / 7,702 | 0.264 / 0.389 |
| demo-d2 | Symbol / File / Folder | 37 / 24 / 24 | 159 / 80 / 81 | 8 / 6 / 5 | 10 / 6 / 2 | 26,352 / 18,264 / 17,187 | 0.277 |
| hono-context | Symbol / File | 198 / 53 | 3,134 / 386 | 99 / 17 | 60 / 20 | 232,440 / 47,968 | 0.151 / 0.231 |
| query-client | Symbol / File | 254 / 101 | 8,619 / 1,418 | 70 / 27 | 112 / 26 | 441,154 / 126,751 | 0.133 / 0.231 |
| excalidraw-scene | Symbol / File | 138 / 80 | 2,451 / 925 | 46 / 17 | 52 / 14 | 268,274 / 108,853 | 0.135 / 0.188 |
| synthetic-650 | Symbol / File | 130 / 128 | 1,959 / 2,057 | 9 / 26 | 58 / 64 | 120,765 / 110,425 | 0.311 / 0.319 |
| vite-server | Symbol / File | 884 / 663 | 97,018 / 55,813 | 562 / 382 | 146 / 60 | 2,647,968 / 1,831,530 | 0.100 |

**Guarded equals original on every row.** Nothing moved in the default views, so the live metric could not differ.

## Visual review

- The screenshot pairs per graph and level are pixel-identical in layout, because no box moved. Labels and
  anti-aliasing may differ by a frame.
- The demo-d2 expanded pair differs in 2 cards of one file.
- **Better numbers would not prove readability anyway.** Here the numbers do not even move, so readability is
  unchanged by construction in the default views.
- The user can compare live in the isolated profile (REPORT.md, "How to review").

## Renderer parity under guarded mode (P18-C1)

`parity-check.mjs`, demo-d2, Symbol, guarded mode applied (decision B):
- WebGL 37 edges, React Flow 37, compared 37;
- missing 0, structure mismatch 0;
- max coordinate difference 1 px (median 0), over 1 px: 0.

Raw: `raw/live/parity-demo-d2-guarded.json`.
