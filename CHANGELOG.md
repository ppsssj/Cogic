# Change Log

All notable changes to the "cogic" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## [0.3.0] - 2026-12-14

A stabilization release. No settings or export schema changes.

### Fixed
- **Export provenance on Windows:** uncommitted files, unsaved editor buffers and files reverted after the analysis could
  be reported as `verified`. Exports made with 0.2.0 on Windows should not rely on a `verified` state. The Git status is
  now re-read at export, and a status that cannot be read is reported as `unverified`.
- The in-memory analysis cache is no longer served after the files or dependency types it was built from change.
- Automatic `@types` are resolved from the analyzed project rather than from the extension host's working directory.
- Closing the Cogic panel cancels the analysis and runtime work that was still running for it.
- Runtime observation ignores debugger stops that happened before it was started.
- React Flow: the canvas could stay blank, and **Fit Graph** could alternate between two Semantic Zoom levels.

### Changed
- **Fit Graph** chooses the Semantic Zoom level the same way in both renderers, and computes it without drawing each
  level first.
- Graph Debugger keeps the runtime comparison counts of different populations apart.
- The Inspector presents reference contexts, and the whole Param Flow header is one toggle.

### Known limitations
- Verified on Windows 11 with VS Code 1.149.0. macOS, Linux, attach debugging sessions, debuggers other than Node,
  multi-root workspaces, symbolic links and pnpm layouts were not verified for this release.
- Static analysis only sees what the TypeScript compiler sees; Runtime shows sampled stops, not a trace.

## [0.2.0] - 2026-12-10

### Added
- **Graph Debugger** (toolbar): *Static* (forward / reverse reachability from a Start or End symbol, and a limited set
  of representative paths between a Start and an End), *Runtime* (stack samples from a real VS Code debug session:
  **Observe Start–End**, **Step and sample**, current frame and variables, **Follow Execution**, **Return to current
  frame**, a highlighted Runtime Frame) and *Compare* (**Static + Runtime**, **Static Only**, **Runtime Only**).
  Runtime is a sample of debugger stops, not an execution trace; Static Only means "not seen in those samples".
- **Architecture Health**: Fan-in, Fan-out, Instability (files and folders), Cycles, analysis levels and a dependency
  policy for the graph you generated.
- **Export Inspector** (replaces the Download menu) with three outputs: **Graph Snapshot** (SVG, JPG), **Analysis Report**
  (one standalone HTML file: graph, analysis, source references and provenance; works offline under a strict Content
  Security Policy) and **Graph Data** (JSON `cogic.export.v2`). Exports follow the current mode (Explorer, Static,
  Runtime, Compare, Architecture Health), Focus and Multi-Focus are recorded, and exporting does not change your view.
- **Source provenance** (optional): per-file `verified` / `modified` / `unverified` / `local-only` / `unavailable`,
  read from the built-in VS Code Git extension without network access; anything that cannot be proven is `unverified`.
  Exports work without Git.
- Vector SVG for the WebGL renderer (no `foreignObject`); a consistency check that refuses to save when the view or
  analysis changed while exporting, and says what changed.
- Analysis time is now carried with the graph, so provenance compares source files against when the graph was actually
  analyzed, including graphs restored from the in-memory analysis cache.

### Changed
- Export no longer suspends Semantic Zoom, pauses Focus or moves the camera, and the Export Inspector restores your
  previous Inspector state when it closes.
- **Graph Data v2 replaces v1** (see Compatibility). Source text and runtime variable values are never exported;
  absolute local paths are removed from ids, paths and names, and each artifact is checked before it is saved.
- The Inspector opens on the Export panel with focus and closes with Escape, returning focus to the Export button.
- README restructured around what Cogic is for, its analysis limits and the new features.
- One Cogic loader (the brand loader animation, 2.4 s cycle) replaces the generic spinners: the canvas analysis / rendering wait, the Export button while an export runs, and the "Restarting WebGL" notice. It follows light, dark and high-contrast themes and shows the static logo under reduced motion. The toolbar logo stays static.

### Fixed
- Exports no longer carry absolute local paths or your home folder (they are removed or replaced, e.g. `~/…`), and a
  finished export is checked for them before it is saved.
- Exporting no longer changes the Semantic Zoom level or the camera.

### Removed
- Trace (the legacy playback and its toolbar entry); use Graph Debugger → Runtime for debugger-based observation.
- The Download dropdown (JSON / SVG / JPG items); use the Export Inspector.
- The `codegraph.flow.v1` JSON document (replaced by `cogic.export.v2`).

### Compatibility / Migration
- **Graph Data**: schema `codegraph.flow.v1` → `cogic.export.v2`. Consumers must switch on
  `schema`. Ids changed: v1 contained absolute local paths; v2 uses root-relative ids, files under other workspace folders and files outside the workspace
  become `external/<hash>/<name>`. v1 ids and v2 ids cannot be joined directly —
  map through the relative path. `activeFile.uri` and the Inspector placement fields were removed; the display
  geometry, analysis of the current mode, provenance, limitations and a privacy block were added.
- Settings are unchanged. `cogic.experimental.*` names are kept.

### Known limitations
- Static analysis only sees what the TypeScript compiler sees; Runtime shows sampled stops, not a trace; Compare's
  Static Only is not proof that code did not run.
