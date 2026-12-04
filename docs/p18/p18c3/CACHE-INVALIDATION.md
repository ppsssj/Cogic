# P18-C3A — Spatial index and cache invalidation

This implements P18-C1 `CACHE-INVALIDATION-SPEC.md` §3 for hybrid routing. §1 / §2 (the P18-C1 route, tessellation
and chunk caches) are unchanged.

## Structures and lifetime

| structure | content | lifetime | bound |
|---|---|---|---|
| `ObstacleIndex` | obstacles of one displayed state in 128 px cells, plus a content hash per cell | one per refiner (= per displayed layout state); dropped with it | obstacles of the state: cards + rows + headers + collapsed groups |
| refiner cache | per drawn edge id: key (source, target, same-card, canonical key or commands), refined result (commands, method, hits before / after, blockers, corridor, signature) | carried to the next state only for entries whose corridor signature is unchanged; `retain` drops edges no longer drawn after every WebGL rebuild | at most one entry per drawn edge |
| queue | edges over the frame budget (canonical drawn meanwhile) | drained in 8 ms idle slices; cleared as entries are computed | at most one per drawn edge |
| WebGL route cache (P18-C1) | key = canonical key **+ refined serial**; mesh and arrow | as before (exactly the drawn set) | as before |

**Release:** the refiner is dropped when the mode goes back to `canonical` or the panel unmounts
(`setRouteRefiner(null)`). Renderer recovery builds a new scene; the scene unsubscribes from the store on destroy.

## When a refined route is recomputed

| change | how it is caught |
|---|---|
| source / target box or port moves | the canonical key / commands change → key mismatch |
| **a third obstacle moves, appears or disappears in the corridor** | `next()` compares the corridor's cell signature with the stored one → the entry is dropped → recomputed |
| an obstacle leaves, so a shorter route becomes possible | the corridor covers the canonical route as well as the result, so a removed obstacle on the canonical way changes the signature → recomputed. The result may return to R0. Unit-tested. |
| group resize, expand / collapse, semantic projection, level | new layout boxes → a new refiner via `next()`; unaffected corridors keep their entries |
| relation set change | new edge ids → new entries; `retain` drops the old ones |
| renderer recovery | new scene; the refiner (owned by CanvasPane) survives, so the new scene's first rebuild hits the cache |
| colour, hover, selection, Edge Focus, dash, animation | not inputs: no route work. Live: Edge Focus and Multi-Focus caused no refinement beyond the edges they newly show (STABILITY in LIVE-VERIFICATION) |
| transitions (P17-F) | no refinement during a transition: routes follow the canonical route of the moving ends. The final static frame refines, from the cache when it can. |

## Limits (stated, not hidden)

1. **Cell-level, not exact.**
   - The signature covers whole 128 px cells of the corridor's bounding box. A change anywhere in those cells
     invalidates the route, even if it would not have touched the path. That is conservative: extra work, never a stale
     route.
   - A large L-shaped detour has a large bounding box, so it is invalidated more often than necessary.
2. **Better routes outside the corridor are not searched for.** If a far-away obstacle disappears and opens a much
   shorter way outside both the canonical and refined corridor, the route keeps its current (valid) path until
   something in its corridor changes or the state changes.
3. **Level changes rarely carry entries over.**
   - Live demo-d2: Symbol ↔ File changes almost every box, so `kept` was 0.
   - Detail ↔ Symbol keeps the same boxes: all 37 kept.
4. **Ghost edges during transitions** are drawn canonical. A temporary pass through an obstacle mid-transition is
   possible and **not measured separately**: the C1 transition harness could not run (PERFORMANCE-RESULTS).
