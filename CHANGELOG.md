# Change Log

All notable changes to the "cogic" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## [0.1.0] - Unreleased

Release candidate. The date is set when the release is published.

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
