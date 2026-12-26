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

## Layer fit zooms: the change follows the sizes of the layouts (second step)

Decision (author): keep every layer reachable, and decide *when* a layer is left from the real size of each layer's layout and its fit zoom instead of a fixed
aggregation factor. No forced Fit Graph, no camera move: only the thresholds of the existing zoom decision change.

### Method (`switchZoom`, `leaveZoom`, `adaptiveZoomOutLimit`; all ratios, no graph-specific number)

- CanvasPane computes, once per graph, collapsed state, profile and pane size, the zoom at which each layer's own layout fits the pane (`levelFits`: Folder, File, Symbol layouts, from the same
  inputs as the framing decision) and gives them to the decision with the units per layer.
- Relative zoom = zoom / the layer's own fit zoom (1: the layout just fits). A layer L is left for the next coarser layer C on the way out below `switchZoom(L)`:
  - `early` = `earlyShare` (0.8) x fit(L): not before L's own layout is clearly smaller than the pane, so a layer always keeps range below its fit;
  - `late` = `arrivalShare` (0.5) x fit(C): C should take over no later than when it would be half its own fit size;
  - between them by how much C condenses the graph (1 - units(C)/units(L)): little aggregation stays long (late), much leaves early;
  - `minLayerSpan` (1.3): L keeps at least this zoom range below the zoom the finer layer is left at (its readability limit or its own switch), or L would be skipped;
  - no fit-based rule when C has a single unit (a one-file or one-folder top is reached at the readability limit, as before).
  A layer is taken back on the way in above `1.12 x` the zoom it was left at (hysteresis); readability, label sizes, the 11 px target, the lower-quartile card room are unchanged.
- The zoom-out limit (top layer only, from the previous step) now also stays `minLayerSpan` below the zoom Folder is entered at, so Folder is never a dead end at its entry zoom.
- `fitAware: false` brings back the earlier cell-area timing, for comparison. Without fit zooms (React Flow, not synchronised yet) the earlier timing is used.

### Compared on the real window (same wheel input, `lyrA` = earlier cell-area timing, `lyrC` = layer fit zooms)

| graph (Depth) | File -> Folder (zoom, header px, pane use) A | C | Folder range A / C | File range A / C |
|---|---|---|---|---|
| single file (0) | 0.160, 6.7 px, 0.3 % | 0.160, 6.7 px, 0.3 % | x1.00 / x1.21 | x1.39 / x1.39 |
| Depth 1 (file + externals) | 0.169, 7.1 px, 3.2 % | 0.169, 7.1 px, 3.2 % | x1.00 / x1.27 | x1.79 / x1.79 |
| 13 files, 10 folders (2, 3) | 0.200, 8.4 px, 5.7 % | **0.217, 9.1 px, 6.7 %** | x1.36 / **x1.48** | x1.52 / x1.39 |
| 6 files, one folder (2) | 0.161 (Symbol -> File 0.313 -> 0.340) | 0.161 | x1.00 / x1.21 | x1.79 / x1.95 |
| 13 files, 4 folders (2, 3) | 0.240, 10.1 px, 4.7 % | 0.203, 8.5 px, 3.4 % | x1.00 / **x1.23** | x1.09 / **x1.28** |
| several folders (3) | 0.199, 8.4 px, 1.5 % | **0.255, 10.7 px, 2.5 %** | x1.00 / **x1.29** | x2.50 / x1.95 |

Zoom reversals 0 and abrupt zoom steps 0 in every run; layer changes per sweep never exceed the layers crossed; overlaps and group exits 0; the camera centre moves at most 1 world unit inside a
layer (at a layer change it moves with the layer's own coordinate frame, the existing focus-preserving anchor, the same in A and C). Names at every arrival 6.7 px or more (single-unit tops) and 8.5 px or more (aggregating tops).

What the numbers say:
- Every layer now has a usable range on the way out: Folder x1.21-1.48 (A: x1.00 in five of six, i.e. a dead end at its entry), File at least x1.28 (A: x1.09 for the high-gain graph).
- The change moves with the layouts: later for the high-gain graph (the File layer is no longer squeezed to x1.09), earlier for the several-folder graph (Folder entered at 0.255 instead of 0.199).
- **Arrival size is bounded by physics, not by the rule.** A coarser layout is smaller in world units, so at the same zoom it covers *less* of the pane than the finer one (Folder fits the pane at about 0.4-0.7, File at 0.3-0.5).
  The graph is 1.5-7 % of the pane when Folder takes over because Symbol is readable down to about 0.25 and File needs its own range below that. Moving the change up would
  shorten the File or Symbol range; moving `arrivalShare` / `minLayerSpan` trades one for the other.

### Alternatives compared

| | what it does | result |
|---|---|---|
| A. cell-area timing (`fitAware: false`) | the finer layer's cells must be larger when the coarser layer aggregates more | File squeezed to x1.09 for a high gain; Folder a dead end at its entry |
| B. layer fit zooms only | switch between `early` (own fit) and `late` (coarser arrival) | the File layer can vanish (Symbol -> Folder in one step) when Symbol stays readable below File's switch; Symbol ends right after Fit (x1.09) |
| **C. B + `earlyShare` + `minLayerSpan` + Folder limit below its entry** (this commit) | adds a range below each layer's fit, a minimum range per layer, and a range for Folder | every layer keeps x1.2-1.5 or more; no skipped layer |
| D. continuity first (arrival share 0.5 at all costs, `minLayerSpan` 1) | Folder entered where it is half its own fit | measured in the pure decision: File skipped for the demo graphs; not kept |

### Contracts and regressions on this build
Alt zoom out x45 holds the layer to 0.10 and back; a pinned Symbol layer holds to 0.10; Auto returns to the zoom-decided layer; Fit Graph returns to File 0.329 (`contracts.mjs`). Focus release 13/13; Focus Detail on the fixture
(Depth 3): 0 overlaps or group exits, exact restoration. Unit tests 151 passing (new: switch zoom bounds and monotonic gain, order and range per layer, hysteresis, pane-size follow, the Folder limit below its entry).
Evidence: `recordings\b7\lyrA-*`, `lyrB-*` (layer fit zooms without the range rules), `lyrC-*` (final), videos `compare5\fit-*.mp4` (left A, right C).
