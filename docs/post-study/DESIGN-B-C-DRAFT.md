# Post-study preparation: design drafts for B and C (no implementation)

Status: DRAFT from source reading only. Nothing here was run on screen; no E2E, rendering or benchmark was performed
(the lab PC has no detected monitor). Base: main 8e45a0d; v0.3.0 and the frozen VSIX are untouched.

## B. Density-aware Semantic Zoom

### Current structure (read from source)
- `src/shared/semanticZoom.ts`: LODs folder/file/symbol/detail; fixed hysteresis pairs folder 0.20/0.26, file 0.40/0.50
  (`SEMANTIC_ZOOM_THRESHOLDS`, marked provisional); `nextSemanticLod`, `framingStep/framingLevel` (Fit Graph picks a level by
  fit zoom), `createSemanticZoom` (state machine). Settings: `experimental.semanticZoom` (default on).
- Zoom is clamped 0.1-2.2 in both renderers (`CanvasPane.tsx` minZoom/maxZoom, `webgl/scene.ts` MIN_ZOOM/MAX_ZOOM; `getViewportForBounds` call at CanvasPane ~2970).
- ~89 references to the LOD in `CanvasPane.tsx`; also `App.tsx`, `FiltersBar.tsx`, `ArchitectureControls.tsx`, `PixiGraphCanvas.tsx`, `scene.ts`, `architectureViewState.ts`, `protocol.ts`, `CodeGraphPanel.ts`.
- Tests: `semanticZoom.test.ts`, `semanticZoomFraming.test.ts`, `edgeFocus.test.ts`, `architectureViewState.test.ts`.

### Design candidate
1. Keep the LOD set and auto switching. Replace the zoom-only decision with `decideLod(zoom, viewport, items)` in `semanticZoom.ts`, pure and unit-testable.
2. Density signal D = number of items of the current level whose screen rect intersects the viewport (visible units, not total). Candidate budget 30 (design start value, NOT confirmed; to be tuned against the 650-node fixture and Hono depth 2 after the study).
3. Readability signal: on-screen label px = nominal font x zoom (13 px name, 12 px folder/file today); minimum node width/label px as constants. Screen-space label scaling = clamp the label scale so its on-screen size stays >= the minimum while the node box keeps world size.
4. Rule: go coarser when D > budget or label px < minimum; go finer when D <= budget x hysteresis ratio and label px >= minimum x ratio. Enter/exit thresholds stay separate (hysteresis); add a minimum dwell (frames or ms) to stop flicker.
5. Per-level zoom range: each level gets [zMin, zMax]; the current zoom-in/zoom-out range is widened by deriving the switch zoom from the density rule instead of a constant. At the coarsest level with nothing left to merge (one folder visible), clamp further zoom-out (dynamic minZoom for both renderers).
6. Compatibility to keep: Alt zoom (bypass auto switch), manual level pin (decision skipped), Focus / Multi-Focus (scope units counted instead of all), Fit Graph (`framingLevel` must use the same decision with fit zoom), Inspector selection/source jump (selection survives a level change), camera anchor (P17-E), and one decision function shared by React Flow and WebGL so both renderers switch at the same state.

### Open points
Budget value, minimum label px, dwell time, whether D counts edges, behaviour with collapsed vs expanded files, and the cost of counting visible items on each viewport change (needs a spatial index or per-frame cap; unmeasured).

## C. Call-site preservation

### Current structure
- Analyzer `src/analyzer/analyze.ts`: `addEdge(kind, src, tgt, label, dedupeHint)` keys edges by `kind:src->tgt@@label@@hint` and returns the existing edge, so equal keys merge (L1989-2010). Dataflow edges pass `arg#<paramIndex>` as hint (L2442-2476); two calls that pass the same value into the same parameter produce one edge, losing which call site it came from. This is the COMP-S3 limit.
- Precedent: JSX use sites. `GraphEdge.jsx?: { sites: JsxSite[] }` (`protocol.ts` L185-211), filled at `analyze.ts` ~L3048-3050 (`buildJsxSite`), shown in `AggregatePanel.tsx` (`sitesOf`, "Use sites are listed per relation").

### Design candidate
- Add optional `sites?: Array<{ file; line; column }>` (1-based, like JsxSite) to `GraphEdge`, filled for calls/dataflow/constructs/updates when an equal key merges instead of when it is created. Edge count and ids stay unchanged (no layout impact); only edge size grows (sites list, cap per edge e.g. 50 + `siteCount`).
- Keep `jsx.sites` as is (richer, with props); either leave it or later make it a superset of `sites`.
- Deterministic order (file, line, column) so cache and exports stay stable.
- Data path to change: Analyzer -> `protocol.ts` types -> analysis cache serialization (version bump needed) -> `exportSnapshot.ts` / portable export (schema + provenance) -> `AggregatePanel`/`Inspector` (list sites, jump to source) -> tests.
- Kept separate from AH-LABEL-01 and Semantic Zoom: this changes Analyzer and GraphPayload.

### Impact / risks
Analysis cache keys and persisted caches, export schema versioning, payload size on large workspaces (PERF numbers for payload and cold generate must be re-measured after, not assumed), COMP-S3 comparison reproducibility (frozen results must not be re-run against changed output), analyzer tests (`analyzer.test.ts`, `analyzerCoverage.test.ts`), `exportSnapshot.test.ts`.

## Regression scope needed later (not run now)
AH-LABEL-01 on screen in both renderers (Architecture Health badge text/size/export SVG `data-kind`); B: all LOD transitions on 650-node fixture and Hono, Alt zoom, pin, Focus, Fit Graph, anchor, both renderers, pan/zoom performance (PERF-02 style); C: analyzer determinism, cache invalidation, export round trip, payload size/cold generate (PERF-01/03 style).
