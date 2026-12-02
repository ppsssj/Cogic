# P18-C1 — Cache and invalidation specification

**Status:** §1 and §2 are implemented in C1. §3 is the contract for P18-C3 (not implemented: there is no
obstacle-aware router yet).

## 1. Route cache (WebGL scene, per drawn edge ID)

| | |
|---|---|
| **Holds** | `{ key, geometry: canonical commands + label point, commandCount, path: stroke mesh part, arrow?, arrowScale? }` |
| **Key** | `type | mode | s.x | s.y | s.pos | s.dy | s.exitX | t.x | t.y | t.pos | t.dy | t.exitX | lane | sameCardX` |
| **Hit** | the same key: route, mesh part and arrow are reused (`routesReused`) |
| **Size and eviction** | at most one entry per drawn edge. After every rebuild, entries of edges no longer drawn are deleted (`seenRoutes`). There is no LRU: the cache is exactly the drawn set. |
| **Release** | scene destroy, and renderer recovery (Retry WebGL builds a new scene; the old one is destroyed with its chunks: `EdgeMeshes.destroy`) |

**Invalidation:** each requested condition → how it reaches the key.

| condition | path to invalidation |
|---|---|
| source / target bounds change | the anchor point (from the box) changes, so `s` / `t` change |
| anchor or port change | `pos`, `dy`, `exitX` are in the key; the port index or count changes → `dy` changes |
| group bounds change | group anchors come from the group box and header, so `s` / `t` change. Member and card anchors do not depend on their group's bounds. |
| semantic projection change (level, aggregation, duplicate resolution) | new drawn edges (other IDs, handles or representatives): new keys; old IDs are evicted |
| collapse / expand | a projection change (above), and a transition (`mode`) |
| relation set or geometry settings change | new drawn edges or ids; the lane, the dataflow / control kind (`type`), and the brackets (`sameCardX`) are in the key |
| obstacles around the route | **not an input today** (routes do not avoid obstacles). See §3 for C3. |
| **non-geometric changes** (colour, highlight, focus / context alpha, selection, dash, animation, marker colour) | **not in the key**: they go to `EdgeChunk` style data only (`styleEquals`). No route and no tessellation work. |

## 2. Tessellation and mesh cache

**Index arrays:** shared per point count (`stripIndices`, a map of at most 4,096 sizes). They are immutable and reused
by every edge and frame.

**Per edge:** the stroke part (vertices, shared indices, bounds) is stored with its route, and so has the same lifetime
as the route.

**Chunks** (48 edges per GPU mesh, per z layer):

| state | when | work |
|---|---|---|
| **none** | the same part objects | nothing |
| **inPlace** | the same number of entries, and every entry keeps its vertex and index counts | vertices are written into the existing shape buffer, bounds are recomputed, and one `shape.update()` runs. Index values, slices and styles stay valid. |
| **rebuilt** | otherwise | new shape, style and index arrays, as before C1 |

- **In motion mode** an edge's vertex count is constant across frames, so a transition's chunks are mostly **inPlace**.
- **The exact frame at the end** rebuilds the chunks once.
- **Release:** chunks removed from a layer are destroyed (`disposed`). `EdgeMeshes.destroy()` removes all chunks and the
  shader.
- **Recovery:** context loss → React Flow fallback → the scene is destroyed. Retry builds a new scene.

## 3. Spatial invalidation (contract for P18-C3)

An obstacle-aware route depends on boxes **other than its ends**. C3 must:

1. **Record each route's corridor:** the bounding box of its polyline plus a clearance.
2. **Keep obstacle boxes** (cards, rows, headers) in the same uniform grid as `geometryMetrics.ts` (cell 128 px).
3. **On an obstacle move, add or remove:** query the grid with the old and new box, and invalidate every route whose
   corridor intersects either one, besides the routes whose ends moved.
4. **Batch per frame:** collect the invalid set, then route.
5. **Key extension:** an obstacle epoch per grid cell in the corridor (or the invalidation set above). The current key
   stays the end-point part.
6. **During transitions:** route at the transition's targets once, interpolate or re-route only invalid edges (see the
   transition comparison in REPORT.md). Never let an end leave its anchor.

**C2 (layout)** changes boxes only, so it invalidates through bounds (§1); it needs nothing new.
