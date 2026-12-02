# P17-A — Semantic Zoom & LOD foundation (handoff)

Branch `feat/p17a-semantic-zoom-foundation` (worktree `C:\dev\p13\p17-semantic-zoom`), from `main` at the PR #66 merge
`f2314576`. Draft PR; do not merge. Raw E2E data: `C:\dev\p13\p17-data\`. Screenshots:
`C:\Users\SCH\Desktop\Cogic-Semantic-Zoom\P17-A\{small,hono}\` with a JSON record per run.

**This is a foundation prototype, not the final Semantic Zoom design.** What each level shows is decided after the
G1.2 user evaluation. P17-A ships the shared level state, transition rules, renderer wiring, state preservation and one
minimal, meaning-preserving visual change. The feature is **off by default** (hidden setting
`cogic.experimental.semanticZoom: true` turns it on). React Flow stays the default renderer. P16 worktree, VSIX and
data were not touched. No static-analysis, P14-E, G1.2 or Marketplace changes.

## 1. Survey of the existing implementation (before any change)

| Area | Where | Finding |
|---|---|---|
| Zoom owner | React Flow store (`transform[2]`); WebGL `GraphScene.vp` | CanvasPane holds no zoom state; it reads cameras from instances (`rfRef.getViewport()`) and keeps `normalViewportRef` on move end. Both renderers clamp 0.1–2.2. |
| Edge LOD | `src/shared/edgeDetail.ts` (0.20 enter / 0.25 exit) | Rendering-cost switch only: simplified edge strokes and short badge text when far out. RF: `LowDetailEdges` toggles a container class from a store subscription (no React state). WebGL: `createLowDetailMode` in the scene, label refresh on change. Suspended during export. |
| Node information | RF: `CodeNode` / `FileGroupNode` / `FolderGroupNode` components + `CanvasPane.css` | Code card: title, kind badge, secondary line `kind - file:line` (`.cgNodeSub`, 11 px), class rows (`.cgChildSub`, 10 px). |
| | WebGL: `model.ts` `buildVNodes` + `paintCode` / `paintChildren` / `paintHeader` | Same information painted into atlas textures from DOM-measured styles (`styleProbe.ts`); textures keyed by `nodeTexKey()` and re-ensured per frame for visible nodes. |
| Groups | `CanvasPane` `CollapseLayoutState` | Collapsed / collapsing / expanding file and folder paths, user-owned; `effectiveLayoutState` adds the trace override. P16-E-F1 toggles read the latest committed view. |
| Aggregate edges | `src/shared/edgeAggregation.ts` `aggregateEdges` | Parallel edges between visible endpoints collapse into one drawn edge with a badge (kind, count, members). |
| Class methods | `childItems` on code nodes | Nested rows in the class card (`cgChildList`), each selectable (`member:` keyboard controls in WebGL). |
| Parameters / dataflow | `GraphNode.signature`, `sig.params`; edge kind `dataflow` with `in/out-dataflow` handles | Parameters are not drawn on cards; the Inspector shows the signature. Dataflow is an edge kind. |
| Inspector | `Inspector.tsx` `.selectedNodeView[data-node-id]` | Follows `selectedNodeId`; independent of the canvas renderer. |
| Trace / Runtime Debug | `traceVisible`, `traceActiveNodeId`; `runtimeSessionActive`, `runtimeActiveNodeId` | Trace swaps in a trace graph and forces its node's groups open; runtime pulses the active node. |
| Export | `exportFullGraphSnapshot` | Full graph; `renderAllForExport` mounts every RF node; WebGL JPG via `scene.exportJpeg` (`exporting` flag), WebGL SVG via a temporary RF canvas. |
| Switch / fallback | `switchViewportRef`, `fallbackViewportRef`, `webglFailed` | Camera carried across renderer switch and WebGL context-loss fallback; applied in each renderer's `onInit`. |

## 2. Architecture

```
            zoom (after attach only)                 applied level
