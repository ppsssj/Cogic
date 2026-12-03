# P18-C3A — Routing architecture

## Branch decision

**Base:** `research/p18c2a2-direct-layout` @ `6673c79` (#92 HEAD).
- It contains the P18-C1 product code (#90) and tests: 327.

**PR #93 (P18-C2B) is kept as a research record and is not merged.** The layout decision is Option C: keep the
existing Cogic layout. None of #93's product code is in this branch:
- no relation orders, layout worker, layout setting or order cache;
- no `layoutQuality.ts`.

**What came over from C2B:** only the idea of a faster, equal-valued geometry count, rewritten inside
`obstacleRoute.ts`, and the live review tools (`c3-*.mjs`, copied and adapted). `geometryMetrics.ts` is unchanged in
this branch.

**Product default:** canonical P18-C1 routes. The new routing is behind the hidden setting
`cogic.experimental.edgeRouting` = `canonical` (default) | `hybrid`. It is not declared in `package.json`.

## Modules

```text
src/shared/obstacleRoute.ts   pure, deterministic; node positions are inputs only
  ObstacleIndex                 128 px grid of obstacles (cards, rows, headers, collapsed groups), segment test,
                                query, per-cell content hash → signature(box) (cache epoch per corridor)
  analyzeRoute                  hits per edge (obstacle, owner, kind, own re-entry, position), blockers, end stubs,
                                length, bends, corridor
  localDetour (R1)              around each blocking box's inflated boundary, shorter clear side
  orthogonalRoute (R2)          sparse rectilinear visibility grid in the corridor, A* (binary heap, edge-free cache,
                                bend penalty), capped coordinates and visited nodes
  refineRoute (R3)              reuse → R1 → R2 → keep R0 + reason; acceptance: fewer hits, length ≤ 1.8×+300,
                                bends ≤ +6; the rounded curve is re-checked
  nudgeChannels                 lanes for shared orthogonal channels (lab: R3n; not in the product yet)
  affectedRoutes                routes whose corridor meets an old / new obstacle box
  evaluateRoutes                hits by kind, crossings with positions, length median / p95, bends

src/shared/routeRefiner.ts    one refiner per displayed layout state, shared by both renderers
  routeObstaclesOf              obstacles from layout boxes + member-row counts
  route(id, canonicalKey, canonical(), source, target, sameCard)
                                cached result | fresh within the frame budget | canonical + queued
  next(boxes)                   new state: keeps entries whose corridor signature is unchanged
  drain(ms) / retain(ids) / result(id) / stats

webview-ui/src/routeRefinerStore.ts   the active refiner; idle drain slices (8 ms every 16 ms); notifies redraws
webview-ui/src/components/CanvasPane.tsx  builds the refiner from layoutBoxes (hybrid only); debug snapshot `routing`
webview-ui/src/webgl/scene.ts         static rebuilds ask the refiner (never during a transition); route cache key
                                      = canonical key + refined serial
webview-ui/src/components/routedEdge.ts   React Flow edges ask the same refiner (so the SVG export follows)
src/panel/CodeGraphPanel.ts           hidden setting → "edgeRouting" message
```

## One canonical path for every renderer

**Same input, same output.** Both renderers compute their P18-C1 canonical route as before. They then pass it to
**the same refiner instance**, which has one obstacle index built from the displayed state's layout boxes and one
cache. The output is a pure function of the canonical commands and the index.

- **WebGL and React Flow** draw the same refined commands.
- **The SVG export** snapshots React Flow's DOM, so it carries them too.
- **Measured:** `parity-check` under hybrid mode on demo-d2, Symbol — 37 / 37 edges, structure mismatches 0, max
  difference 1 px (the P18-C1 baseline is also ≤ 1 px).

## What is never changed

- Node positions, sizes, the hierarchy, member order.
- Anchors and ports: the first and last commands are kept exactly (all lab runs). Member stubs are kept.
- Relation IDs, direction, kind.
- Lanes:
  - parallel / bidirectional dataflow lanes are inside the canonical route's end offsets;
  - same-card brackets are never re-routed.
- Arrow direction: the last segment still ends at the target anchor from the stub side.
- The P18-C1 route cache, tessellation, chunks, and non-geometric styling paths.

## Interfaces for P18-C3B / C3C (edge-aware local layout, joint optimization)

**Nothing in C3A moves a node.** These are the reusable pieces:

| need | interface |
|---|---|
| which nodes / groups block which edge | `analyzeRoute(e, index).blockers` / `.hits[].owner`; `RouteRefiner.result(id).before` |
| where edges cross | `evaluateRoutes(routes, index).crossingPoints` |
| spatial index of obstacles | `ObstacleIndex` (query, segment test, signature) |
| a route's corridor and free space | `RefinedRoute.corridor`, `.signature`; `ObstacleIndex.query(corridor)` |
| edges affected if a node moves | `affectedRoutes(routes, oldBox, newBox)` |
| re-route locally after a move | `RouteRefiner.next(newBoxes)` (only affected corridors recomputed), `refineRoute` per edge |
| quality and cost of a candidate move | `evaluateRoutes` before / after; refiner stats (refine ms, visited) |

**Coupling stays low.** Routing reads boxes and canonical routes only. A layout step can propose new boxes, call
`next()` and `evaluateRoutes`, and compare, without touching routing internals.