- The React Flow renderer exports a DOM-based SVG and a report with limited interaction.
- Automated export verification ran on Linux with software rendering; Windows and macOS runs, unsaved editor buffers,
  multi-root workspaces, Git submodules, large real projects and long sessions were not verified in real environments.
- Several older end-to-end harnesses are stale and unrepaired (maintenance backlog in `docs/p25`).
- The package does not include Marketplace screenshots: README media are loaded from the GitHub repository.

## [0.1.0] - 2026-12-02

Semantic Zoom and Edge Focus are **on by default**. Each can be turned off on its own with
`"cogic.experimental.semanticZoom": false` or `"cogic.experimental.edgeFocus": false` (the names keep the
`experimental.` prefix so existing settings keep working). The renderer is WebGL by default; React Flow is the
compatibility renderer (`"cogic.experimental.renderer": "reactflow"`) and the automatic fallback.

### Added
- Semantic Zoom: four levels — Folder (folders with aggregated, counted relations), File, Symbol, Detail (signatures).
  Auto follows the zoom with hysteresis and keeps the point under the cursor; the View control pins a level. Relations
  are aggregated per level, never dropped.
- Multi-Focus (Edge Focus): a selected node keeps only its direct relations in view; Ctrl/Cmd-click adds nodes (union);
  a focus bar lists and removes targets; single relations can be focused from the Inspector.
- WebGL renderer (PixiJS) as the default, with animated transitions for level changes, group expand/collapse and focus;
  React Flow remains as the compatibility renderer (`cogic.experimental.renderer`).
- Renderer recovery: when WebGL fails (lost GPU context, render error, failed load) Cogic switches to React Flow with the
  same graph, camera, selection and groups, and offers Retry WebGL.
- Adaptive, stable layout: the initial layout follows the canvas shape; expanding or collapsing a group keeps it in place;
  resizing the window or the Inspector no longer moves the graph; Re-layout on request.
- Node diagnostics: error / warning badges with counts on symbols and class members, a summary chip on the canvas, and
  the full list (with source navigation) in the Inspector.

### Changed
- Settings: `cogic.experimental.semanticZoom` and `cogic.experimental.edgeFocus` now default to `true` (previously off
  unless set to `true`); they and `cogic.experimental.renderer` are listed in the Settings UI.
- Header: logo · File · Depth · Search · Download · Trace · Generate; Trace is an icon toggle; Root and trace scope sit
  on the canvas.
- Inspector redesign: right / bottom / left placement and resizing, relation evidence with per-relation focus, Param Flow
  mappings, Analysis section.
- Trace and Runtime Debug pause Semantic Zoom and focus and restore them afterwards; debugger frames, including Step
  Into / Out, are mapped to graph nodes.
- Export: SVG / JPG snapshots no longer copy VS Code's theme variables onto every element, and use the current theme's
  canvas background (light-theme exports are readable). Measured on one 8 GB Windows machine, same graph and settings:
  small diagnostics fixture SVG 9.9 MB → 1.45 MB; Hono (default state) SVG 5.7 s → 2.0 s with peak renderer working set
  1,272 MB → 666 MB; Hono React Flow JPG 6.6 s → 2.3 s. Exports of Hono with a large class expanded now complete on that
  machine. Results on other graphs will differ.
- Icon-only buttons are centred precisely (a stray inherited button padding was removed).

### Removed
- Scaffold Lab.
- Outdated README images; README media now live in `docs/media` (not shipped in the extension package).

### Fixed
- Analysis results differing between cache on and off: the SourceFile cache parsed imported `.json` modules and `.mjs`/`.cjs` files as TypeScript, which turned JSON-derived types into `any` and could hide CommonJS members or report a false "no default export" error. Files read from disk now get the script kind TypeScript infers from their extension.

## [0.0.6] - 2026-11-22

- Preserve graph exploration during runtime debugging: a debug session no longer replaces the exploration graph, and the start node, selection, and graph state are kept while paused and restored after debugging stops.
- Improve Root and Runtime Debug integration: frames are mapped to graph nodes under file and folder Roots, a frame outside the current Root is shown with an explicit "Expand frame file" action instead of rebuilding the graph, and setting a folder Root from the graph keeps the Root.
- Improve the TypeScript `SourceFile` cache policy for large workspaces: cache capacity follows the analyzed program size (bounded by entry and source-text budgets) instead of a fixed 800-entry LRU.
- Mitigate the analysis slowdown when a workspace exceeded the previous cache capacity: active-file edits on 1,000+ file workspaces now reuse cached files instead of re-parsing them.
- Use a 512×512 Marketplace icon (`assets/icon.png`) to meet the Marketplace 1 MB icon size limit; the logo artwork is unchanged.

## [0.0.5] - 2026-05-24

- Add analysis cache controls for repeated graph analysis and TypeScript SourceFile parsing.
- Refresh icon button styling with borderless controls, subtle hover scaling, and improved SVG alignment.
- Rewrite the README to reflect current Cogic features and Marketplace documentation.

## [0.0.4] - 2026-05-04

- Fix packaged extension missing TypeScript default library definitions.

## [0.0.3] - 2026-04-07

- Add GitHub and VS Marketplace links to the README.
- Add SVG graph export and improve full-graph JPG/SVG snapshot capture.

## [0.0.2] - 2026-04-05

- Fix Runtime Debug demo image rendering on Marketplace README.

## [0.0.1] - 2026-04-05

- Initial release
