# Cogic

<p align="center">
  <img src="docs/media/logo.png" alt="Cogic logo" width="180" />
</p>

<p align="center">
  <b>Explore how your TypeScript and JavaScript code fits together — inside VS Code.</b><br/>
  Cogic analyzes your code statically and turns its structure, calls and data flow into an interactive graph you can zoom
  from folders down to signatures.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=ppsssj.cogic">VS Marketplace</a> ·
  <a href="https://github.com/ppsssj/Cogic">GitHub</a>
</p>

![Cogic: generate a graph from checkout.ts, zoom into CheckoutService, inspect priceCart(), jump to its source, follow an edge to calculateSubtotal(), Ctrl+click a second focus, zoom out to folders and back in](docs/media/cogic-demo.gif)

---

## What Cogic does

- **Static analysis of TypeScript / JavaScript** with the TypeScript compiler: files, functions, methods, classes,
  interfaces, types, enums and variables, and the relations between them — `calls`, `constructs`, `references`,
  `updates` and `dataflow` (argument → parameter).
- **A graph you can navigate like a map:** folders and files group their symbols; zooming changes the level of detail
  (Folder → File → Symbol → Detail).
- **Focus on what matters:** select one or several symbols and keep only their relations in view.
- **Understand a symbol** in the Inspector: where it is, what it calls, what it receives, how arguments map to
  parameters.
- **Connect to the debugger:** a paused stack frame is located in the graph, with its key variables.
- **See problems in context:** TypeScript errors and warnings as badges on the affected symbols.
- **Export** the graph as JSON, SVG or JPG.

Framework-aware analysis adds React hooks, Vue reactivity, Express routes and NestJS controllers.

## Quick start

1. Install **Cogic** from the VS Code Marketplace.
2. Open a TypeScript or JavaScript project and **trust the folder** (Cogic does not run in Restricted Mode).
3. Open a source file and run **Cogic: Open Editor Panel** from the Command Palette (or use the Cogic icon in the
   Activity Bar for the sidebar view).
4. Press **Generate**. Cogic analyzes the active file plus the files it reaches up to the chosen **Depth**
   (`0 · file only` … `3 · two more`).

Then pan by dragging the canvas, zoom with the mouse wheel, and click a node to select it (double-click opens its
source).

> **Semantic Zoom and Edge Focus are on by default.** Each can be turned off on its own in Settings (search for
> "Cogic") or in `settings.json`:
>
> ```json
> {
>   "cogic.experimental.semanticZoom": false,
>   "cogic.experimental.edgeFocus": false
> }
> ```
>
> The setting names keep the `experimental.` prefix so that existing settings keep working.

---

## Graph exploration

The header holds everything you need to build a graph: the **file** to analyze, the **depth**, **search**,
**Download** (export), the **Trace** toggle and **Generate**. The canvas toolbar zooms, fits the graph, focuses the
selection and re-lays out the graph for the current canvas shape.

- **Groups:** folders and files are nested containers. Collapse or expand a group from its header; the group keeps its
  place on screen while the rest of the layout makes room.
- **Adaptive layout:** the first layout follows the shape of the canvas. Resizing the window or the Inspector never
  reshuffles the graph — use **Re-layout** when you want a fresh arrangement.
- **Root:** pin the graph to a file or folder (**Use selected file / folder as root**) so that opening other files does
  not replace it.
- **Filters:** show only functions, classes, files, interfaces or variables.

## Semantic Zoom

![Semantic Zoom: zooming out collapses symbols into files and folders; zooming back in brings the symbols back](docs/media/semantic-zoom.gif)

Zoom changes what the graph shows, not just its size:

| level | shows |
|---|---|
| **Folder** | folders as boxes; relations between them are aggregated into counted badges |
| **File** | files as cards |
| **Symbol** | functions, classes, methods and other symbols |
| **Detail** | symbols with their signatures |

In **Auto** mode the level follows the zoom (with a small hysteresis band, so it does not flicker at a boundary), and the
point under the cursor stays where it is. Pick **Folder**, **File**, **Symbol** or **Detail** in the **View** control
to stay on one level while you zoom. Your own collapsed / expanded groups are kept across levels.

## Multi-Focus

![Multi-Focus: with calculateSubtotal() focused, Ctrl+click applyDiscount() to combine both focuses](docs/media/multi-focus.gif)

