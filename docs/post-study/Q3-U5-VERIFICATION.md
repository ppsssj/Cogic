# Q3 U5 — integrated verification (2026-12-31)

Build: local branch `integration/q3-u5-prep` = development head `b416ac4` (#127 merged) + #121 (React Flow props label) + #126 (aggregated Inspector props) + #125 (`verify:screens`, conflict resolved). Not pushed. Baseline for "Before": a worktree of the development head `b416ac4`.
Resources at the start: 15 GB free, CPU 11 %, no VS Code running; the `density.mjs` runs waited twice for the guard (CPU 100 % came from another project's `tsserver`, not touched).

## Results
| Check | Result |
|---|---|
| `npm run check:pr` on the integrated build | pass: lint 0 errors (93 / 7 warnings, unchanged), build, 74 pure files / 704 passing (with the label-overlap measure: 75 / 709) |
| `verify:screens --export --baseline <dev head>` (both renderers) | **48/48 PASS**, 1 NOTE (React Flow has no working View buttons: layer pinning not applicable, as designed). Covers Z1-Z6 (layer and props label per zoom, golden path), M (Alt and Ctrl wheel = plain wheel, 20 steps), F (Card selection keeps the layer), H (policy `fixed` shows no label), AG1-4 (aggregates), P1-P3 (React Flow = WebGL zoom path, label count and text), switch S1-S7 (renderer change at run time and back), X (JPG / SVG / HTML export carry no props label, WebGL exports identical zoomed in and out), B (zoom and layer path equal the Before build's, 29 steps, both renderers) |
| #126 acceptance test (agent-harness `examples/cogic-u4`, 11 checks) on the integrated build | **11/11**. A first run showed U3 failing: the test script normalises paths only under `c:/dev/harness-runs/<a>/<b>/workspace`; my output folder was elsewhere, so the same text compared unequal. Tool defect, not a product defect; re-run in a normalising folder: 11/11 |
| Performance | `verify:screens` takes no frame measurements: NOT_RUN. Only the build is compared: main webview chunk 798,669 -> 800,490 bytes (+1,821, +0.2 %), WebGL chunk unchanged (455,275) |
| Host suite `npm test` | NOT_RUN (heavy; 697 passing at the U3 head) |

## Label density on real projects (`e2e/screens/density.mjs`, classifier `src/shared/labelOverlap.ts`)
Counts are labels that cover something, as "all drawn / on screen". Fixed zoom sweep from Fit to the zoom limit, then three dense clusters.
| Project (depth 2) | Props labels | WebGL card / label / edge | React Flow card / label / edge |
|---|---|---|---|
| `PortFolio_ppsssj-2/src`, root `PortfolioPage.tsx` (the #122 project) | 8 | 0 / 0 / 4 (on screen: 0 / 0 / 0) | **2** / 0 / 6 (on screen: **1** / 0 / 1) |
| `webview-ui/src` (Cogic), root `App.tsx` | 45 | 0 / 0 / 38 (none on screen) | **5** / **6** / 43 (none on screen) |
- On screen the one measurable case: React Flow lays the "id: 3 values / 3 sites" label over the `CreatorSection()` card; WebGL puts the same label above the card on a leader line. Screens: below.
- Cause (corrected 2026-12-31; an earlier version of this line said React Flow has no `placeLabels`, which was wrong): React Flow already uses the shared placement store (`labelPlacementStore`, `useLabelPoint`) with the card obstacles, but in its interactive "edge" mode a props label alone on its node pair is placed by `labelPointOnPath` (a point ON the route; no repair pass, no leader), and React Flow draws no leader line. WebGL places every label in one `placeLabels` pass, whose repair pass moves a label next to the route and joins it with a leader.
- Not reproduced: a dense on-screen state. The largest cluster has 3 labels within 350 px, so label-over-label on screen has no case to measure. The `webview-ui/src` copy has no `node_modules`, so its graph is mostly far-apart external nodes (38 diagnostics); it shows the sweep counts, not a readable state. That is a limit of the sample, not evidence that density is fine.
- Tool limits: obstacle labels are props labels only; React Flow's own edge is the nearest route to the label centre.
- Unexplained, not a verified defect: on `webview-ui/src` at zoom 0.3762 to 0.4443 WebGL shows the File layer while React Flow shows Symbol (P1 passes on the fixtures). Recorded in STATE.md for investigation.

## Screens for the owner's review
Before = development head, After = integrated build; same project, settings, zoom and camera.
- All main screens side by side (WebGL, React Flow, Before / After): `C:\dev\q3-u5-out\run1\report.html`
- Props label by zoom (Fit, 1.0-1.3, 1.6+; WebGL and React Flow, current and baseline): `C:\dev\q3-u5-out\run1\{current,baseline}-{webgl,reactflow}-zoom\shots\` (`fit`, `step-14`, `step-16`, `step-22`, `focus-card`)
- Aggregated relations, collapsed and with the Inspector: `C:\dev\q3-u5-out\run1\current-{webgl,reactflow}-aggregate\shots\`
- #126 Before / collapsed / Header expanded / Footer expanded: `C:\dev\harness-runs\u4-out\evidence\u4-aggregate-inspector-before-after.png`; the integrated build's own: `C:\dev\harness-runs\q3-u5\u4acc\shots\`
- Dense real project (Portfolio), WebGL vs React Flow at the densest cluster: `C:\dev\q3-u5-out\density-portfolio\{webgl,reactflow}\shots\*-cluster1.png`; numbers: `...\density.json`
