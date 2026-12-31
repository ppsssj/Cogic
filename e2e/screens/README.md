# Screen verification: one command

```
npm run build:all
npm run verify:screens                    # both renderers, about 17 minutes
npm run verify:screens -- --quick         # zoom / label / Alt-Ctrl / layers / Focus per renderer, about 6 minutes
npm run verify:screens -- --baseline <extension folder>   # also compare against another build (for example a checkout of the development branch)
npm run verify:screens -- --export        # add the JPG / SVG / HTML export checks
npm run verify:screens -- --only aggregate,switch
```

Result: a table in the console and `out/screens/<time>/report.html` (checks, then the main screens side by side at original size: WebGL, React Flow, and with
`--baseline` the baseline build's screens). Exit code 1 if any check failed. It runs a real VS Code Host through Playwright (no real mouse or keyboard of the PC),
needs 3000 MB free memory, CPU <= 70 % and no other VS Code running (it waits and then refuses), and is **not part of the PR check** (see `AGENTS.md`).
Setup: `VSCODE_EXE` (default: the per-user VS Code install on Windows) and `PLAYWRIGHT_CORE` (folder of `playwright-core`; default: `playwright-core` from the
current folder, then `C:/dev/cogic-vscode-sandbox/tools`).

## What it checks (each on WebGL and on React Flow where the renderer draws the thing)
| Id | Regression it catches |
|---|---|
| Z1-Z5 | Semantic Zoom layer at Fit; the JSX props label appears at the readable zoom with the approved lines, stays while zooming in, hides when zooming out |
| Z6 | zoom and layer path equal to `golden.json` (record it with `--update-golden` after the screens were approved) |
| M | Alt + wheel and Ctrl + wheel zoom exactly like the plain wheel (zoom, layer, labels) |
| L | pinned Folder / File / Symbol layers keep their layer at any zoom (WebGL; React Flow has no working View buttons: reported as NOTE) |
| F | selecting a card shows it in the Inspector and keeps the layer |
| H | policy `fixed` (the product default) shows no props label |
| AG | aggregated edges (a collapsed file): no props label on an aggregate, the ordinary edge keeps its label, the Inspector lists the relations with their use sites |
| P | React Flow against WebGL: same zoom path, same label count and text at every step |
| switch | the renderer changed at run time and back: no label state of one renderer shows in the other |
| X (--export) | JPG / SVG / HTML exports never carry a props label, zoomed in or out |
| B (--baseline) | the zoom and layer path of the baseline build equals the current build's |
| N, K, X, W, E (`--only ctor`, in the full run) | Q2 constructor, fixture `fixtures/ctor`: shown whenever and as a method row; argument edge on its row, `constructs` on the class; selection, Inspector, Focus, Multi-Focus, source jump; a constructor in another file (the cross-file argument end is a NOTE: known limitation); hide / show; eight-class project without overlap and the same rows in both renderers; renderer switch; exports |

A check that cannot apply to a renderer is printed as `NOTE`, never as PASS. Fixtures: `fixtures/props` (five JSX relations) and `fixtures/aggregate`; both have no
dependencies and zero TypeScript diagnostics (`jsx: preserve` with `src/jsx.d.ts`).

## Existing assets (surveyed; nothing here replaces them)
`e2e/` has 34 folders and files, about 190 files. They are kept as they are; this command reuses their launch pattern (`b7-adaptive/layers.mjs`: settings, quick-open flow,
window size, Fit Graph) and does not add a framework.
| Where | What it is | Use it for |
|---|---|---|
| `b7-adaptive/` (49 scripts) | one-off verification of the post-study line: layers, Focus Detail, labels, large graphs, React Flow under D2, performance | deeper checks of one area; many have fixed paths (`C:/dev/Cogic`) or need arguments (policy, output folder) |
| `webgl-compare/run.mjs` (9,000 lines, `MODE=...`) | P16 harness: React Flow vs WebGL: visual, perf, interaction, switch, parity, faults | the full renderer comparison and performance runs |
| `aggregate-inspector/`, `export-viewport/`, `focus-context/`, `integration/`, `dataflow-motion/` | each has its own README and fixture | the named feature |
| `lib/exportInspector.mjs` | helper for the Export panel | exports in other scripts |
What was missing, and what this command adds: one entry point that runs the recurring regression checks (zoom path, label threshold, Alt/Ctrl, layers, Focus, aggregates,
renderer switch, exports) with the same fixture on both renderers and puts the screens side by side. The older scripts are one area each and are not run by it.

## Adding a check
Write an async function in `checks.mjs` that takes `ctx` and calls `ctx.record(id, pass, detail)` (or `ctx.note` when it does not apply), then call it from `run.mjs`.
Use `ctx.open(renderer, "props" | "aggregate")` for the session. Keep one session per scenario; do not drive the PC's real input devices.

## Label density (issue #123): `density.mjs`
Measures where the JSX props labels sit on a real project, one classifier for both renderers (`src/shared/labelOverlap.ts`, pure, unit-tested):
```
npm run compile
node e2e/screens/density.mjs --src <project src folder> --root <bare file name, e.g. App.tsx> --depth 2 --out out/density [--renderer webgl|reactflow] [--steps 24]
```
Per zoom step: labels drawn, how many touch the canvas ("onScreen"), and how many of them cover a card, another label, or another edge (all labels / on-screen labels), then
three dense clusters are zoomed into from Fit Graph and photographed. It only measures; nothing is moved. Every drawn label (props and relation labels) is an obstacle, with card boxes and the routes of all other edges; the summary is for the props labels. A label's own edge is its relation id (WebGL always; React Flow when the build tags the label with `data-edge-id`), else the nearest route (reported as `ownEdgeEstimated`). `--extension <folder>` measures another build (Before / After). A dense fixture with known overlaps is `fixtures/dense` (17 props labels; use `--root Layout.tsx --depth 3`); real projects are sparse (3 labels within 350 px at most) and tell a different thing. Needs the resource guard like
`verify:screens` (3000 MB free, CPU <= 70 %, no other VS Code), so it is run by hand.

## Symbol card expression: `card-look.mjs`
Compares which expression a plain card is drawn with (default card or the Compact card of the global File / Folder layer) across builds, in the states where it can be on screen (a File-layer group shown by a click; the Symbol layer at zoom 0.6, 1.0, 1.55), both renderers: `node e2e/screens/card-look.mjs --builds base=<folder>,new=<folder>[:webgl|:reactflow] --out <dir> [--src <project src> --root <file> --depth <n>]`. WebGL: the card's own state flags (`secondaryHidden`, name scale); React Flow: the DOM (caption visible, name row position, the label-scale attributes). A shown Symbol must never be Compact (decision of 8ec3259).