- Click a node: only its direct incoming and outgoing relations stay highlighted; everything else fades.
- **Ctrl / Cmd + click** adds more nodes — the focus becomes the union of their relations.
- The focus bar lists the focused nodes; remove one with **×**, or **Clear** (also **Esc** or a click on empty canvas).
- From the Inspector you can focus a single relation or add a related node to the focus.

## Code relationships & Inspector

| relations of the selected node | argument → parameter mapping (Param Flow) |
|---|---|
| ![Inspector with the selected function and its relations](docs/media/inspector.png) | ![Param Flow: how arguments map to parameters](docs/media/param-flow.png) |

The Inspector (right, bottom or left of the canvas; resizable) shows for the selected node:

- **Selected Node:** kind, name, file, range and signature;
- **How this node is connected:** the calls it makes and receives, values that flow in, what it reads or updates —
  each row can jump to the related node or focus that relation;
- **Param Flow:** for each call, which argument is passed to which parameter;
- **Analysis:** the analyzed file's diagnostics and graph summary.

## Runtime Debug & Diagnostics

![Runtime Debug: a breakpoint in checkout(), F5, Step Into calculateSubtotal() and Step Over the loop — the graph highlight follows the frame and the Inspector shows subtotal growing; Step Out and Continue](docs/media/runtime-debug.gif)

**Runtime Debug** connects Cogic to the VS Code debugger. When execution pauses (a breakpoint, `debugger;`, Step Over /
Into / Out), the current frame is mapped to its graph node and highlighted, and the Inspector shows the frame and its
key variables (pin the ones you want to keep an eye on). Semantic Zoom and focus pause while you debug and are restored
afterwards. Frames outside the current root are offered with an explicit **Expand frame file** action.

![Diagnostics: two type errors shown in the editor, as badges on the affected functions and in the Inspector](docs/media/diagnostics.png)

**Diagnostics** shows TypeScript errors and warnings for the analyzed file: a badge with the count on each affected
symbol (class members included), a summary chip on the canvas, and the full list in the Inspector — each row opens the
source line.

## Trace

![Trace (static analysis): select placeOrder(), turn Trace on, Load Trace and step through how the analyzer added each symbol and call, with the matching source range highlighted; turning Trace off restores the graph](docs/media/trace.gif)

Trace replays **how the analyzer built the current graph**, step by step: which file and symbol it visited and which
relations it added. It is a visualization of the static analysis — **not** a recording of your program running.

Turn it on with the **Trace** icon in the header, press **Load Trace**, then step with **←** / **→** and finish with
**끝** (Finish). Scope: **Single File** (the current file) or **Current Depth** (everything the current depth reaches). Leaving
Trace restores the graph exactly as it was.

## Export

| the Download menu | exports follow the theme (dark / light) |
|---|---|
| ![Download menu: JSON export, SVG snapshot, JPG snapshot](docs/media/export-menu.png) | ![The same graph exported in a dark and a light theme](docs/media/export-themes.png) |

- **JSON** — the graph with metadata, filters, search, selection, root and Inspector state.
- **SVG** / **JPG** — a snapshot of the full graph in your current group state, at 2× resolution for JPG.
- Snapshots use the canvas background of your current theme. Exporting never changes your camera, selection,
  collapsed groups or focus.

In this release the snapshot pipeline stopped copying VS Code's ~1,000 theme variables onto every exported element.
Measured on one Windows 11 machine (8 GB RAM) with the same graph and settings, before → after:

| export (fixture) | file size | time | peak renderer memory |
|---|---|---|---|
| SVG, small diagnostics fixture (7 cards) | 9.9 MB → 1.45 MB | 2.6 s → 1.7 s | 744 → 571 MB |
| SVG, Hono (open-source project), default state | 19.3 MB → 2.9 MB | 5.7 s → 2.0 s | 1,272 → 666 MB |
| JPG (React Flow), Hono, default state | 877 KB → 861 KB | 6.6 s → 2.3 s | 1,449 → 935 MB |

These are single measurements on those graphs; other projects and machines will differ.

## Rendering & compatibility

![Renderer recovery: a WebGL context loss (forced for the demo) switches to React Flow with the same graph, camera and selection; the graph still pans and zooms; Retry WebGL returns to WebGL with the same state](docs/media/renderer-recovery.gif)

Cogic draws the graph with a **WebGL renderer** (PixiJS) for smooth pan, zoom and animated transitions on large graphs.
**React Flow** remains as the compatibility renderer.

