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

---

## B1 contract (added when implementing B)

Findings from reading the state machine (`createSemanticZoom`):
- Every level decision goes through `nextSemanticLod(current, zoom, thresholds)` (5 call sites inside the machine: `track`, `setSelectionLocked`, `resetLodHolds`, `setEnabled`, `setMode`) plus `followZoom` (the "never against the zoom direction" guard, which also makes a pan, i.e. an unchanged zoom, a no-op). Holds (geometric/Alt zoom, framing, selection lock, manual mode) wrap that call and stay untouched.
- Both renderers report only zoom to the machine (`updateZoom`); the only renderer-side inputs for density are the current layout boxes (`layoutBoxesRef`) and the camera. Fit Graph decides its level from `framingLevel(fitZoomAt, thresholds)` using real per-level layouts.
- Zoom limits 0.1-2.2 are constants in React Flow props (`minZoom`/`maxZoom`) and `webgl/scene.ts` (`MIN_ZOOM`).

Contract:
1. New pure module `src/shared/semanticDensity.ts` (no DOM): `nextDensityLod`, `framingLevelDensity`, `zoomOutLimit`, `labelScale`, `fitLabelText`. All numbers are `DensityParams` (budget 30 is an adjustable starting value, not a tuned optimum).
2. Machine option `setDecision(fn | null)`: when set, it replaces `nextSemanticLod` in all five sites and in `followZoom`; null restores the fixed thresholds. Holds, direction guard and pan no-op are unchanged.
3. Setting `cogic.experimental.semanticZoomPolicy` = `"fixed"` (default, today's behaviour) | `"density"`. The default is NOT changed pending author approval.
4. Density input = fraction of the drawn level's layout boxes that intersect the viewport; units visible at level L are estimated as `total[L] x fraction` (totals from the graph: folders, files, symbols). Going finer needs the TARGET level's predicted count <= budget x 0.8 and its label readable x 1.1; going coarser needs the current count > budget x 1.2, or label unreadable, or zoom below the level's rail. Density never coarsens at zoom >= 0.9 (a user zoomed in keeps symbols).
5. Per-level zoom rails (min/max) bound each level so the in-level range is wide; symbol <-> detail stays label-pixel based (about 1.4 / 1.6 as before).
6. Zoom-out limit only while the folder level is applied: 0.75 x the zoom that fits the folder layout (never prevents Fit Graph).
7. Label scale: on-screen name size is held at >= the minimum by scaling up to a cap, never beyond what fits in the node's box; text that still does not fit is shortened with an ellipsis.

---

## B6 additions (density policy, after review of efb90ac)

1. **Symbol and Detail names are scaled too.** WebGL: code-card names and class member-row names (`drawScaledName`, fitted to the width and to the title+caption height, ellipsis if still too long); React Flow: CSS scale on `.cgNodeTitle` / `.cgChildTitle`, clipped inside the line. Caps per level are `DensityParams.scaleCap` (folder 3, file 3, symbol 2, detail 2).
2. **Name versus secondary line.** The name scales; the secondary line (Symbol caption, Detail signature) never does. It is left out when the name is scaled (its room goes to the name) or when its on-screen size (`secondaryNominalPx` 11 x zoom) is under `secondaryMinPx` (5). Entering Detail is decided on the signature size (`detailEnterPx`/`detailExitPx`), not on the name.
3. **7 px stays a parameter** (`scaleTargetPx`), like the budget 30, `secondaryMinPx`, caps and rails. None of them is tuned.
4. **Readability after scaling.** Staying in a level and entering a finer one use `achievedLabelPx` = the name size after scaling (raised toward the target, by at most the cap), so Symbol now holds down to about zoom 0.25 (rail) instead of 0.5. The drawing may scale less than the cap when a name is wide for its card; the decision cannot know each name, so it assumes a typical name. This is the main untested assumption.
5. **In-view counts, without a new layout.** `estimateVisible` makes one pass over the drawn layout boxes (their `kind`/`parent` identify units: a box with no child box is a unit of the drawn level) and the per-graph `DensityIndex` (symbols per file, files/symbols per folder). A collapsed file or folder brings its content counts, a card its file, a file its folder. The earlier "visible fraction x totals" estimate is gone. Remaining limits: any overlap with the viewport counts as in view (overestimate at the edges); a collapsed box's content is counted whole although part of it would be out of view once opened; nothing outside the drawn layout is seen; sparse or very uneven graphs are the case to check on screen. The cost is one pass over the boxes per zoom change; a pan skips the decision (`followZoom`).
6. **Forced change versus density.** Found by reading: Folder's rail maximum (0.5) forces File, File's density rule (more than budget x 1.2 files in view) sent it back, and the result depended on the loop count. Fix: density does not leave a level whose coarser neighbour's rail maximum is below the zoom; the decision walks each state once and, if rules ever disagreed, returns the coarser state of the cycle; `validDensityParams` checks rail overlap; tests cover idempotence on random inputs and a monotone in/out sweep.
7. **Zoom-out at any level.** Zoom-out stops (about 0.75 x the fit zoom of the drawn layout, never above it) when no coarser level has fewer units: the Folder level, one file or folder, or a Symbol view with one symbol per file. Otherwise zoom-out stays free so the coarser level can merge units.
8. fixed policy untouched: `semanticZoom.ts` does not import the density module; the machine only gained `setDecision` and a pan early-return that is equivalent for fixed thresholds.
