# P18-C3A — Live verification (isolated VS Code)

## Environment

- **Isolated profile:** `C:\dev\p13\p18c3-review` (its own `user-data` / `extensions`), verification VSIX installed.
- **Launcher:** `docs/p18/tools/c3-launch.ps1`, CDP port 9353, profile-only diagnostics on (`COGIC_PIPELINE_PROFILE`).
- **The user's own VS Code windows were not touched.**
- **Hidden setting:** `cogic.experimental.edgeRouting` = `canonical` | `hybrid`, written to the profile's settings and
  applied live.

**Fixed per graph**
- the workspace, root file, depth and analysis;
- the layout profile, taken at first draw and shared by both modes;
- the levels, Fit-to-view on the same canvas.

**The metric** is `window.__cogicWebglDebug.metrics()`: P18-C1 `measureGeometry` on the webview's own routes and
obstacles.

**Live values are not lab values** (whole-workspace graphs; non-root folders collapsed by default). They are not mixed
with the lab tables.

## Readability metrics (canonical → hybrid)

| graph | level | edges | through-node edges | obstacle intersections | crossings | overlap | length | bends |
|---|---|---|---|---|---|---|---|---|
| anchor-fixture | Symbol | 32 | 4 → 4 | 6 → 6 | 159 → 192 (+21 %) | +41 % | +8 % | 28 → 57 |
| demo-d2 | Symbol | 37 | **8 → 2 (−75 %)** | 14 → 2 | 159 → 175 (+10 %) | +120 % | +8 % | 10 → 43 |
| demo-d2 | File | 24 | 6 → 3 (−50 %) | 6 → 3 | 80 → 86 (+8 %) | +69 % | +6 % | 6 → 22 |
| hono-context | Symbol | 198 | **98 → 31 (−68 %)** | 214 → 74 | 3,253 → 3,779 (+16 %) | +115 % | +12 % | 60 → 429 |
| hono-context | File | 53 | 15 → 11 (−27 %) | 17 → 12 | 429 → 376 (**−12 %**) | +135 % | +9 % | 14 → 100 |
| query-client | Symbol | 254 | **71 → 43 (−39 %)** | 320 → 108 | 8,566 → 10,626 (+24 %) | +69 % | +13 % | 106 → 434 |
| query-client | File | 101 | 27 → 11 (−59 %) | 33 → 16 | 1,418 → 1,303 (**−8 %**) | +101 % | +12 % | 26 → 232 |
| **excalidraw-scene (holdout)** | Symbol | 138 | **49 → 27 (−45 %)** | 202 → 76 | 2,591 → 2,733 (+5 %) | +30 % | +9 % | 44 → 217 |
| excalidraw-scene | File | 80 | 17 → 10 (−41 %) | 21 → 15 | 925 → 736 (**−20 %**) | +115 % | +13 % | 14 → 129 |
| synthetic-650 | Symbol | 130 | **9 → 0 (−100 %)** | 9 → 0 | 1,959 → 2,152 (+10 %) | +35 % | +7 % | 58 → 179 |
| synthetic-650 | File | 128 | 26 → 13 (−50 %) | 27 → 14 | 2,057 → 2,160 (+5 %) | +50 % | +9 % | 64 → 194 |
| vite-server | Symbol | 884 | **562 → 288 (−49 %)** | 2,421 → 1,376 | 97,018 → 92,254 (**−5 %**) | +48 % | +9 % | 146 → 1,714 |
| vite-server | File | 663 | 376 → 186 (−51 %) | 813 → 439 | 54,217 → 50,406 (**−7 %**) | +57 % | +11 % | 68 → 1,254 |

Full table, including Folder rows and the refiner method mix per view: `raw/live/live-tables.md`.

**What improved:** edges through unrelated cards, rows and headers, by 27–100 % wherever there were any (anchor: 4
remain, all fallbacks). Obstacle intersections fell by 29–100 %.

**What got worse**
- **Overlap rose by 30–148 % everywhere.** The product does not include the lab's channel nudging yet; orthogonal
  detours share obstacle-boundary channels.
- **Crossings:** +5 … +24 % at Symbol on 6 of 7 graphs, but −5 … −20 % at File on Hono, query, the holdout and vite.
- **Length** +6 … +13 %.
- **Bends ×2–17:** every rounded orthogonal corner counts.

**Visual comparison** — `screenshots/<graph>-<level>-<mode>.png`, same canvas and Fit command, Inspector hidden:
- Hybrid replaces the curves that cut across cards and member rows with rounded orthogonal detours along card edges.
- At Fit zoom the overall impression is close to canonical. More parallel orthogonal runs are visible where routes
  share a channel.
- **Better numbers are not proof of readability.** The user's review decides.

## Renderer parity (WebGL / React Flow / SVG export)

`parity-check.mjs` under hybrid mode, demo-d2, Symbol (the refiner had refined 12 edges: 7 detours, 5 searches):
- WebGL 37, React Flow 37, compared 37;
- structure mismatches 0, max difference 1 px (median 0).

The SVG export snapshots React Flow's DOM, so it carries the same routes.

Raw: `raw/live/parity-demo-d2-hybrid.json`.

## Exploration stability (demo-d2, hybrid)

Harness `c3-stability.mjs`; raw `raw/live/stability-demo-d2.json`.

| step | nodes moved | Symbol routes vs reference | refiner |
|---|---|---|---|
| Symbol → File → Folder → Symbol → Detail → Symbol, × 2 | **0** | **identical** at every return | Detail ↔ Symbol: 37 / 37 routes kept from the cache |
| Auto Semantic Zoom (wheel out / in), back to Symbol | 0 | identical | no new refinement |
| Edge Focus (one card) | 0 | (5 edges shown) | only the shown edges, from the cache |
| **Multi-Focus, two cards (click, Fit, Ctrl+click)** | 0 | (12 edges shown) | **asserted: both ids selected** |
| Inspector shown / hidden | 0 | identical | none |
| **one file collapsed → expanded again** | 0 | not comparable (a selection from the focus step was still active: 30 edges shown) | collapsed state refined 4 edges |
| depth 2 → 1 → 2 | 0 on return | **identical** on return | new state refined, then the depth-2 routes again |
| root `checkout.ts` → `cart.ts` → `checkout.ts` | 0 on return | **identical** on return | — |
| mode back to canonical | — | canonical routes | refiner released |

**Routing never moved a node** in any step. Returning to a state always gave the same routes.

**Camera:** P17-E's anchor code is unchanged; routing does not change boxes, so it has nothing to compensate.

## Regression suites

See REPORT.md, "Verification".
