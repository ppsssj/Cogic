# B7 layer reach: every Auto layer is reachable (Symbol -> File -> Folder)

Policy `adaptive` only. `fixed` and `density` are unchanged.

## Cause (found in the source)

`adaptiveZoomOutLimit` limited the zoom-out at the drawn layer's fit zoom (x0.9) unless the next coarser layer (a) held at least 2 units, (b) held at most
`aggregationGain` (0.6) of this layer's units, and (c) was readable there. Anything else counted as "nothing to gain" and stopped the zoom-out
*before* the layer change could happen: 13 files in 10 folders (0.77) never reached Folder (File was stopped at 0.296; the change comes at about 0.17), and a one-file
graph never left Symbol (its File layer has one unit). Aggregation was used as a gate, not as a hint, and the number of nodes decided access.

## What changed

- The zoom-out limit applies from the top layer (Folder) on only. No layer below it is blocked, whatever it aggregates or how few nodes there are.
- Aggregation moves *when* a layer is left on the way out (`aggregationTiming`, default 1.5): a layer's cells must be `1 + timing x (1 - coarser units / own units)` times
  larger to be kept (units over the whole graph, so nothing shifts while zooming; no effect when the coarser layer has a single unit). A higher gain changes earlier; a low
  gain only later. Readability (label size, 11 px target, lower-quartile card room, hysteresis) is unchanged.
- The decision gets `totals` (units per layer of the graph) next to what is in view; the limit no longer reads them.

## Measured (real window, Playwright-Electron, WebGL; the same wheel input everywhere: Fit, 45 steps out, 45 in, 45 out, x1.095 per step)

| graph (root, Depth) | layers reached before | after | zoom-out end before | after |
|---|---|---|---|---|
| single file (demo `checkout.ts`, 0) | Symbol | Symbol, File, Folder | Symbol 0.90 | Folder 0.160 (header 6.7 px) |
| single file (fixture `checkoutFlow.ts`, 0) | Symbol | Symbol, File, Folder | Symbol 0.67 | Folder 0.166 |
| 6 files in one folder (2) | Symbol, File | Symbol, File, Folder | File 0.313 | Folder 0.161 |
| demo, low gain: 13 files in 10 folders (2, 3) | Symbol, File | Symbol, File, Folder | File 0.296 (header 10.7 px) | Folder 0.200 (8.4 px) |
| fixture, several folders (3) | Symbol, File | Symbol, File, Folder | File 0.485 | Folder 0.199 |
| high gain: 13 files in 4 folders (2, 3) | all | all | Folder 0.158 | Folder 0.240 (10.1 px) |

Layer changes per sweep never exceed the layers crossed (no back and forth); zoom reversals during a monotone wheel sweep: 0; abrupt zoom steps: 0; the camera centre
moves at most 1 world unit inside a layer; overlaps and group exits: 0; edge ends within the normal arrowhead gap. The layer is left at a higher zoom than it is
re-entered at (hysteresis), e.g. demo Depth 3: File -> Folder at 0.200, Folder -> File at 0.217.

Entry zoom of File / Folder on the way out, by `aggregationTiming` (pure decision, shapes of the graphs above):

| graph | 0 (readability only) | 1.5 (default) | 3 |
|---|---|---|---|
| one file | 0.25 / 0.17 | 0.25 / 0.17 | 0.25 / 0.17 |
| 6 files, one folder | 0.25 / 0.17 | 0.28 / 0.17 | 0.35 / 0.17 |
| 13 files, 10 folders | 0.25 / 0.17 | 0.28 / 0.20 | 0.35 / 0.22 |
| 13 files, 4 folders | 0.25 / 0.17 | 0.26 / 0.24 | 0.31 / 0.30 |
| 12 files, 3 folders | 0.25 / 0.17 | 0.28 / 0.25 | 0.35 / 0.31 |

## Contracts and the earlier fixes (same build)

Alt zoom out x45 holds the layer to 0.10 and back; a pinned Symbol layer holds to 0.10; Auto returns to the zoom-decided layer, one step keeps it, Fit Graph returns to File 0.329 (`contracts.mjs`).
Focus release: 13/13 (`focus-release.mjs`, Depth 0). Focus Detail on the fixture, Depth 3: 0 overlaps or group exits, exact restoration, every card focused (`focus-detail.mjs`).
Unit tests 152 passing (new: reachability for five graph shapes, in order and without back and forth; timing by gain; the limit only at Folder).

## Open (for the author)

- **Arrival size.** The Folder layer is reachable but is entered at zoom 0.16-0.24 while a Folder layout fits the pane at about 0.5: the graph then covers 0.1-6 % of the pane
  (names 6.7-10 px, so readable). That is the readability rule at work, not a block. A layout-fit-aware change (leave a layer when its own layout has been fully in view for a while) would
  enter Folder closer to its own fit; it needs the fit zoom of each layer's layout in the decision and its parameters are yours to choose. `aggregationTiming` 3 moves the change up to 0.22-0.31.
- Depth 1 of a one-file root shows the imports as external stubs, not files; use Depth 2 for multi-file graphs (the measured Depth 1 runs are File + externals).

Evidence: `C:\dev\cogic-vscode-sandbox\recordings\b7\lyr-before-*`, `lyr-after-*` (`steps.json`, `shots`), videos `compare4\layers-*.mp4` (left before, right after).
