# P18-C3A — Obstacle model

**Code:**
- `src/shared/routeRefiner.ts` `routeObstaclesOf` (product);
- the same rules in `docs/p18/layout-lab/src/c3-route.ts` (lab).

**Inputs:** the displayed state's layout boxes. Positions are never changed.

## Obstacles

| kind | box | owner | passable by |
|---|---|---|---|
| **card** (function / class / other code card) | the card's layout box | the card | the edge's own end stubs only |
| **row** (class member row) | row band: card x + 42 … right − 13, `CLASS_ROWS` top / pitch / height | its class card | the own card's end stubs only (a member anchor sits on its row) |
| **header** (file / folder group header) | 220 × 46 px centred on the group's top edge (as P18-C1) | the group | an edge whose end is that group |
| **group** (collapsed file / folder) | the collapsed box below its header band | the group | an edge whose end is that group (its stub) |

**Not obstacles:**
- **Open group containers.** Relations must enter and leave their own and other groups. Treating containers as solid
  would make every cross-group relation unroutable. A container contributes only its header.
- Edge labels, badges and arrowheads.

**Clearance, stroke and arrowheads**
- **Hit test:** inset boxes (2 px), exactly the P18-C1 metric, so "through" numbers stay comparable.
- **Route construction:** boxes inflated by 12 px (`ROUTE_CLEARANCE`). That covers the stroke (≤ 2 px), the arrowhead
  (about 6 px), and the lane gap of nudged channels (6 px).

## Own ends: what is allowed and what is not

An edge's ends are its source and target visible boxes:
- a member end's card;
- a group end's group.

**Allowed:** the end **stubs**, from the anchor to the first point outside the end box (2 px tolerance).
- A member row's anchor is inside its card at the row's end. Its outward stub (`exitX`, P18-B) leaves the card
  horizontally.
- Those segments are never counted and never re-routed.

**Counted on the interior of the route** (between the stubs):
- every obstacle, **including the own end boxes and their rows**;
- a route that comes back through its own card is an **"own re-entry"**, reported apart. P18-C1 `measureGeometry`
  ignores own boxes, so these were invisible before.

So being an end does not make a box transparent. Only the legal way in and out is.

## Special cases

| case | treatment |
|---|---|
| **Same-card relations** (brackets beside the card, P18-B) | local by design; never re-routed (`samecard`) |
| **Cross-hierarchy relations** (card → card in other groups) | containers are open; headers and collapsed groups of other groups are obstacles |
| **Collapsed groups** | their body is an obstacle for every edge that does not end on them |
| **Aggregated / projected edges** (File / Folder levels) | routed between their visible representatives, like any edge |
| **Member anchors and port order** | anchors and the first / last commands are kept exactly (checked on every lab run: `anchorsKept`) |

## Reusable outputs (for P18-C3B / C3C edge-aware layout)

`src/shared/obstacleRoute.ts`. Nothing here moves a node.

| need | function / field |
|---|---|
| obstacles blocking an edge, with their owners | `analyzeRoute(...).hits` (obstacle, owner, kind, own, position), `.blockers` (owner ids) |
| crossing positions | `evaluateRoutes(...).crossingPoints` (edge pair, position) |
| spatial index | `ObstacleIndex` (128 px grid, query, segment test, per-cell signature) |
| corridor of a route | `RefinedRoute.corridor` (canonical ∪ result bounds + clearance), `.signature` |
| edges affected by moving a box | `affectedRoutes(routes, oldBox, newBox)` |
| local re-route of one edge | `refineRoute(edge, index, policy)` |
| quality and cost of a route set | `evaluateRoutes` (hits by kind, crossings, length median / p95, bends); `RefinedRoute.visited`, refiner stats |
