# P18-C3C — final routing decision and routing contract

## Decision

**Default: `canonical`, unchanged.** `refined` stays the hidden opt-in (`cogic.experimental.edgeRouting`) and is
**ready for the user's visual review**, not for default.

**Why not default yet:**
- refined still costs overlap and bends against canonical (LIVE-VERIFICATION.md);
- its gains are spatial (through-node edges, crossings) and are best judged by eye;
- the decision belongs to the user's review.

**Recommended next step:** a review session on the user's own projects in `refined` (`c3-launch.ps1`). Accept or reject
on what is seen. If accepted, flip the default in a separate, reviewable change.

**C3C changes to `refined`:**
1. resumable, allocation-light crossing work (Phase 1);
2. drawn header widths;
3. R4-A detour spread.

**`hybrid`** (C3A) is kept only for comparison.

## Routing contract (for P18-D / E / F / G)

Every later phase can rely on the following.

### Modes and selection

- `canonical`: the P18-C1 / P18-B route of every relation. **Default.** No refiner exists in this mode.
- `refined` = `ROUTING_CONFIG.refined`:
  - R1 detour (with the R4-A ring spread) / R2 orthogonal search on routes that pass an unrelated obstacle;
  - G2 crossing guard;
  - validated channel nudging;
  - simplification.
- The mode comes from the hidden setting `cogic.experimental.edgeRouting`, read live; a change creates a new refiner.

### What routing never changes

- Node positions, sizes, rows, headers and the layout, in any mode.
- Relation ids, kinds, directions, members, aggregation and badges.
- **Anchors.** Every route starts and ends at its P18-B anchor, with its stub and port lane. Refinement replaces only
  the interior between the stubs.
- Same-card brackets: the right of the card, with P18-B lanes.
- Trace, Runtime Debug, Edge Focus / Multi-Focus semantics, the Inspector.

### Determinism and stability

- A state's final routes are a pure function of:
  - the displayed boxes;
  - the member rows;
  - the drawn header widths;
  - the canonical routes of all known edges;
  - the config.

  Returning to a state gives the same routes.
- **Candidates are per edge.** A candidate depends only on that edge and the obstacles in its corridor (R4-A uses a
  hash of the edge id, not other routes). Selection and nudging run over **every known edge of the state** in edge-id
  order. Focus, hover and selection therefore cannot change any route.
- **One swap per state.** Canonical routes are drawn until the state's batch completes, then all final routes replace
  them in one renderer update.
  - An edge first seen mid-batch restarts the batch: canonical routes stay drawn, and there is still one swap.
  - An edge first seen after the swap triggers one more batch and one more swap.
- **Cache.** The next state keeps every candidate whose corridor signature (obstacles in its cells) did not change.
- **Transitions.** WebGL draws canonical routes during layout transitions and consults the refiner only at rest.

### Obstacle model (what "through a node" means)

- **Cards.** Code cards, their member rows (owned by the card), the group headers and collapsed group bodies.
- **Group headers:**
  - the drawn header: left 12 px, top 10 px inside the group, 52 px high;
  - width = the right edge the renderer reports (WebGL vnode header, React Flow DOM; equal within 0.03 px);
  - else the upper bound min(90 % of the group, 520 px).
- **A collapsed group** is one box.
- **Own obstacles.** An edge may cross its own end's card or group only on its stubs. A re-entry elsewhere counts.

### Performance contract

- The refiner works only in idle slices (8 ms budget every 16 ms) and never in a transition frame.
- Every unit of work is resumable. The worst units are listed in ROUTING-PERFORMANCE.md:
  - one candidate's refinement;
  - one segment's crossing work;
  - the swap frame.
- Live: no long task above 50 ms on the 9 benchmark graphs (LIVE-VERIFICATION.md).
- Memory: bounded by the state's edges (candidates, one crossing grid per batch); no growth across states beyond the
  carried cache.

### Interfaces

- `src/shared/routeRefiner.ts`:
  - `RouteRefiner` (`route`, `drain`, `next`, `stats`, `result`);
  - `ROUTING_CONFIG`, `routeObstaclesOf(boxes, rows, headerWidth?)`, `ROUTE_HEADER_LEFT`.
- `src/shared/obstacleRoute.ts`:
  - `refineRoute`, `routeBatch`, `selectAndNudgeSteps` (resumable), `CrossingGrid`;
  - `evaluateRoutes`, `analyzeRoute`, `affectedRoutes`;
  - lab-only options `lanes: "width"` and `border: true`.
- `webview-ui/src/routeRefinerStore.ts`:
  - the active refiner, `scheduleRouteDrain`;
  - `reportHeaderWidth` / `subscribeHeaderWidths`.
- **Debug:**
  - `canvasSnapshot().routing.stats`;
  - `__cogicWebglStats.swap`;
  - `__cogicWebglDebug.metrics()` / `routes()` / `geometry()`.

### Open items carried forward

See REPORT.md, "Unverified".