React Flow store ──SemanticZoomReporter──┐        ┌──> canvasFlow[data-semantic-lod]  (RF: CSS)
                                         ├─> SemanticZoom controller ─┤
WebGL scene.applyViewport ───────────────┘   (one per CanvasPane)     └──> GraphScene.setSemanticZoom listener (texture key)
CanvasPane: setEnabled(setting) · setSuspended(export|trace|runtime) · attach(renderer, camera zoom) in onInit
```

- **Policy** `src/shared/semanticZoom.ts` (renderer-free, unit-tested): `nextSemanticLod(current, zoom)` with two
  enter/exit hysteresis bands; first decision starts from Structure with the enter rules; unusable zoom (NaN, ±∞, ≤0)
  keeps the current level.
- **Controller** `createSemanticZoom()`: one per CanvasPane mount, so it survives renderer switches and the WebGL
  context-loss fallback (the RF remount after fallback). It tracks the level even while disabled or suspended;
  `applied` is what renderers draw (`null` = existing representation). Listeners fire only on applied-level changes.
- **Attach gate.** A renderer's zoom counts only after CanvasPane attaches it in `onInit` with the camera it just set
  (fit, kept switch camera, or fallback camera). Each renderer's internal default zoom (1) before that is ignored,
  otherwise a switch inside a hysteresis band could change the level.
- **Separation from edgeDetail.** Edge LOD (cost) and Semantic LOD (information) are independent modules, thresholds
  and states. Semantic levels never change graph data, IDs, topology, group state, layout or camera.

## 3. Levels and provisional thresholds

| Level | Applied when | P17-A representation |
|---|---|---|
| Overview | zoom ≤ 0.40 (enter), stays until zoom ≥ 0.50 | Code cards and class rows do not draw their secondary text (`kind - file:line`). Titles, badges, groups, edges, aggregate badges unchanged. |
| Structure | between the bands | Existing representation. |
| Detail | zoom ≥ 1.60 (enter), stays until zoom ≤ 1.40 | Existing representation; hook only (policy after G1.2). |

Why these values (provisional, not tuned): both renderers clamp 0.1–2.2; secondary text is 11 px (rows 10 px), about
4.4 px on screen at 0.40 (unreadable) and 5.5 px at 0.50. Observed fits: small fixture about 1.0–1.2 (Structure), Hono
depth 2 about 0.26 (Overview); Focus Selection uses 1.2 (Structure). Detail sits above the Focus zoom so focusing never
enters it.

## 4. Changed files

- `src/shared/semanticZoom.ts` (new): policy, thresholds, setting parser, controller (state incl. transitions, ignored
  reports, last listener time, last 24 tracked zooms).
- `src/test/semanticZoom.test.ts` (new): 14 tests — thresholds, initial decision, exact boundaries, hysteresis, large
  jumps, jitter around a threshold, a wheel ladder in and out, bad zoom values, determinism, setting parser, disabled
  tracking, attach gating, switch with hysteresis, suspension, listener-only-on-change.
- `src/panel/CodeGraphPanel.ts`, `src/shared/protocol.ts`, `webview-ui/src/lib/vscode.ts`, `webview-ui/src/App.tsx`:
  hidden setting → `semanticZoom` message (allowlisted) → `semanticZoomEnabled` prop.
- `webview-ui/src/components/CanvasPane.tsx`: controller, enable/suspension, `data-semantic-lod` attribute (no React
  state), `SemanticZoomReporter` (store subscription; layout-effect cleanup so React Flow's unmount reset to zoom 1 is
  never reported), attach in both `onInit`s, `KeepRestoredCamera` (see §6), profile-only diagnostics
  (`canvasSnapshot().semanticZoom`, `canvasRenders`, `restoredAfterFit`).
- `webview-ui/src/components/CanvasPane.css`: Overview rule with `visibility: hidden` (box kept: card size, layout,
  hit areas unchanged; text stays in the DOM).
- `webview-ui/src/webgl/scene.ts`, `model.ts`, `PixiGraphCanvas.tsx`: `setSemanticZoom`, zoom report from
  `applyViewport`, Overview token in the code-card texture key (only visible textures repaint; no vnode, node, edge or
  geometry rebuild), `paintCode(..., hideSecondary)`, `stats.semantic`, debug geometry `secondaryHidden`. Export
  (`exporting`) always paints the full card.
- `e2e/webgl-compare/run.mjs`: `MODE=semantic` (+ `SZ_DEST`, `SZ_EXPORT=skip|only`, `SZ_FALLBACK_LOOP=n`), runtime-mode
  Semantic Zoom assertions with `SEMANTIC_ZOOM=1`; `e2e/webgl-compare/image-diff.py` (pixel diff for export JPGs).

## 5. Special modes

| Mode | Policy | Verified |
|---|---|---|
| Trace | suspended (`trace`): existing representation | E2E: stepping until cards are drawn, 0 hidden; level re-applied after |
| Runtime Debug | suspended (`runtime`) for the whole session | E2E `sz-runtime-small-final`: Overview before (4 hidden), paused line 5 and stepped to line 6 suspended with 0 hidden, Overview again after |
| Export JPG/SVG | suspended (`export`) / WebGL `exporting`: full representation | E2E: enabled-at-Overview export vs disabled export (below) |
| Focus Selection | camera moves to 1.2; level from the policy | E2E: selection kept, level = policy |
| Inspector | unaffected (DOM panel) | Inspector ID equal through every check |
| Context-loss fallback | same controller; RF attached with the fallback camera | E2E + 12-round loop (§6) |

## 6. State preservation results (real VS Code, dev build of the final source)

`MODE=semantic`: small fixture `sz-small-final-3` **20/20**, Hono depth 2 `sz-hono-final-4` **19/19** (export check in
its own session), Hono export `sz-hono-export-final` **3/3**. Each run: selection + Inspector set first; disabled
sweeps in both renderers (level tracked, nothing applied, 0 cards hidden); live enable; real wheel sweeps in both
renderers through every level, each step compared with the compiled policy fed the observed zooms (level and
transition count match); 15-tick jitter around the Overview band (0 transitions); RF→WebGL→RF and WebGL→RF→WebGL at
Overview, Overview held inside its band (0.41), Structure and Detail: **0 transitions during every switch**, same
camera, groups, selection, Inspector ID, topology (node and edge IDs) and analysis request count, drawn
representation matches the applied level, 2 ignored default-zoom reports per round trip (the gate working).

Export: small fixture JPG byte-identical and SVG exactly equal (enabled at Overview vs disabled) for both renderers.
Hono: WebGL JPG byte-identical, both SVGs exactly equal after normalising html-to-image's random pseudo-element class
names and the selected node's pulse animation phase; React Flow JPG not byte-identical but PSNR 81.6 dB, max 16/255,
0 % of pixels over 16. Cause: React Flow edge endpoints come from handles measured at the zoom each node mounted at
(`onlyRenderVisibleElements`), so paths carry sub-pixel float noise (`1871` vs `1870.99998`) that depends on mount
history; identical at 0.01 px. No secondary text hidden in any export.

**Pre-existing race found and fixed (P16 code path).** React Flow calls `onInit` from a timeout and fits its `fitView`
prop once nodes are measured; either can come first. When the fit came later, it replaced the camera CanvasPane had
restored (renderer switch or context-loss fallback). Measured on the fallback loop before the fix: **1 of 6** rounds
lost the camera (0.1 → 0.559, RF's fit). `KeepRestoredCamera` re-applies the restored camera right after a late initial
fit (and the reporter ignores the fit zoom meanwhile). After: `sz-fallback-loop-after-2` **12/12** kept, late fit
occurred and was undone in 3 rounds, 0 level transitions. This changes no camera when no restore is pending.

Regression with Semantic Zoom off (P16 suites, dev build): small CSP + exports + injection probes 7/7, product 8/8,
rapid group toggles 35/35, Hono switch parity 6/6.

## 7. Performance record (no baseline comparison; not thesis numbers)

Per sweep (both fixtures): **0 CanvasPane renders**, **0 analysis requests**; WebGL **0 setData, 0 node rebuilds, 0 edge
rebuilds**; listener time per level change ≤ 0.1 ms (timer resolution). Transitions equal the policy's count (e.g. 22
ticks in: 1–2, 26 ticks out: 2, 15 jitter ticks: 0). One `labelRefresh` in WebGL sweeps is the existing edge low-detail
switch (0.20/0.25), not Semantic Zoom. WebGL texture repaint cost was not isolated: `atlas.paints` is per atlas and
resets when the atlas resolution changes, so its deltas are not meaningful. No large-scale performance runs; no
claim of a performance gain.

## 8. Screenshots

`C:\Users\SCH\Desktop\Cogic-Semantic-Zoom\P17-A\{small,hono}\P17A-<n>-<view>-<renderer>.png`, record
`P17A-record-*.json` (zoom, viewport, tracked and applied level, enabled, graph signature, selected ID, drawn cards and
hidden count). Inspector hidden while capturing. Fixed zooms: `1-overview-on` and `2-overview-off` at the same camera
(about 0.37) — the only difference is the secondary card text; `3-structure-on` (about 0.8) and `4-detail-on` (about
1.8) are the existing representation.

## 9. Remaining issues

- Representation policy for Overview/Detail beyond the secondary text is open until G1.2.
- Thresholds are provisional; no user data. One 120-unit wheel tick zooms ×1.181 in both renderers (measured), so a
  single tick can jump across most of a hysteresis band (0.40→0.47); the bands are for held or slow zooms.
- Group headers (file/folder path line) are not affected by Overview in P17-A.
- The level suspends for the whole runtime debug session, not just while paused.
- WebGL repaint cost per transition is not measured in isolation (see §7).
- Hono all-in-one semantic session plus 8 exports hit the 500 MiB guard once (`sz-hono-final-2`); exports run in their
  own session on this 8 GB host.
- No installed-VSIX run for P17-A (not required for a draft prototype).

## 10. Proposal for P17-B

1. After G1.2: define per-level content (candidates: Overview — titles and aggregate badges only, optional file/folder
   summary counts; Detail — parameter list from `sig.params`, return type, dataflow handle labels) and apply it through
   the same controller (RF: CSS/attribute; WebGL: texture key token), still without changing layout, unless G1.2 asks
   for size changes — then add an explicit relayout step that keeps node IDs and camera anchor.
2. Make thresholds data-driven from the G1.2 sessions and the observed fit-zoom distribution (record fit zoom per
   project in the harness).
3. Measure transition cost with a baseline: WebGL per-transition repaint (cumulative atlas paints across resolutions)
   and RF style recalculation on Hono and the 650-node fixture.
4. Decide whether runtime debug suspends only while paused.
5. Optional user control (toolbar toggle) once the policy is stable; keep the setting as the default-off gate.

## Commands

```
# Semantic Zoom E2E (setting starts off and is enabled live); Hono: run exports separately
MODE=semantic RENDERER=reactflow WORKSPACE=... FILE=... DEPTH=... SZ_DEST=<dir> [SZ_EXPORT=skip|only] node e2e/webgl-compare/run.mjs <new dir>
# Runtime debug with Semantic Zoom on
SEMANTIC_ZOOM=1 MODE=runtime RENDERER=webgl (small fixture) node e2e/webgl-compare/run.mjs <new dir>
# Fallback camera loop
SEMANTIC_ZOOM=1 SZ_FALLBACK_LOOP=12 MODE=semantic RENDERER=reactflow (small fixture) node e2e/webgl-compare/run.mjs <new dir>
```
