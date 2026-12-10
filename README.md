# Cogic

<p align="center">
  <img src="docs/media/logo.png" alt="Cogic logo" width="180" />
</p>

<p align="center">
  <b>Explore how your TypeScript and JavaScript code fits together — inside VS Code.</b><br/>
  Cogic turns the structure, calls and data flow of your code into an interactive graph you can zoom from folders down
  to signatures, connect to the debugger, and share as a report.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=ppsssj.cogic">VS Marketplace</a> ·
  <a href="https://github.com/ppsssj/Cogic">GitHub</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

![Cogic: select priceCart, read its relations in the Inspector, jump to the source, follow the relations to the pricing functions, focus two nodes, and zoom out to folders](docs/media/cogic-demo-p25.gif)

## What problem does Cogic solve?

Reading code file by file hides the shape of a program: who calls whom, where a value travels, which folders depend on
which. Cogic analyzes the code with the TypeScript compiler and draws that shape as a map. You move from a folder
overview to one function's relations and back, and every node opens its source.

|  | Reading files / "Find all references" | Cogic |
|---|---|---|
| Overview | one file or one symbol at a time | folders, files and symbols on one canvas |
| Relations | a list of locations | calls, constructs, references, updates and argument → parameter flow as drawn edges |
| Focus | you keep the context in your head | select a node; only its relations stay; combine several with Ctrl/Cmd+click |
| Running code | separate debugger view | the paused frame and sampled call paths are placed on the same graph |
| Sharing | screenshots and descriptions | SVG / JPG, a standalone HTML report and structured JSON |

Typical uses: getting oriented in an unfamiliar project, preparing a change by looking at who depends on a function,
checking whether a call path you expect is really there, reviewing dependency direction, and handing a teammate a
picture of what you found.

## Install and first graph

1. Install **Cogic** from the VS Code Marketplace.
2. Open a TypeScript or JavaScript project and **trust the folder** (Cogic does not run in Restricted Mode).
3. Open a source file and run **Cogic: Open Editor Panel** from the Command Palette (or use the Cogic icon in the
   Activity Bar for the sidebar view).
4. Press **Generate**. Cogic analyzes the active file and the files it reaches up to the chosen **Depth**
   (`0 · file only` … `3 · two more`), then press **Fit Graph** if you want the whole graph in view.

Pan by dragging the canvas, zoom with the mouse wheel, click a node to select it, double-click to open its source.

## Core capabilities

### Graph Explorer

- **Static analysis of TypeScript / JavaScript:** files, functions, methods, classes, interfaces, types, enums and
  variables, and the relations between them — `calls`, `constructs`, `references`, `updates` and `dataflow`
  (argument → parameter). Framework-aware analysis adds React hooks, Vue reactivity, Express routes and NestJS
  controllers.
- **Folder → File → Symbol hierarchy** as nested containers. Collapse or expand a group from its header; the rest of the
  layout makes room.
- **Semantic Zoom:** zooming changes what is drawn, not just its size — Folder (aggregated, counted relations), File,
  Symbol, Detail (signatures). In Auto the level follows the zoom; the **View** control pins one level.
- **Focus / Multi-Focus:** select a node and only its direct relations stay; **Ctrl/Cmd + click** combines several.
  Clear with **Esc** or **Clear**.
- **Inspector:** kind, location and signature; how the node is connected; Param Flow (which argument goes to which
  parameter); the analyzed file's diagnostics. Right, bottom or left, resizable.
- **Source navigation:** double-click a node, or use a row in the Inspector, to open the source.
- **Root and filters:** pin the graph to a file or folder; show only functions, classes, files, interfaces or variables;
  search by name.
- **Diagnostics:** TypeScript errors and warnings as badges on the affected symbols.

| semantic zoom | multi-focus |
|---|---|
| ![Semantic Zoom: zooming out collapses symbols into files and folders; zooming back in brings the symbols back](docs/media/semantic-zoom-p23.gif) | ![Multi-Focus: with calculateSubtotal() focused, Ctrl+click applyDiscount() to combine both focuses](docs/media/multi-focus-p23.gif) |

