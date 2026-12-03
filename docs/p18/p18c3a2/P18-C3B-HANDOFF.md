# P18-C3A2 → P18-C3B / C3C handoff (edge-aware local layout, joint optimization)

**No node was moved in C3A / C3A2.** This file lists what routing alone could not fix, where those problems
concentrate, and the interfaces C3B can use to evaluate a candidate move before and after.

**Nothing here claims that moving a given node will help.** Every candidate has to be evaluated.

## What routing alone does not solve

1. **Obstacles on the direct line between related cards.**
   - Through-node edges remain after the guard: R3q removes only 16–63 % of R0's through-node edges, and even
     unguarded R3 leaves 0–60 % of them in place.
   - **Fallbacks** (no acceptable detour) concentrate in a few dense 512 px cells.
2. **Detour cost.**
   - p95 detour ratio 1.16–1.65.
   - Directional corners stay ×1.2–2.5 above R0 even after simplification.
3. **Shared channels.**
   - The busiest orthogonal channels carry dozens to hundreds of runs: Hono `v402` 208 runs, typeorm `v4748` 113,
     synthetic-650 `h334` 42.
   - Nudging validates only some lanes there: clearance and crossing failures.
   - **There is not enough space between the boxes** for separate lanes.
4. **The crossing / through-node trade-off.** A per-edge crossing guard gives back most through-node gains
   (CROSSING-GUARD-VALIDATION.md). This is a sign that the remaining conflicts are spatial, not routing choices.

## Where it concentrates

R3q, Symbol, lab. The full lists, with ids, are in `raw/lab/raw-c3a2/tables.md` and `raw-c3a2/<graph>.json`
(`topBlockers`, `congestedChannels`, `fallbackHotspots`).

| graph | top blockers (edges they block in R0) | extra length / corners they cause (sum) | busiest channels | fallback hot spots |
|---|---|---|---|---|
| hono-context | `Context` class card in `context.ts` (135), two interfaces in `context.ts` (135, 129), an external in `context.ts` (129) | 1,332 px / 3.7 for `Context` | v402 (208 runs), h289 (116), v9372 (116) | cells (13,5) 6, (3,1) 4 |
| query-client | two declarations in `types.ts` (74, 53), `QueryClient` in `queryClient.ts` (67) | `QueryClient`: 6,821 px / 10.2 | v8068 (35), v2632 (26) | cells (2,5) 15, (15,3) 12 |
| synthetic-650 | functions in `src/f4/l1–l3.ts` (45–51 each) | 350–1,232 px each | h334 (42), v4598 (34) | cells (17,2) 6 |
| typeorm (holdout) | three declarations in `DataSource.ts` (25, 20, 16), `DeleteResult` (14) | `DataSource` member: 2,731 px / 9.3 | v4748 (113), h334 (52) | cell (6,1) 5 |

**Pattern:** the strongest blockers are large central class / interface cards with many member rows, in the root
file's own folder. Every relation of their neighbours has to pass them, which suggests:
- giving those cards a lane of free space (C3B), or
- placing their most related partners on the free side (C3C).

These are **hypotheses** for C3B to test, not conclusions.

## Interfaces for C3B (pure; no node moves inside)

| need | interface (`src/shared/obstacleRoute.ts`, `routeRefiner.ts`) |
|---|---|
| obstacles blocking each edge, by owner | `analyzeRoute(e, index).blockers` / `.hits` (kind, own, position) |
| per obstacle: edges blocked, extra length, extra corners | lab `c3a2-route.ts` `topBlockers` (the same computation can run on any box set) |
| congested channels | lab `congestedChannels` (runs per axis coordinate); `ChannelUse` |
| lane-separation failures | `nudgeSelected(...).outcomes` (`clearance`, `more crossings`, `longer`, `more corners`) |
| fallback concentration | `refineRoute(...).method === "fallback"` + `analyzeRoute().hits[0].at` |
| edges affected by moving a box | `affectedRoutes(routes, oldBox, newBox)` (corridors) |
| new collision risk of a moved box | `ObstacleIndex.query(newBox)` against other boxes; `analyzeRoute` of the affected edges |
| local re-route after a move | `RouteRefiner.next(newBoxes)` (carries unaffected candidates), or `routeBatch(ends, index, cfg)` |
| quality and cost before / after | `evaluateRoutes` (hits by kind, crossings with positions, length median / p95, bends), `cornerMetrics`, batch time |

**Suggested evaluation loop for C3B (not implemented)**
1. Propose a small move.
2. Make new boxes.
3. Run `routeBatch` on the affected edges, or on the state.
4. Compare `evaluateRoutes` and the crossings.
5. Keep the move only if the graph-level quality improves.

**The same guard lessons apply:** judge the whole graph, not one edge.
