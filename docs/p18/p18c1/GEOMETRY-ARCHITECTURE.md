# P18-C1 — Shared edge geometry: architecture

Baseline P18-B (`bbc9180`) → P18-C1 (`22e7193`). The existing modules are reused; there is no new geometry service
object. The canonical route is a value computed by one shared function, and every consumer reads it.

## Layers and owners

| layer | responsibility | code | shared? |
|---|---|---|---|
| 1. Logical relation and projection | analyzed relations → drawn edges (representatives, handles, aggregates with members, `resolvedFrom`, partition) | `src/shared/semanticProjection.ts`, `edgeAggregation.ts` | both renderers (unchanged in C1) |
| 2. Anchor and port resolution | which handle, port offset `dy`, member stub `exitX`, same-card lane: `toReactFlowEdges` (once per graph or state change) + the point of each handle (WebGL: `model.ts handleAnchor` from probed CSS; React Flow: DOM handle) | `CanvasPane.tsx toReactFlowEdges`, `edgeRoute.ts` (`portOffset`, `exitXFor`, `sameCardXFor`, `CLASS_HEADER_ANCHOR_Y`) | the logic is shared; points come from the same CSS |
| 3. Canonical route geometry | **one route per edge: numeric M / L / Q / C commands in world px**, plus the label point. Bezier = React Flow's `getBezierPath`; smooth-step = React Flow's `getSmoothStepPath`, both ported to numbers (parity 0 / 4,000 cases). Includes stubs, ports, brackets and lanes. | `edgeRoute.ts` `routeEdgeCommands` (`bezierCommands`, `smoothStepCommands`) | **the same function in WebGL, React Flow and export** |
| 4. Label and marker geometry | label point (from the route), aggregate badge and edge-label placement (WebGL `placeLabels` / declutter; React Flow label layer); arrowhead from the route's end and end tangent | `scene.ts` labels, `edgeMeshes.ts tessellateArrow`, React Flow `markerEnd` | the label point is shared; placement is renderer-side (P18-D) |
| 5. Renderer representation | WebGL: `tessellateEdge(cmds, mode)` → stroke mesh in chunked GPU buffers (`EdgeChunk`); React Flow: `commandsToPath(cmds)` → SVG `d`; SVG export: React Flow's DOM; WebGL JPG: the scene | `edgeMeshes.ts`, `routedEdge.ts`, `CanvasPane` export | renderer-specific |

## Data flow per frame (WebGL)

```text
setData / transition step
  → rebuildEdges():
      for each drawn edge:
        anchors   handleAnchor(s/t) + RouteEnd {dy, exitX}                 [anchor]
        route key = type | mode | ends | ports | exitX | lane | sameCardX
        hit  → reuse route (commands, mesh part)                            [routesReused]
        miss → routeEdgeCommands → tessellateEdge(cmds, mode)               [route, tessellate]
      style per edge (colour, width, dash, alpha, focus) — no geometry work [other]
      EdgeMeshes.update(entries): per chunk none | inPlace | rebuilt         [mesh]
      labels / badges
```

**Modes:**
- **`exact`** (at rest, including the last transition frame): adaptive subdivision to 0.2 px. This is the same geometry
  as before C1 (the bench shows the same vertex count, 846,284 for 1,266 edges).
- **`motion`** (while a transition runs): fixed subdivision, 12 segments per cubic and 6 per quadratic.
  - Every command end point is exact, so anchors, stubs, ports and arrow ends are exact in every frame.
  - The vertex count depends only on the command structure, so chunks update in place.

## What moved where (P18-B → C1)

| before | after |
|---|---|
| `routeEdge` returned an SVG string built from React Flow's path functions; WebGL parsed it back every frame | `routeEdgeCommands` returns numbers; WebGL tessellates them; React Flow and SVG get `commandsToPath` |
| React Flow's `getBezierPath` / `getSmoothStepPath` called by both renderers | `bezierCommands` / `smoothStepCommands` (exact ports); React Flow's functions are no longer used for edges |
| `tessellateEdge` allocated an array per vertex and an object per point; recursive with objects | flat `Float64Array` scratch, direct typed-array writes, shared index arrays per point count |
| a changed path rebuilt its whole chunk (new shape, style and index arrays) | the same topology is rewritten in place (one buffer upload; indices and styles kept) |
| route cache key `JSON.stringify([...])` | a template string (and the mode) |

## Preserved

- The P18-B anchors and projection; relation IDs, aggregate members, `resolvedFrom`.
- Dataflow lanes, arrowheads (the end tangent from the last command), dashes (in the shader, from `along`), the safe
  motion policy, focus / context alpha, selection and keyboard edges.
- Trace and Runtime Debug highlighting: by relation ID, with no geometry dependency.

## For P18-C2 / C3

- **`src/shared/geometryMetrics.ts measureGeometry`:** length, bends, obstacle intersections (own end boxes and rows
  excluded), crossings and overlap, with a spatial grid.
- **Live scene hooks:**
  - `__cogicWebglDebug.metrics()`: the metrics in world space, from the scene's own boxes and routes;
  - `__cogicWebglDebug.routes()`: the canonical commands per edge.
- **The 2 × 2 design** (layout × routing) can measure each cell with the same metrics on the same relation set.