| relations of the selected node | argument → parameter mapping (Param Flow) |
|---|---|
| ![Inspector with a selected function](docs/media/inspector-p23.png) | ![Param Flow: how arguments map to parameters](docs/media/param-flow-p23.png) |

### Graph Debugger

Open **Graph Debugger** from the toolbar and pick a **Start** and an **End** symbol in the graph.

- **Static** — possible call relationships. One endpoint explores forward or reverse reachability; two endpoints and
  **Explore paths** show a limited set of representative paths between them. A static path describes a possible
  relationship in the analyzed graph. It is not an execution order and not every path in the project.

  ![Graph Debugger Static: pick Start and End, preview candidates and explore the two possible call paths between checkoutCart() and addVat()](docs/media/graph-debugger-static.gif)

- **Runtime** — what was seen in a real VS Code debug session. Start a session, choose supported function or method
  endpoints and **Observe Start–End**; Cogic samples stack frames at debugger stops (**Step and sample** steps into the
  selected thread). The current frame and its variables are shown in the Inspector, **Follow Execution** moves the
  camera with the frame, **Return to current frame** brings it back, and the **Runtime Frame** is highlighted on the
  graph. This is a sample of debugger stops, **not a complete execution trace**; it can miss code that runs between
  stops, frames that cannot be mapped, and frames outside the analyzed graph. Your breakpoints stay yours, and
  incompatible breakpoint conflicts are reported. Cogic is not a standalone debugger — it adds a graph view to the
  VS Code debugger.

  ![Runtime observation in a real Node debug session: Observe Start–End, step and sample, the current frame and its variables, Follow Execution and Return to current frame, End reached](docs/media/graph-debugger-runtime.gif)

- **Compare** — joins the static Start–End analysis with the runtime samples for the same graph and endpoints.
  **Static + Runtime**: a static relation seen in the samples. **Static Only**: a static relation *not seen in those
  samples* — that does not mean it was not executed or cannot execute. **Runtime Only**: a mapped stack adjacency
  without a matching static relation. Uncertain or unmapped observations do not establish a definite relation.

  ![Compare: the sampled run took checkoutCart() → addVat() directly (green, Static + Runtime); the path through quoteShipping() was not observed (blue, Static Only)](docs/media/graph-debugger-compare.gif)

### Architecture Health

Open **Architecture Health** to look at dependencies in the current graph: **Fan-in**, **Fan-out**, **Instability**
(files and folders), **Cycles**, the analysis level (symbol, file, folder) and a dependency policy. Select a unit or a
dependency to see its context in the Inspector and on the canvas.

