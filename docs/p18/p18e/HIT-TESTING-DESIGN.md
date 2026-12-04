# P18-E — edge hit testing (design)

**Module:** `src/shared/edgeHitIndex.ts` (pure, unit-tested). WebGL uses it in `scene.ts` (`edgeAt`, `syncHitIndex`).
React Flow uses its own SVG interaction path.

## Geometry: what is tested is what is drawn

- **The polyline per edge** is the tessellated **centreline the mesh is built from**: the stride-12 strip vertices
  of `route.path.part`. It is not a copy, and it is not the route function's control points.
- **Covered shapes.** Canonical and refined routes, straight segments, Q / C curves (adaptive subdivision in
  "exact" mode) and rounded corners are all covered, because they are all in that strip.
- **Updates.** Keyed by the route key: the same key means the same drawn geometry. A route swap (canonical → refined
  serial), a collapse / expand (new ends) or a layout change gives a new key, and only those edges are re-indexed.
- **Transitions.** During a transition the routes change every frame (motion subdivision), so **edges are not
  hit-tested while a transition runs** and the index is synced at rest. A stale index can never be queried:
  - every edge rebuild marks it dirty;
  - a query syncs it first;
  - an idle timer (60 ms) syncs it off the pointer path.

## Broad phase and narrow phase

- **Broad phase.** A uniform grid with 64 world-px cells. Each segment is bucketed in the cells its bounding box
  touches. A query visits the cells within the tolerance, rejects edges by their bounding box (+ tolerance) and by
  the `accept` filter (drawn edges only).
- **Narrow phase.** The exact point-segment distance, keeping the minimum per edge.
- **Cost.**
  - Building is O(segments).
  - A query is O(segments in the visited cells). Nothing is iterated over all edges on a pointermove.
- **Memory.** Per segment one grid entry per touched cell (`[entry, index]`); the vertices are shared, not copied.

## Tolerance (screen space)

- An edge is hit within **6 screen px** of its centreline: `EDGE_HIT_TOLERANCE_PX / zoom` in world units. The target
  keeps the same size on screen at every zoom.
- `edgeHitTolerancePx(width)` widens it for strokes wider than 6 px (half-width + 3); the current strokes are ≤ 3.4 px.
- This is a policy value (a 12 px wide target). It was not tuned on the test graphs.

## Ambiguity: never a silent wrong pick

- Hits are ordered by distance, then by edge id: deterministic.
- Every edge within **1 screen px** of the nearest is returned with it (`AMBIGUOUS_PX`).
- **The tooltip** says "+N more here".
- **The click** selects the nearest and passes the others along. The Inspector lists them under "Also under the
  pointer", one click away. Parallel siblings of one pair are usually ≥ 4 px apart (lanes, port offsets), so they are
  distinguished by distance.

## Event priority (one rule, both renderers where they can)

| order | target | why |
|---|---|---|
| 1 | aggregate badge | drawn on top, explicit target |
| 2 | group header | collapse toggle |
| 3 | member row | |
| 4 | card body / collapsed group body | the primary targets |
| 5 | **edge** | over empty canvas, and inside an expanded group's empty area |
| 6 | expanded group body | |
| 7 | pane | |

**Edges are drawn above cards in WebGL, yet a card body keeps its click.**
- Lines that only pass over a card (canonical routes through a row of cards, dense projections) would otherwise make
  cards hard to click.
- Every edge has a part outside the node bodies (ports sit on the border), so it remains selectable there.

**React Flow.** The same priority, enforced differently (decided after an E2E run):
- **What went wrong first.** The first build gave React Flow's 12 px interaction path `pointer-events: stroke`.
  Elevated edges (dataflow, zIndex 3000) are drawn **above** nodes, so their paths took node and header clicks. The
  `aggregate-inspector` and `focus-context` E2E failed on exactly that.
- **Now the paths stay pointer-transparent**, as before P18-E. CanvasPane tests them with `isPointInStroke` only from
  events React Flow gives when no card is under the pointer:
  - `onPaneClick` / `onPaneMouseMove`;
  - `onNodeClick` / `onNodeMouseMove` on an **expanded group's body**, not its header or buttons. In React Flow
    groups are nodes too.
- The top-most path wins. There is no distance or overlap reporting in React Flow.

## Pointer behaviour

- **Hover** is computed on pointermove from the same `hitTest`.
  - It redraws the outline and changes the tooltip text only when the hovered edge or its overlap count changes.
  - Otherwise it only moves the tooltip (one CSS transform).
  - No layout, route or relation computation runs on pointermove.
- **Pan / drag.** A drag clears the hover and its tooltip, and the click after a drag is suppressed (as before), so
  panning never selects an edge.
- **Zoom.** The outline is redrawn at a constant screen width. The tolerance follows the zoom.

## Instrumentation (for EXPERIMENT-PROTOCOL.md)

`window.__cogicWebglStats.edgeHit` holds:
- syncs, set calls, last / max / total sync ms;
- indexed edges and segments;
- the query count.

`__cogicWebglDebug.edgeHits(reset)` returns the recent query times and candidate counts.
