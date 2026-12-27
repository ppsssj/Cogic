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
- Click on a group (final design):
  - A hidden (collapsed) group, a click on its body or header: it is selected (relation Focus, edge emphasis, Inspector group info, Root Node Select), its content is shown, and the camera goes to it,
    sized by the group (the zoom that shows the whole group, never below the current zoom and never above the 1.2 a node click uses). That move does not change the Auto layer
    (the layer is held like a Fit Graph framing: only the clicked group opens); the user's next wheel input releases the hold and Auto decides again.
  - A shown group, a click on its header: its content is hidden and only that group's Focus is released (other selected / Multi-Focus nodes stay). The camera does not move.
  - An empty spot inside a shown group stays the pane click (clears the selection and Focus). A Symbol or class member row click does not touch its group.
  - Ctrl/Cmd+click on a group header or body only changes the selection (Multi-Focus); it is not tied to Show/Hide.
  - Visibility and Focus are independent states; only a plain direct click links them. Hidden/Show caused by the Auto zoom neither adds nor releases a Focus.
- A selection made only of groups does not hold the Auto layer (`isGroupOnlySelection`); a selected code node (Symbol Focus, Multi-Focus) holds it as before.
- The card room measured after a Show (`measuredRoom`) does not reset the level hold in this mode (the decision reads the latest parameters through a ref).
- Root Node Select and the Inspector keep working: the root buttons act on the selected group itself; if a layer change hides the selected group, no root button is offered (it never switches to its folder).
- Hidden nodes keep their analysis data (Inspector, relations).

## Wipe Reveal (D2)
A visibility change on a fixed geometry (a group click, and the Auto layer changes Symbol <-> File <-> Folder) is drawn as a wipe. The state is committed first; the picture follows it.
- A boundary runs across each changing group from its right edge to its left edge in 190 ms (inside the 150-220 ms candidates) with an in-out cubic ease (`wipeBoundary`, `easeInOutCubic`, `TRANSITION_MS.wipe`).
  Left of the boundary the old look stays (the group's old open or closed body from its own theme style, its old header, and the content that is leaving); right of it the new look appears
  (the new body, the entering content, the new header). The closed group's centred name and summary appear at the end of a hide; the open header appears when the boundary reaches it on a show.
- Implemented in the scene as masks over what already exists: no position, size or layout changes, no camera change, no per-frame layout. Leaving nodes are ghosts (never hit-tested, not in the keyboard list); entering nodes are live.
- Several groups changing at once (a layer change) wipe together on one clock. When a group and one of its ancestors both change, the ancestor's wipe covers it.
- Rapid repeated clicks: a new data change ends the running wipe at its target and starts from the committed state, so the state never differs from what is drawn at rest.
  An update that only restyles (same nodes and edges: a selection or Focus highlight) goes on under the running wipe instead of ending it.
- Edges use the existing transition's edge phases on the same clock (leaving relations fade out, arriving ones fade in); they are not clipped by the boundary. Reduced motion turns the animation off.
- Old headers sit on atlas textures; a retired atlas drops them (the old side keeps its body), as the transition ghosts do, so a destroyed texture is never drawn.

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