![Architecture Health: Fan-in, Fan-out, Cycles and Instability on files, and a selected file's dependencies in the Inspector](docs/media/architecture-health-p25.gif)

These are structural indicators for **the graph you generated** (its depth, root and analysis unit). They are not a
quality score for the repository and not a guarantee about code you did not analyze.

## Export

Press **Export** in the toolbar to open the **Export Inspector**. It shows what the current graph contains and offers
the output types that are valid for the current mode. Opening or closing the Inspector resizes the canvas like any
Inspector panel (the view keeps its centre); **the export itself** does not change your camera, level, selection,
collapsed groups, focus or mode, and it is refused (nothing saved, with a message naming what changed) if the view
or analysis changes while it runs.

![Export Inspector: choose Analysis Report, save it, open the saved HTML in a browser, select a node, switch relation kinds, and read the analysis and provenance sections](docs/media/export-inspector-p25.gif)

| output | file | what it is |
|---|---|---|
| **Graph Snapshot** | SVG, JPG | the current graph as a picture, in your theme. In WebGL the SVG is a **vector** drawing of the scene |
| **Analysis Report** | standalone HTML | graph, analysis summary, source references and provenance in one offline file; select nodes, switch relation kinds, zoom and fit — no network, no external scripts |
| **Graph Data** | JSON (`cogic.export.v2`) | the graph, the presentation state (what was displayed) and the analysis of the current mode, as structured data |

Samples exported by this version from `docs/demo-workspace` are in [docs/p25/samples](docs/p25/samples):
[report](docs/p25/samples/checkout-report.html) · [SVG](docs/p25/samples/checkout-graph.svg) ·
[JPG](docs/p25/samples/checkout-graph.jpg) · [JSON](docs/p25/samples/checkout-graph.json).

![The Export Inspector next to the graph](docs/media/export-inspector-p25.png)

- **Mode-aware.** Explorer, Static, Runtime, Compare and Architecture Health each export their own analysis. Focus and
  Multi-Focus are recorded as view state.
- **Source provenance (optional).** Per file, whether the exported analysis still matches the source, read from the
  built-in VS Code Git extension on your machine (no network): `verified` (clean, tracked, and the commit is in the
  *last fetched* remote-tracking branch — Cogic does not contact the remote), `local-only` (no remote, or not pushed),
  `modified` (uncommitted, untracked, unsaved in the editor, or changed after the analysis ran), `unverified` (for
  example no upstream to compare with, or the analysis predates Git observation) and `unavailable` (not in a Git
  repository). Anything that cannot be shown is `unverified`, never `verified`.
- **Source links.** A link is a GitHub permalink (`blob/<commit>/<path>#L…`) built from the local commit and the
  remote URL (credentials removed; only `github.com` remotes). It is offered for every state except `modified` and
  `unavailable`, so **a link is not evidence that the source is verified** — read the state. Cogic does not check that
  the commit exists on the remote or that the recipient may open it (private repositories need access).
- **Privacy.** Source code text and runtime variable values are never exported. Absolute local paths are removed from
  ids and paths, and each artifact is checked for them before it is saved (a hit blocks the save). Control, bidi
  (direction override/isolate) and other invisible characters are stripped from exported text. File and symbol names
  you analyzed are exported as they are and are not anonymised. The HTML report runs under a strict Content Security
  Policy.
- **Renderers.** With the default **WebGL** renderer the SVG is vector and the report is interactive as described above.
  With **React Flow** the SVG and the report picture come from the DOM (`foreignObject`, larger) and the report's
  interaction is more limited (nodes are not selectable inside the picture).
- **Graph Data v2.** `cogic.export.v2` replaces `codegraph.flow.v1`. Ids are no longer absolute paths: files under
  the workspace root the graph was analyzed from are root-relative; **files under any other workspace folder, and
  files outside the workspace, appear as `external/<hash>/<name>`** (stable and collision-free, no local path). Cogic
  does not emit `@rN/…` aliases for other roots in the app today, so do not rely on them. v1 and v2 ids are not
  interchangeable; switch on `schema`. See the [changelog](CHANGELOG.md).

## Analysis semantics and limitations

- **Static, not dynamic.** Relations come from the TypeScript compiler. Dynamic dispatch, reflection, `eval`, code
  generated at run time and untyped JavaScript can hide or add relations.
- **Scope is the graph you generate.** The active file plus the files reached within **Depth**. Files beyond that are
  not part of the graph, the Architecture Health numbers or the exports. Declarations from outside the analyzed files
  appear as *external* nodes.
- **TypeScript and JavaScript only** (plus the framework-aware additions above).
- **Runtime is sampled.** See Graph Debugger → Runtime. Nothing here is an execution trace.
- **Static Only is not "never ran".** See Compare.
- **Large graphs.** Very large, fully expanded graphs can stutter during level changes; relation lines can cross cards
  and each other; React Flow badges keep a constant on-screen size while WebGL badges scale with the zoom; the editor
  panel reloads when its tab is hidden (press Generate again); repeated WebGL load failures may need *Developer: Reload
  Window*; large SVG / JPG exports need memory.
- **Platforms.** The release package was installed into an isolated VS Code and smoke-tested on **Windows 11**
  (Generate, Graph Debugger entry, Architecture Health, all export outputs); the automated export suite otherwise
  runs on Linux. **macOS has not been verified.**
- **Not yet verified in real environments** (full list: [docs/p25](docs/p25/P25_RELEASE_CANDIDATE.md)): unsaved editor buffers,
  multi-root workspaces and Git submodules are covered by unit tests but not by real-environment runs; large real
  projects and long sessions were not measured.

## Performance and scalability

Each number below measures something different; do not read one as another.

- **Analysis cache** (analysis time). Reusing unchanged dependency `SourceFile`s took the median analyzer time of an
  active-file edit in the Cogic repository from about 1.09 s to 0.38 s (Node harness, one Windows PC, 3 runs per
  condition). Method, raw data and limits: [docs/benchmarks/analysis-cache](docs/benchmarks/analysis-cache/README.md).
- **SVG size** (file size, not CPU or memory). At symbol level of the export test fixture (a small graph) the WebGL vector SVG is about 275 KB;
  the earlier DOM-based SVG of the same graph was 5.36 MB and contained `foreignObject`.
- **Export latency** (time). On a generated 650-node fixture, of which **363 nodes** were displayed at symbol level in WebGL,
  engine time was about 265 ms for the SVG, 280–340 ms for the report, about 190 ms for the JSON and 1.2–1.5 s for the
  JPG; the files were 2.9 MB (SVG), 3.3 MB (report), 0.9 MB (JSON) and 2.6 MB (JPG). These were measured on a Linux CI
  runner with **software rendering (SwiftShader)**, 3–5 repeats — they are not hardware-GPU numbers and not a
  statement about your machine. Larger real projects and long sessions were not measured.

## Rendering and compatibility

Cogic draws the graph with a **WebGL renderer** (PixiJS). **React Flow** remains as the compatibility renderer.

- If WebGL fails — the GPU context is lost, rendering throws, or the WebGL code cannot load — Cogic **switches to React
  Flow automatically** and keeps your graph, camera, selection and groups; a notice offers **Retry WebGL**.
- To use React Flow on purpose: `"cogic.experimental.renderer": "reactflow"`.
- Semantic Zoom levels and Edge Focus fading are WebGL features; in React Flow the View control is disabled.
- VS Code `^1.108.1`. Requires a trusted workspace.

### Commands and settings

| | |
|---|---|
| `Cogic: Open Editor Panel` (`codegraph.open`) | open Cogic as an editor tab |
| `Cogic: Focus Sidebar View` (`codegraph.openSidebar`) | open the Cogic sidebar view |
| `cogic.analysisCache.enabled` | analysis cache (default `true`) |
| `cogic.experimental.semanticZoom` | Semantic Zoom (default `true`; `false` turns it off) |
| `cogic.experimental.edgeFocus` | Edge Focus / Multi-Focus (default `true`; `false` turns it off; independent of Semantic Zoom) |
| `cogic.experimental.renderer` | `"webgl"` (default) or `"reactflow"` |
| `cogic.experimental.dataflowMotion` | `"safe"` (default, static dashes), `"focused"` or `"legacy"` (moving dashes) |

The setting names keep the `experimental.` prefix so that existing settings keep working.

## Research and technical documentation

This repository also contains thesis research on Cogic's exploration workflow and analysis performance (3 runs per
condition, a fixed decision rule; not tests of statistical significance). No user study or independent ground-truth
review has been completed: [docs/thesis-experiments](docs/thesis-experiments).

- Release candidate record, evidence and known risks: [docs/p25](docs/p25/P25_RELEASE_CANDIDATE.md)
- Export design, implementation and verification: [docs/p24](docs/p24)
- Graph Debugger and QA: [docs/p23](docs/p23)
- Analysis cache benchmark: [docs/benchmarks/analysis-cache](docs/benchmarks/analysis-cache/README.md)
- Architecture notes: [P16](P16_HANDOFF.md) (WebGL renderer), [P17](P17_HANDOFF.md) (Semantic Zoom)

```bash
npm install && (cd webview-ui && npm install)
npm run build:all        # webview + extension
npm test                 # unit tests in the VS Code extension host
npm run package:vsix     # lint, build, package and verify the VSIX (COGIC_VSIX_OUT sets the output path)
```

The demo project used for the screenshots and GIFs is in [docs/demo-workspace](docs/demo-workspace).

## License and contributing

MIT — see [LICENSE](LICENSE). Issues and pull requests: <https://github.com/ppsssj/Cogic>.