- If WebGL fails — the GPU context is lost, rendering throws, or the WebGL code cannot load — Cogic **switches to React
  Flow automatically** and keeps your graph, camera, selection and groups. A notice offers **Retry WebGL**, which tries
  to start WebGL again with the same exploration state. Recovery depends on the cause: if the GPU or driver keeps
  failing, Cogic stays in compatibility mode.
- To use React Flow on purpose, set `"cogic.experimental.renderer": "reactflow"`.
- Semantic Zoom levels and Edge Focus fading are WebGL features; in React Flow the View control is disabled.

![Cogic on a larger real project (Hono): file, depth and filters in the header, the graph beside the source](docs/media/large-graph.png)

## Known limitations

- **Very large, fully expanded graphs** can stutter during level changes (relation routes are recomputed while the
  transition animates). A short stall can also appear on some GPUs while panning such graphs.
- **Relation lines can cross cards and each other**, and an aggregate relation badge can sit on top of a class member
  row. A new edge-routing engine is planned.
- **React Flow badges** keep a constant on-screen size, while WebGL badges scale with the zoom.
- **The editor panel reloads when its tab is hidden** (another tab in the same group, or another group maximized):
  press Generate again.
- **Repeated WebGL load failures** may need a window reload (*Developer: Reload Window*); the notice does not say so yet.
- **Large SVG / JPG exports** need memory. Exports of Hono with a large class expanded completed on an 8 GB machine;
  much larger graphs are untested.

## Technical architecture

```text
VS Code extension host                      Webview (React)
─────────────────────                      ────────────────────────────────────────
src/analyzer/      TypeScript compiler →   App / Topbar / CanvasPane / Inspector
  analyze.ts       graph (nodes, edges,    ├─ WebGL renderer (PixiJS, lazy-loaded chunk)
  adapters/        diagnostics, trace)     └─ React Flow compatibility renderer
src/panel/         panel, runtime debug,   src/shared/ (used by both sides)
                   messages, cache           semanticZoom · semanticProjection
src/webview/       HTML + CSP (nonce)        canvasLayout · layoutTransition · edgeFocus
```

- The analyzer builds one graph per request; the webview never re-analyzes on its own.
- **Semantic projection** (`src/shared/semanticProjection.ts`) derives each level from the analyzed graph; relations are
  aggregated, never dropped, and the projection is checked for completeness.
- **Layout** (`src/shared/canvasLayout.ts`) is deterministic: the same graph, group state and canvas profile give the
  same coordinates; transitions animate between layouts.
- The webview runs under a strict Content Security Policy (scripts by nonce only, no `eval`).
- An in-memory **analysis cache** reuses results and parsed `SourceFile`s for unchanged files (on by default;
  `"cogic.analysisCache.enabled": false` turns it off). Benchmark method and results:
  [docs/benchmarks/analysis-cache](docs/benchmarks/analysis-cache/README.md).

## Research

This repository also contains thesis research on Cogic's exploration workflow and analysis performance, measured in VS
Code and with a Node harness on one Windows PC (3 runs per condition, a fixed decision rule; not tests of statistical
significance). No user study or independent ground-truth review has been completed. Methods, raw summaries and
limitations: [docs/thesis-experiments](docs/thesis-experiments).

## Commands and settings

| | |
|---|---|
| `Cogic: Open Editor Panel` (`codegraph.open`) | open Cogic as an editor tab |
| `Cogic: Focus Sidebar View` (`codegraph.openSidebar`) | open the Cogic sidebar view |
| `cogic.analysisCache.enabled` | analysis cache (default `true`) |
| `cogic.experimental.semanticZoom` | Semantic Zoom (default `true`; `false` turns it off) |
| `cogic.experimental.edgeFocus` | Edge Focus / Multi-Focus (default `true`; `false` turns it off; independent of Semantic Zoom) |
| `cogic.experimental.renderer` | `"webgl"` (default) or `"reactflow"` |
| `cogic.experimental.dataflowMotion` | `"safe"` (default, static dashes), `"focused"` or `"legacy"` (moving dashes) |

## Development

```bash
npm install && (cd webview-ui && npm install)
npm run build:all        # webview + extension
npm test                 # unit tests in the VS Code extension host
npm run package:vsix     # lint, build, package and verify the VSIX (COGIC_VSIX_OUT sets the output path)
```

The demo project used for the screenshots and GIFs is in [docs/demo-workspace](docs/demo-workspace).

## License

MIT — see [LICENSE](LICENSE).
