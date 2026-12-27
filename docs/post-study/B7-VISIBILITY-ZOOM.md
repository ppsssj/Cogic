# B7 experiment: Visibility-based Semantic Zoom (fixedGeometry d1 / d2)

Status: exploratory, adaptive policy only, off by default. Hidden setting `cogic.experimental.adaptiveParams`, key `fixedGeometry`: `"off"` (default), `"d1"`, `"d2"`.
fixed, density, the adaptive layouts, Analyzer and GraphPayload are not changed. React Flow is not synchronised yet (WebGL only).

## What it does
- Every layer is drawn on the Symbol layout's geometry (`anchorToLayout(..., { keepGroupSizes: true })` over `structureNodes`). A layer only chooses
  which nodes exist for the renderer; the nodes the projection leaves out are not passed on, so they are not drawn, not hit-tested and not in the keyboard list.
- Edges: unchanged `projectEdges` / `aggregateEdges` on the layer's collapsed sets; they end on the unchanged group boxes.
- No camera compensation on a layer change (nothing moved); the layers' fit zooms are one value; the fit-aware timing is off (readability and aggregation decide).
- d1: group header as before. d2: the group's name and the analysed counts (`summary`) in the middle of the group box, sized by the existing label policy (capped by the box).

## D2 click behaviour (`fixedGeometry: "d2"`)
- A click on a Folder header shows or hides the files inside that folder; a click on a File header shows or hides that file's symbols. Nothing else changes.
- It is projection state (`VisibilityOverrides`, `visibilityGroupState` in `semanticProjection.ts`), not the user's collapsed paths: no layout recomputation, no group move or resize, no camera move, no Fit.
- The manual state belongs to the layer it was made in: a layer change (zoom or View) resets it; pan and zoom inside the layer keep it.
- Focus is not touched. A Focus node inside a hidden group is represented by its visible group (`resolveVisibleNodeId`) as before.
- Click on a group (approved candidate 1): a hidden (collapsed) group is selected and shown by a click anywhere on its body or header; a shown group is selected and hidden by a click on its header.
  An empty spot inside a shown group is not a toggle: it stays the pane click (clears the selection and Focus). Ctrl/Cmd+click on a hidden group only changes the selection.
  A group click moves no camera (no zoom 1.2 move, no pulse).
- A selection made only of groups does not hold the Auto layer (`isGroupOnlySelection`); a selected code node (Symbol Focus, Multi-Focus) holds it as before.
- Root Node Select and the Inspector keep working: the root buttons act on the selected group itself; if a layer change hides the selected group, no root button is offered (it never switches to its folder).
- Hidden nodes keep their analysis data (Inspector, relations).

## Checks (smoke, multi-folder demo Depth 2; no repeated measurement)
- unit tests (`semanticProjection`, `semanticAdaptive`): group visibility toggle/state, `keepGroupSizes`, parameter resolution.
- `e2e/b7-adaptive/visibility-toggle-smoke.mjs`: file show/hide (cards 0 -> 2 -> 0, other files unchanged), folder hide/show, group sizes and positions unchanged,
  camera unchanged, edge ends on visible boxes <= 0.7 px, manual state kept while zooming in the layer and reset by a layer change: all pass.
- `focus-release.mjs` (13 checks) all pass with d2. `focus-detail.mjs` with d2: Single-Focus (function, interface, class) and Multi-Focus pass (0 overlaps, restore ok);
  the run stops at a page.screenshot timeout in a later stage (the baseline without d2 stops at the same kind of timeout), and at the default zoom the d2 Fit shows the graph larger than the harness expects (`ZOOM=0.38` is used).

## Known limits
- Not measured: Hono and 650-node cost, repeated wheel behaviour. Edges can cross the centred label of d2 groups.
- A group shown at a layer where its parent is hidden has no effect until the parent is shown.
- A user-collapsed (layout) group stays collapsed: the click changes visibility only.
