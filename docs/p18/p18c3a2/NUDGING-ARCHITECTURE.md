# P18-C3A2 — Product channel nudging and the settle-then-swap refiner

## Where it runs

**Hidden setting:** `cogic.experimental.edgeRouting`, one of three values. Product default `canonical`.

| value | what is drawn |
|---|---|
| `canonical` | P18-C1 canonical routes (default, unchanged) |
| `hybrid` | P18-C3A: R3 candidates, no crossing guard, no nudging |
| `refined` | **P18-C3A2: R3 with simplification + G2 crossing-aware selection + validated nudging** |

**Order of work per displayed state** (`src/shared/routeRefiner.ts`, `src/shared/obstacleRoute.ts`):
1. **First usable view.** The renderers draw the canonical routes at once; the refiner only records the known edges.
2. **(A) Candidates.**
   - In idle slices (8 ms every 16 ms), each known edge is refined: reuse, detour, or bounded search, with
     simplification for `refined`.
   - Candidates are cached per edge and carried to the next state while the corridor signature is unchanged.
3. **(B) Selection** (`selectRoutes`): the crossing guard over **every known edge of the state**, in edge-id order.
4. **(C) Nudging** (`nudgeSelected`): over the selected routes whose choice is their refined candidate.
5. **One swap.**
   - The final routes replace the canonical ones in one change.
   - There is no progressive route change in between, so routes do not flicker during idle work.
6. **Later.** An edge first seen after the swap (a relation newly shown) is drawn canonical and triggers one new batch.

**Never during transitions.** The WebGL scene does not consult the refiner while a P17-F transition runs.

## Nudging (`nudgeChannels` + `nudgeSelected`)

**Channel**
- Orthogonal runs of different routes on the same coordinate (same y for horizontal, same x for vertical; 1 px
  rounding) with overlapping extents.
- Only interior runs: segment 2 to n−2 of the route's polyline. **The end stubs, the first and last segments, never
  move.**

**Lanes**
- Greedy: a run takes the lowest lane not used by an overlapping run of another route.
- Lane offsets are 0, +6, −6, +12, −12 … px (gap 6, at most 4 lanes per side).
- **Order is deterministic and independent of processing order:** runs are sorted by extent start, then **edge id**.

**Validation (per route, on the final rounded curve).** The nudged route is kept only if all of these hold; otherwise
the route keeps its un-nudged polyline, with the reason recorded:

| check | rule | failure reason recorded |
|---|---|---|
| obstacle hits | no more than before (own re-entry included) | `more obstacle hits` |
| clearance | no more interior segments within 4 px of an obstacle than before | `clearance` |
| crossings | no more crossings against the final routes than before | `more crossings` |
| length | ≤ +5 % | `longer` |
| corners | no more directional corners | `more corners` |

**Partial nudging is normal.** Where a channel has no room (clearance) or a lane would cross other routes, those routes
stay in place. There is no forced separation.

## What is never changed

- **Anchors and stubs:** first and last commands identical; checked on every lab run.
- Relation IDs, direction and kind; parallel / bidirectional dataflow lanes (inside the canonical end offsets);
  same-card brackets (never re-routed or nudged).
- **Arrow direction:** the last segment is the canonical stub.

**Not affected by focus.**
- Selection and lanes are computed over every edge known in the state, not over the drawn subset.
- Edge Focus and Multi-Focus show a subset of the same final routes. They cannot reorder lanes or change choices.

## Lane stability when relations are added or removed

- **Adding:** a relation that appears after the swap re-runs the batch. Only routes sharing a channel with it can move a
  lane. Elsewhere selection is unchanged unless the new edge crosses their candidates.
- **Removing:** routes stay until the state changes.
- **Full reassignment is not needed;** affected lanes can still shift by one or two lanes. **Not measured live** (see
  LIVE-VERIFICATION).

## Cache and invalidation (additions to P18-C3A)

| change | effect |
|---|---|
| a candidate's corridor sees an obstacle change | the candidate is dropped on `next()`, and the batch is recomputed |
| another edge's candidate changes | not detected per corridor. **Selection and nudging always re-run as one batch per state**, so lanes and crossing decisions are never stale across edges |
| renderer recovery | the refiner is owned by CanvasPane and survives; the new scene gets the final routes |
| semantic projection / level | a new state: new refiner (`next`), candidates carried by signature, one new batch |
| stale batch results | a batch is synchronous within one idle slice. A new state replaces the refiner object, so an old refiner's results are never drawn |

**Memory**
- One candidate per known edge: commands, hits, corridor.
- The final map, the decisions and nudge outcomes of the last batch.
- The obstacle index of the state.
- Bounded by the edges known in the state; released with the refiner.
