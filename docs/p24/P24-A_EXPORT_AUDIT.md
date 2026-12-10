# P24-A Export Audit (§1, §2)

Status: investigation only. No product code changed. Base HEAD `7690803` (the prompt named `63d7888`; one report commit follows it).
Evidence labels: **[code]** read in the repository, **[doc]** recorded in a handoff/report, **[exp]** measured by a P24-A experiment, **[inferred]** reasoning not directly measured.

## 1. Structure of the current Export

| Layer | Where | What it does |
|---|---|---|
| Toolbar | `Topbar.tsx` (props `onExportJson/Jpg/Svg`, `exportFormat`) | dropdown, "Exporting …" status |
| Orchestration | `App.tsx` `exportGraphAsJson/Jpg/Svg`, `exportStatus` (`idle`/`exporting`/`done`) | duplicate requests blocked while `exporting`; calls `snapshotExporterRef` |
| Exporter | `CanvasPane.tsx` `exportFullGraphSnapshot`, registered via `onRegisterSnapshotExporter` | chooses path per renderer and format |
| WebGL JPG | `webglSnapshotRef` → `scene.exportJpeg(padding 96, background)` | bounds from `vnodes`, `RenderTexture`, `extract.canvas`, `toDataURL("image/jpeg", .94)` |
| SVG (both renderers) and React Flow JPG | temporary second React Flow tree `exportFlow` (hidden, `inert`, at left −100000) fed `graphDebuggerDisplayNodes` / `renderedEdges` | `html-to-image` `toSvg` (lazy chunk) with `includeStyleProperties` from `src/shared/exportStyles.ts`; JPG: `lib/snapshotJpeg.ts` `renderJpeg` (SVG → image → CPU canvas ≤ 16384 px → JPEG) |
| JSON | `App.tsx` `buildFlowExportPayload` | schema `codegraph.flow.v1` |
| Save | host `CodeGraphPanel.ts` `saveExportFile` (`showSaveDialog`, `workspace.fs.writeFile`); protocol `flowExportResult` | text or base64 over `postMessage`; browser fallback `downloadText/DataUrl` |

JSON content **[code]**: `schema`, `exportedAt`, `ui` {filter, depth, search, rootTarget, selection, inspector open/placement/width/height}, `activeFile`, `analysisMeta`, `graph` (raw `GraphPayload`).
Not in JSON: Semantic Zoom level, group expansion, layout, Graph Debugger / Architecture Health / Runtime results, provenance, source access policy. Nothing in the repo reads `codegraph.flow.v1` (producer only) **[code, grep]**.

## 2. Does the export reflect the screen?

| Aspect | WebGL JPG | SVG (both) | RF JPG | JSON |
|---|---|---|---|---|
| Semantic Zoom level | **No** – suspended (`setRenderAllForExport`, 4 frames) → Structure graph | **No** – same suspension | **No** | not recorded |
| Manual group expansion | yes (user state) | yes | yes | not recorded |
| Visible nodes/edges | whole graph, all edges forced exact | all (`onlyRenderVisibleElements` off) | all | raw payload, not the display set |
| Aggregate relations/badges | Structure aggregates, not level aggregates | same | same | no |
| Focus / highlight | paused (`isFocusPaused({exporting})`) | paused | paused | selection ids only |
| Theme | canvas background (G.2b) | same | same | no |
| Labels | – | `setLabelPlacementMode("global")`: different from on-screen placement | same | – |

## 3. Root cause analysis

### QA-007 export fidelity **[code + doc]**
1. `semanticSuspension = renderAllForExport ? "export" : …` makes Semantic Zoom return to the Structure projection for the duration of an export. The file therefore shows a different graph than the screen at Folder/File/Symbol/Detail. This is the primary cause. P23 WebGL CI: SVG size identical at all three levels and fewer on-screen titles than the screen.
2. `isFocusPaused({exporting})` drops focus/highlight/dimming from the output.
3. SVG label placement mode is switched to "global" for export, so label/badge positions differ from the screen.
4. The SVG path re-renders the graph in a second React Flow tree. It is a *re-render*, not a snapshot of the displayed state; any drift between the two trees appears as a fidelity bug. React Flow matched in P23 (no suspension difference there).
5. Aggregate anchors/badges follow the suspended level (consequence of 1).

