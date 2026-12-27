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
