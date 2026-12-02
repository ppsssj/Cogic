# 01 — Edge architecture (v0.1.0, traced in the source)

Baseline `v0.1.0` = `fe7cc7d`. `main` has no commits after the tag. Line numbers refer to that commit.

## Pipeline

```text
Analyzer (src/analyzer/analyze.ts, depth.ts)
  → GraphPayload {nodes, edges}           relation IDs born here; never rewritten afterwards
  → filterGraph (CanvasPane.tsx:1489)      chips / search: drops nodes, keeps relation IDs
  → Semantic Projection (src/shared/semanticProjection.ts projectEdges:117)
       endpoint → drawn representative + handle ID; aggregation (edgeAggregation.ts)
  → Layout (src/shared/canvasLayout.ts computeCanvasLayout:265)   node boxes only; edges play no part
  → toReactFlowEdges (CanvasPane.tsx:1299) styles, lanes, aggregate data, focus class
  → Renderer
       WebGL:      scene.ts rebuildEdges:790 → handleAnchor (model.ts:233) → edgePath (webgl/edges.ts:19)
                   → parsePath / tessellateEdge (edgeMeshes.ts:120) → mesh; labels / badges (scene.ts ~915)
       React Flow: DOM handles (CanvasPane.tsx CodeNode:762) → getBezierPath / DataflowEdge (getSmoothStepPath)
  → Interaction: WebGL hitTest (scene.ts: badge | child | header | node | pane — no edge); keyboard layer (edges)
  → Export: WebGL JPG = scene geometry (scene.ts exportJpeg:1432); SVG (both renderers) and React Flow JPG =
            React Flow DOM via html-to-image (CanvasPane.tsx ~3883)
```

There is no routing stage. The path is React Flow's own path function between two handle points, used by both
renderers.

## Layers

| layer | files / symbols | input → output | relation ID | source / target |
|---|---|---|---|---|
| Analyzer | `analyze.ts` `visitDecls` (nodes: 1688–1870), `walk` (owner tracking: 2898–3010), `addReferenceEdgesForOwner` (2258), `resolve*Target` | TS Program → `GraphNode[]`, `GraphEdge[]` (`calls`, `constructs`, `dataflow`, `updates`, `references`) | created (`<kind>:<src>-><tgt>@@label@@arg#i`) | the **owner** at the call site: function / method / arrow field node, else the class (constructor, instance field initializers, C1), else the file (module code, getters, static fields) |
| Depth merge | `depth.ts` `mergeGraphPayload:44` | per-file payloads → one payload | kept (merge by ID) | cross-file ends are `external:<file>:<pos>` nodes; they **coexist** with the real `method:` / `class:` node of an analyzed file |
| Projection | `semanticProjection.ts` `projectEdges:117`, `projectNodes:308`, `checkEdgePartition:264` | graph + collapsed files / folders → `drawn` / `internal` / `excluded` | kept in `members[]`, `originalSource` / `originalTarget` | a member → its class (`parentIdByNodeId`) with `out-child-<id>` / `in-child-<id>`; a collapsed file / folder → group with `out/in-control` or `-dataflow`; module code → `out-module[-dataflow]` |
| Aggregation | `edgeAggregation.ts` `aggregateEdges:43` | `VisualEdge[]` → `DrawnEdge[]` | aggregate `id = "aggregate:" + key`; every member keeps its ID and real endpoints | key = kind, drawn ends, handles, and the label unless the edge is a collapsed bridge |
| Semantic Zoom | `semanticZoom.ts`, `levelGroupState`, `fileLevelCollapsedFiles` / `folderLevelCollapsedFolders` | level → collapsed sets → projection again | as above | levels change only the collapsed sets; Symbol and Detail draw the same edges |
| Edge Focus | `edgeFocus.ts` `computeFocusScope`, `visibleDrawnEdges`; `focusNeighborhood.ts` | focus nodes / edges → scope; CanvasPane marks `cgFocus--related` / `--context` | unchanged | WebGL: context edges at alpha 0.12 and no hit targets; React Flow: class names |
| Layout | `canvasLayout.ts` | graph + group state + profile → boxes | — | edges are not considered (no channels, no port order) |
| Anchor | `model.ts` `handleAnchor:233`; `edgeAnchors.ts` `groupAnchor`, `controlSpan`; CSS `.cgHandle*` (`CanvasPane.css:180–240`) | node box + handle ID → point and side | — | code card: `in-control` left, `out-control` right (a class: header span, `controlSpan`), `in/out-dataflow` top / bottom; member row: `in-child` 14 px left of the row, `out-child` 14 px right (= the card border); group: header row / side border |
| Path | `webgl/edges.ts` `edgePath:19`; React Flow `getBezierPath` / `DataflowEdge` (`CanvasPane.tsx:1107`) | two anchors + lane → SVG `d`, label point | — | control: Bezier; dataflow: smooth-step with lanes (WebGL: along the border; React Flow: always vertical, see 03) |
| Geometry | `pathGeometry.ts` (`parsePath`, `flatten`, `endAngle`, `dashSegments`); `edgeMeshes.ts` (`tessellateEdge`, `sampleEdge`, `tessellateArrow`) | `d` → polyline parts → GPU mesh | route cache keyed by edge ID with the endpoint key | — |
| Labels / badges | `scene.ts` label specs (~915–1000), `placeLabels:1037`, `declutter:1059`; React Flow `AggregateBadge`, `cgEdgeLabel` | path midpoint (`labelX/Y`) + offset | aggregate badge = drawn edge ID | badges hidden when over a group header or a larger badge; plain labels never moved or hidden |
| Hit testing | WebGL `hitTest` (scene.ts ~1597): badge > child row > header > node > pane | — | badge → aggregate | **no pointer hit on edges**; edges are reachable by the keyboard layer only (`scene.ts:1762`) |
| Transitions | `scene.ts` `setData:437`, `stepTransition`, frame loop (~1125) | per frame: nodes interpolated → **all edges re-anchored and re-routed** (route cache hits only when endpoints did not move) | ghost edges keep their IDs | `stats.transitions.rebuildMs` / `rebuildMaxMs` |
| Export | WebGL JPG: scene; SVG and React Flow JPG: React Flow DOM | — | — | two geometry sources for one view (see 03 R-10) |

## Shared and separate

**Shared by both renderers:**
- the projection, aggregation and focus scope;
- the handle semantics (IDs and sides);
- the CSS handle boxes: WebGL probes them, so a CSS change moves both renderers;
- the path functions (React Flow's).

**Separate:**
- tessellation and meshes (WebGL);
- label placement and declutter (WebGL); React Flow uses its label layer and stacks labels;
- hit testing;
- the dataflow lane shift: React Flow `DataflowEdge` shifts y on every side, WebGL shifts along the border (P17-G.1a).

## Traceability

Every analyzed relation ID ends up in exactly one of:
- a drawn edge's `members`;
- a group's `internal` list;
- `excluded`, with a reason (`missing-endpoint`, `self-loop`, `file-endpoint`, `hidden-member-endpoint`).

`checkEdgePartition` asserts this.

**What is lost visually:**
- excluded relations (see 02 B1);
- the member identity of an end, which survives only in the handle ID: no edge object exposes `memberId` to the
  renderer.