### QA-013 export side effects (camera moves) **[code + inferred]**
- Suspension changes the node set, which triggers layout-change handling and the P17-E layout-anchor camera compensation; restoring triggers it again. The F2 experiment removed the suspension and the camera stayed put in local WebGL **[doc: F2-export-edits.md]**; this supports (but with one local run does not prove) the cause.
- `scene.exportJpeg` itself temporarily replaces `this.vp` and restores it in `finally`, so the JPG draw alone is camera-neutral **[code]**.
- The `exportFlow` tree is mounted outside the viewport; viewport transform restoration is in a `finally` (commit e17a7ea). It is not the camera.

### What export must not change (§2 list)
Camera, Layout Profile, layout coordinates, Semantic Zoom level/policy, group expansion, selection, Multi-Focus, Graph Debugger endpoints/observation, Architecture Health settings, Inspector state. Today the first six at least are indirectly changed (level, layout, camera) during export. Inspector open/close resizes follow the F1 world-centre policy and are a separate action from export. **Design consequence:** opening an Export Inspector is an Inspector-mode change (F1 rules apply); *running* an export must not trigger any of the above.
G1/G2/G5/G6 assertions stay unchanged and become the acceptance tests.

## 4. Existing optimizations (all preserved or reusable)

| Item | Evidence | Verdict |
|---|---|---|
| Lazy `html-to-image` chunk (13.8 KB) | P16 handoff | reusable |
| `exportStyles.ts` style filter (custom properties kept only if referenced) | P17 G.2b: SVG −85 % (9.9 → 1.45 MB; Hono 19.3 → 2.9 MB), peak renderer WS −170…610 MB | reusable as is for any DOM-based path |
| `snapshotJpeg.ts` CPU canvas, 16384 px limit, buffer release | P16-E: 28 MP needs ≈0.9–1.4 GB transient on 8 GB host | reusable for RF JPG |
| WebGL offscreen `RenderTexture` JPG, resolution clamp (≤ MAX_RENDERBUFFER/TEXTURE, ≤ 8 MP at 2×) | `scene.ts` | reusable; needs the "no level suspension" change only |
| Export-time exact routes, `finishTransition()` | `scene.ts` | reusable |
| Duplicate-request guard | App.tsx | reusable, extend to analysis revision |
| Memory guards in E2E (1,400/500 MiB) | handoffs | keep |

Known constraints: about 0.6 GB renderer memory retained after a large export (retention, not growth) **[doc P16]**; Hono React-Flow JPG 7,952 × 9,598 px needed ≈1.56 GB renderer WS **[doc P17 G.2b]**; no size threshold exists because no evidence-based limit was found.

## 5. F2 archive (`docs/p23/deferred/F2-export-edits.md`)
Contains three edits: (a) drop `"export"` from `semanticSuspension`; (b) `exporting: false` for focus pause; (c) WebGL JPG returns `snapshot(...)` without suspend/wait. Locally measured: SVG titles matched the screen, camera stayed. **Reusable as the minimum fix for the WebGL JPG path.** Not sufficient for SVG: the SVG path mounts a second React Flow tree that is fed `graphDebuggerDisplayNodes`, which with the suspension removed will contain the *current level's* nodes — plausible but **unverified** whether `exportFlow` renders level group headers/summaries identically to WebGL (React Flow has the View levels disabled; see P23 verification gap).

## 6. Classification

| Element | Class |
|---|---|
| `saveExportFile` host handler, protocol message | reusable (extend with base64 chunking only if evidence requires) |
| `exportStyles.ts`, `snapshotJpeg.ts`, lazy chunk | reusable |
| `scene.exportJpeg` | needs modification (accept a settled snapshot; remove suspension dependency) |
| `exportFullGraphSnapshot` suspension / focus pause / label-mode switch | **needs replacement** by a read-only snapshot contract |
| Temporary `exportFlow` React Flow tree for SVG | needs replacement for the vector path (foreignObject, memory); keep as JPG fallback for React Flow |
| `buildFlowExportPayload` | needs modification (schema v2, privacy, state) |
| Topbar dropdown | replaced by Export Inspector (non-removal until P24-B is approved) |
| Whole renderer | **not** replaced: no evidence it is needed |

## 7. Gaps and limits of this audit
- React Flow had no F6-specific real-screen verification (carried limitation).
- No GPU texture-limit measurement was run in P24-A beyond reading the code clamps.
- The camera-cause statement is based on code reading plus one archived local experiment, not a new controlled run.
