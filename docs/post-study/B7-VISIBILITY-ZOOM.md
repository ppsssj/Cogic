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
  - The camera move starts with the wipe and takes 180-450 ms by its distance (`groupMoveDuration`: pan as a share of the view diagonal plus half the zoom change; none when the group is in place), with the
    scene's in-out curve (soft start, slowing to a stop). A wheel or a pan cancels it at once. Symbol Focus's own camera move is unchanged.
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
- A boundary runs across each changing group in 350 ms (190 ms felt too fast and mechanical) with an in-out cubic ease (`wipeBoundary`, `easeInOutCubic`, `TRANSITION_MS.wipe`).
  Hidden: right edge to left edge; the old look (the open group's body from its own theme style, its header, the leaving content) stays left of the boundary, the new closed look appears right of it.
  Show is Hidden run backwards: left edge to right edge; the new open look (body, header, entering content) appears left of the boundary, the old closed look stays right of it.
  The closed group's centred name and summary appear at the end of a hide.
- Implemented in the scene as masks over what already exists: no position, size or layout changes, no camera change, no per-frame layout. Leaving nodes are ghosts (never hit-tested, not in the keyboard list); entering nodes are live.
- Several groups changing at once (a layer change) wipe together on one clock. When a group and one of its ancestors both change, the ancestor's wipe covers it.
- Rapid repeated clicks: the state is always the latest committed one. A group that flips again while its wipe runs goes on from where its boundary is, towards the edge it now heads for
  (the reverse of what was running: old and new looks swap roles, so the picture does not jump); that leg takes the full time scaled by the distance left (40 %..100 %). A wipe of another group
  that was running is ended at its target by the new change (it is not carried over).
  An update that only restyles (same nodes and edges: a selection or Focus highlight) goes on under the running wipe instead of ending it.
- Edges use the existing transition's edge phases on the wipe's eased progress (leaving relations fade out, arriving ones fade in); they are not clipped by the boundary. Reduced motion turns the animation off.
- Old headers sit on atlas textures; a retired atlas drops them (the old side keeps its body), as the transition ghosts do, so a destroyed texture is never drawn.

## Edges keep clear of the centred group labels (D2)
Cause: the default (canonical) edge routes ignore obstacles; with the whole box of a hidden group as an obstacle (hybrid / refined) every edge would avoid big empty groups. Neither suits a centred label.
- `src/shared/centerLabel.ts` (renderer-free): the label's layout rules shared by the painter and by routing. The protected region is the text block (name line + summary line) at the LARGEST scale the box holds
  (the label is drawn up to 3x by the zoom-following label policy), plus a 10 px pad, so it does not change with every wheel step. The scene reports each group's region (`setCenterLabels`); the canvas builds the obstacles from it.
- `routeObstaclesOf(..., labels, onlyLabels)`: a group with a centred label has ONE obstacle, kind `label` (no top-left header, no whole-box group obstacle). New refiner mode `labels` (`ROUTING_CONFIG.labels`): the only obstacles are these regions,
  detour only (no search, no guard, no nudge), simplification on, up to 16 extra corners. D2 uses it when the host's `edgeRouting` is canonical; hybrid / refined keep their models with the label regions in place of the hidden groups' boxes.
- A route changes only where it crosses a region (a route that does not touch one is returned as it is). Both ends and the direction are kept. A relation that leaves one group and enters another crosses its own labels at both ends: those are detoured too (the ends are not inside the regions).
- The refiner works as before: canonical routes first, one swap after an idle batch, never during a transition, over every edge of the state (so Focus / Multi-Focus change no route), carried across states while the corridor is unchanged (so Hidden/Show and the wipe only recompute what they touch).
- Edge labels and badges avoid the same regions (the label obstacle index is built from the same map). `adaptiveParams.labelAvoid: false` turns the avoidance off (comparison only).
- Measured on the multi-folder demo (Depth 2, fit): drawn edges crossing a protected region: File layer 8 -> 0, Folder layer 6 -> 0 (`e2e/b7-adaptive/visibility-label-edges-smoke.mjs`).

## Edge labels that overlap (parameter data-flow labels and relation badges)
Reproduction: demo workspace, Depth 3, Symbol layer, Focus on `checkout()` (`couponCode <- couponCode`, `cart <- cart`, `payments <- new PaymentGateway()`, `orders <- new OrderRepository()`).
Causes found:
1. Placement used an estimate of the label size (`badgeSize(text)`) for plain data-flow labels and badges, not the drawn size.
2. The end distance (44 px + half the label) leaves a window narrower than one label on a short route (the U-shaped data-flow edges under a card), so the search found nothing clear and took the position with the fewest hits.
3. Greedy placement in a fixed order: a label placed first could take the only place a later label with a short route had.
4. No priority for the labels of the Focus; the labels were also not told about the centred group labels.
Changes (`src/shared/edgeLabel.ts`, shared by both renderers; the scene only supplies sizes and priorities):
- the drawn size (w, h as the renderer measured them) is the placement size;
- a second tier: when nothing is clear with the full end distance, the same scan runs with a relaxed one (`ENDPOINT_CLEAR_RELAXED` = 18 px); obstacles (cards, rows, headers, centred labels) still block;
- a repair pass: a label left without a clear place tries each candidate position on its own route that touches no obstacle; the (at most two) labels in the way each move to another clear position of their own route;
  nothing is dropped, and with no such exchange the label stays where the greedy pass put it, reported as not clear (`stats.labelPlacement.unclear`);
- a label or badge of the Focus (or a selected relation) is placed first (`FOCUS_LABEL_PRIORITY`), so it gets the preferred point on its route;
- placement is in world space and recomputed only when the routes, sizes, obstacles or priorities change (the key), never per frame, never by pairs of all labels (a 128 px grid); a pan or zoom moves no label (checked: max move 0.00).
Result of that first step on the reproduction: overlapping pairs 2 -> 1, a label on a card 1 -> 0. One pair was left (the `orders` and `couponCode` routes share one short run of about 200 px and each label is about 190 px wide).

### Order of the remaining resolution (decided by the author)
1. the one-row label, as drawn today (every label starts here, and almost all stay);
2. only when it overlaps something: a data-flow label (`target <- source`) in two lines at its meaning boundary (`orders <-` / `new OrderRepository()`); the text is only split (`labelWrapLines`), never shortened;
3. its place searched again along its own route (the relaxed end distance, the repair exchange, then the two-line form with the same search);
4. still none: next to the route (`labelAdjacentCandidates`: both sides, nearest the middle first, the shortest leader first) with a short leader line (10-24 px) from a point of the route to the nearest point of the label box.
   The label box must not lie on another part of its own route; the leader preferably starts at a point no other label covers (else a place whose leader starts under another label is still taken, before an overlap).
Every collision check uses the drawn size (the single row or the two-line form as measured by the renderer) and the existing obstacles (cards, rows, group headers, centred group labels) and the labels already placed (the 128 px grid); nothing is deleted and nothing is hover-only.
The two-line form and the leader exist only for the labels that needed them: the label's texture changes only for those (`|2l` in its key), the leader is a short stroke on a layer under the label sprites. Placement is world-space and keyed (routes, sizes, wrap sizes, priorities, obstacles), so a pan or zoom moves nothing (max move 0.00).
Parallel lanes (a routing change) are not done; labels are never hidden or shown only on hover.
Measured on the reproduction (demo, Depth 3, Focus on `checkout()`), single and Multi-Focus (`checkout()` + `CheckoutService`), and in the File and Folder layers the Focus stays in: overlapping label pairs 0, labels on a card or a group name 0, unplaced labels 0 (`stats.labelPlacement.unclear`);
one label (`couponCode <- couponCode`) sits beside its route with a leader, none needed the two-line form. The two-line form and the leader are covered by unit tests (`p18dFollowup.test.ts`).

## Symbol click camera: one move instead of a pan followed by a zoom (adaptive / Focus Detail)
Measured per frame (x, y, zoom of the viewport) on the demo, Symbol layer, same clicks under fixed, adaptive and D2 (`e2e/b7-adaptive/symbol-click-camera-smoke.mjs`).
- The click's camera move is one `setCenter(centre of the card, zoom 1.2, 260 ms)` (ease in-out cubic), issued after a 150 ms wait. x, y and zoom are interpolated by the scene at the same eased progress on one clock
  (identical percentages in every frame). The code (150 ms, 260 ms, 1.2, the curve) is the same as in v0.3.0; fixed behaves as before (one segment, 246-278 ms to start, about 513-543 ms to rest).
  Existing behaviour, not changed: the zoom target is a constant 1.2, so a click at a higher zoom (2.2) zooms OUT to 1.2 in v0.3.0 and fixed as well.
- Cause of the pan first, zoom after (adaptive and D2, Focus Detail): a click on card B while card A is focused releases A's Detail in the same commit (A shrinks, its file group shrinks). The layout anchor
  (`chooseAnchor`, reason "selection") mapped the previous selection A to the new selection B as if they were one element and shifted the camera by the distance between the two corners: a pan of 550-600 px
  with the zoom unchanged, on the layout transition's clock and ease-out curve, 100-220 ms after the click, then the click's own move (zoom and pan, 260 ms, in-out) started from the shifted camera at about 270 ms.
  Two camera requests on two clocks, in sequence. (With no previous selection the anchor shift is 1-2 px.) The Focus Detail growth itself is not the cause: the card keeps its top-left corner and the final centre was exact.
- Fix (adaptive only; fixed and density unchanged): (1) the selection anchor is used only for the same selection or a level change, a change to another card anchors on what the user looks at;
  (2) the click's camera request marks the camera as in motion (the existing `cameraIntentUntilRef`), so a layout change it causes adds no compensation move; (3) on WebGL a plain click starts its move two frames after the click
  (the scene already holds the card's final Detail size in the same commit) instead of after the 150 ms wait that ran before the camera; a Ctrl/Cmd click keeps the 150 ms wait (its focus set arrives later, the target would miss).
  Duration (260 ms) and easing are unchanged.
- Result on the same clicks (adaptive / D2): one motion segment, x, y and zoom move together from the first frame; click to rest 372-398 ms (was 510-545 ms); final card centre at the pane centre (0, 0 px);
  Multi-Focus: camera frames 16 as in fixed (was 24), the second card centred. Frames in the move: mean 16.7 ms, no frame over 25 ms in the move; layout, edge and label recalculation is under 1 ms per rebuild (not a cause).
- Target zoom (adaptive, plain click; `symbolClickZoom`): below 1.2 the click zooms in to 1.2 as before; at or above 1.2 the zoom is kept and only the centre moves, so a click never zooms out. One animation, 260 ms, in-out cubic.
  A Ctrl/Cmd click (Multi-Focus) keeps its camera behaviour (1.2). fixed and density keep the constant 1.2 (fixed measured: 2.15 -> 1.2). Smoke (D2 and adaptive): 0.3 / 0.8 -> 1.2, 1.2 -> 1.2, 1.8 -> 1.8, 2.2 -> 2.15 kept; the card centre ends at the pane centre (0, 0 px) every time;
  a second, different card clicked after the first: zoom kept, centred; a wheel step during the move stops it where it is and the wheel keeps working.
- Not changed (open): the interpolation is linear in x, y and zoom (not in log zoom or along a world-space path).

## A shown Symbol is drawn by what it is, not by the global layer (D2)
Defect: a Symbol shown by Hidden/Show at the File or Folder layer was drawn as a compact card (icon and name only, no type / file / line) and was not expanded to its Focus Detail.
Cause (measured at zoom 1.2, same card, same Focus, five entry paths): the renderer's `hideSecondaryText()` is true for every code card whenever the GLOBAL level is file or folder (the P17-A Overview rule: the summary levels draw their cards compact),
`codeLabelState()` gives a card no name scale / zoom-based secondary rule unless the global level is symbol or detail, and `focusDetailNodes` returned null unless the global level was symbol. The zoom-based readability rule (a secondary line too small to draw) is a separate,
correct rule and stays.
Fix (D2 only; every other policy keeps the global rules): `cardLevelOf(lod, independent)` - at the File and Folder layers a card follows the Symbol rules (full card with type, file and line, the 11 px name scale, the zoom-based secondary line);
`focusDetailApplies(adaptiveOn, lod, independent)` - Focus Detail expands the focused cards that are shown, at any layer (a focused node whose card is hidden resolves to its group, which is no card, and is skipped). The global layer is not changed by a partial Show.
Smoke (`e2e/b7-adaptive/visibility-symbol-paths-smoke.mjs`), same zoom and Focus on all five paths (Auto zoom to Symbol, manual Symbol View, manual Folder View opened by clicks, manual File View opened by a click, Auto File layer opened by a click):
- the card expression is identical at 1.2 / 0.8 / 0.3 (full card, name scale 1 / 1.1 / 1.64, step 1 / 1.1 / 2, the secondary line hidden by the zoom rule at 0.3) on the manual paths, and at 1.2 on the Auto paths;
- Single Focus: 190x64 -> 260x120; Multi-Focus: 260x120 and 260x137; on every path; Detail released with the Focus: back to 190x64 and the group boxes back to the canonical ones;
- card overlaps 0, cards outside their group 0, group overlaps 0, edge ends on the card border (3.6 px at most); Inspector shows the focused node; Root Select is offered for the group;
- a group that holds a focused, expanded card, hidden and shown again: the card is gone while hidden, the group is back at its canonical size, no overlap or card outside a group after the Show (the hide releases that group's Focus, as specified).

## Routes that pass several centred labels in a row (D2, labels mode)
Defect (Stage 3): with a group shown at the File layer, a route (checkout.ts class -> tax.ts) crossed the protected region of two hidden groups' labels, with or without Focus on the other edges.
Cause (the refiner's decision, read with the read-only `__cogicWebglDebug.refiner()` hook): `fallback / detour: no-route`. `localDetour` took the first obstacle the spatial index returned, not the one met first along the route, and required the whole way round it,
including the leg back to the route, to be free. When a long stretch passes a second label, that leg meets it and no way round the first label was accepted; a route that leaves one group at its bottom and enters the group above at its top (both own labels on the way) failed the same way.
Fix (labels mode only, `RoutePolicy.chainDetour`): the obstacle nearest to the start of the blocked segment is detoured first (`ObstacleIndex.segmentFirstHit`), and the leg back to the route may still meet the next obstacle of the stretch, which the next round detours.
Ends, arrow direction and every unblocked route are unchanged; `extraBends` stays 16 and the other modes (hybrid, refined) do not set the flag. Where no safe way round exists the route stays canonical (`fallback`) and is reported, not forced.
Measured on the demo workspace (File shown, 12 states = Auto / File / Folder layer x no Focus / Single / Multi / released): routes through a centred label 1 -> 0, `fallback` 1-2 -> 0.

## Hiding a group by hand releases the selection and the Focus inside it (D2)
Defect (Stage 3): a Symbol Focused inside a group stayed in the Focus bar (and in the selection) after the group was hidden by a header click, so a hidden card was still a Focus node.
Cause: the hide path (`toggleGroupVisibility`) never touched the selection or the Focus; only the group's own selection was toggled by the click handler.
Fix: a header click on a SHOWN group (File or Folder) calls `onReleaseGroupNodes(groupId)`; App takes every held node inside the group (the group, nested folders and files, every Symbol: decided by the node's file and the folder path) out of the selection list and the primary node,
out of the Focus (selection-owned or explicit: a hidden node has nothing left to focus) and out of `selectionFocusRef` (the ownership the selection kept). Relations, nodes outside the group and a Multi-Focus that reaches beyond it stay;
the primary node moves to the last one left. No camera move, no layer change, no new Focus state: Detail, Focus bar, Inspector and Root Select follow the one Focus. Pure helpers: `groupReleaseSet`, `releaseGroupFocus`, `releaseGroupSelection` (`selectionEscape.ts`).
Show again: the Symbols are plain cards (the click selects and focuses the group, as specified). Automatic Semantic Zoom does not call this path; its Focus policy is unchanged.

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
