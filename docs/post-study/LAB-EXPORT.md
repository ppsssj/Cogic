# Lab export: real Cogic analysis and D2 layout as JSON, for offline UX prototypes

Purpose: compare the current Adaptive Zoom with Intent-aware / Navigation-aware ideas (HTML labs V4, V5) on **real data and the real geometry**, under the same conditions. Nothing in the product
is changed: the tool only reads. Tooling PR, separate from the product PRs.

## Use
```
npm run compile                                   # the tool reads the compiled modules in out/
node scripts/lab-export.mjs --workspace <folder> --root <entry file, relative to the folder> [--depth 2] [--pane 1436x819]
                            [--name label] [--out file.json] [--js] [--aspect A | --match-host host.json]
# optional: what only the renderer knows (one WebGL window, a few wheel steps, read-only)
node e2e/screens/lab-export-host.mjs --extension C:/dev/Cogic --workspace <folder> --root App.tsx --depth 2 --json file.json
node scripts/lab-export.mjs ... --match-host file.json --out file.json   # re-export with the layout profile that reproduces that window exactly
```
`--js` also writes `name.js` (`window.COGIC_LAB["name"] = {...}`): a page opened from disk cannot `fetch` a JSON file, but it can `<script src="name.js">`.
Data already exported (this machine): `C:\dev\q3-u5-out\lab-data\` (`small-compare`, `small-survey`, `medium-webview`, `large-extension`; `.json` and `.js`).

## What runs (all existing pure modules)
analyzer (`analyzeWorkspaceDepth`) -> display graph (`resolveExternalDuplicates`) -> `computeCanvasLayout` with the session layout profile -> `canvasLayoutBoxes` (the Symbol layout every D2 layer is drawn on)
-> `projectEdges` with the Symbol / File / Folder layer's collapsed sets (`visibilityGroupState`, as the canvas builds them) -> the adaptive policy for THIS graph (`ADAPTIVE_PARAMS` + d2, totals from
`buildDensityIndex`, thresholds `exitZoom` / `switchZoom` / `leaveZoom` / `enterZoom`, the scroll-linked band) -> a decision table (`nextAdaptiveLod` with the inputs the canvas gives it).

## Schema `cogic-lab-export/1` (world px of the canvas: zoom 1 = 1 px)
| Key | Content |
|---|---|
| `project`, `counts` | name, entry, depth, files in the workspace, analysis time; node / relation / drawn-file / folder / card counts, nodes by kind |
| `layout.boxes[]` | folder, file and card boxes: `id, kind (folder / file / card), parent, x, y, w, h`, `path`, `name`, for cards `nodeKind`, `members` (class members drawn as rows of the card) |
| `layout.*` | pane, profile (`aspect`), bounds, `fitZoom` (the canvas's Fit Graph zoom: `getViewportForBounds`, padding 0.12, D2 minimum zoom), constants (plain card cell `classWidth x 96`, pads), `cardDrawn` (observed 64 to 67.5 high, 190 to 260 wide) |
| `nodes[]` | `id, name, kind, file, line, parentId, role (constructor), decorators, jsxItems` |
| `relations[]` | every analysed relation: `id, kind, source, target, label, sites` |
| `layers.{symbol,file,folder}` | the canvas's own projection for that layer: `drawn[]` = `{id, kind, source, target, count, members[], moreMembers}` (aggregates end on the group boxes), `internal`, `excluded` counts |
| `policy.params`, `totals`, `fits`, `thresholds` | adaptive parameters (d2), units per layer, the fit zoom per layer (one value in D2), `exitZoom / switchZoom / leaveZoom / enterZoom` per layer |
| `policy.scrollLinkedBand` | the File -> Symbol band of the scroll-linked experiment (policy mode, ratio 2) |
| `policy.summary` | where each layer applies on the way in and out (`from`, `to`, files / symbols in view when it starts) |
| `policy.decision` | zoom grid (x1.04), `up` (from Folder) and `down` (from Symbol): the layer the current Adaptive Zoom applies at each zoom, with the visible count estimated for a camera centred on the layout |
| `measuredRoom` | `available: false` offline; from a host run: `p25`, `median` of the name scale really applied to plain cards at zoom about 0.3 with Symbol pinned (capped by `scaleCap` 2), per card |
| `renderer` (host run) | pane, `fitZoom`, drawn card sizes (min / median / max, per card), the renderer's own boxes (`boxes`, used by `--match-host`), comparison with the export |
Ids embed the workspace path: in the export it is replaced by `<ws>` (paths outside the workspace by `<ext>/...`), so ids are equal on every machine and in every copy of the project.

## Fidelity (checked against a real WebGL window)
- **Layout:** `small-compare` (24 boxes) and `small-survey` (43 boxes): with the same layout profile the exported boxes equal the renderer's **exactly** (mean error 0.00 world px) and the Fit zoom equals (0.1621 / 0.1205). Boxes and ids match one to one.
- **The layout profile is the one fragile input.** The canvas takes its profile (the aspect the layout aims for) from the canvas size at the moment the first graph is drawn; it is not the size afterwards. The two windows gave
  aspects 0.45 (the lower clamp) and 0.61, not the pane's 1.75. The same project laid out with aspect 1.75 is a different arrangement (columns instead of rows). `--aspect` sets it; `--match-host` finds it from a real window.
  The default (pane 1436x819 = aspect 1.75) is a typical full-width canvas, not a measurement.
- **Policy:** `leaveZoom`, `enterZoom`, the decision table and the band are the functions the canvas uses. Inputs that the canvas reads from the screen are modelled: the pane, the visible counts (estimated for a camera centred on the layout,
  as `estimateVisible` does) and `fits` (one value in D2).

## Limits
1. **Drawn plain-card widths and the cards' name room (`measuredRoom`) need the renderer's text measurement.** Only the two small projects have them (host runs). For the medium and the large project the export carries observed card sizes and no room.
2. **The medium and large project could not be merged with a host run**: the host window opens a copy of the folder, and a copy of `webview-ui/src` or `src` loses the parent `tsconfig.json` and the modules it imports from outside the copy, so the window analyses a different graph (377 vs 833 boxes). Their layout is exact by construction (same pure code) but not verified against a window.
3. The decision table assumes a camera centred on the layout; on a real pan the visible counts differ (they only matter for the cap and the crowding rule).
4. Depth and entry file decide the graph: the same workspace with another entry file is another graph.
5. Files of the workspace are read (not changed); the survey source repo was only read.
6. `scripts/lab-export.mjs` runs the analysis of the whole project once (4 s for 21 files, 40 s for 115 files).
