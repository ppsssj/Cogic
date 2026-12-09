# P23-QA — Product quality audit (cumulative report)

Base HEAD f2ee553, branch `feat/p22-unified-graph-debugger`, PR #115. No product code was changed.
Environment: VS Code Extension Development Host, WebGL renderer, maximised 1920x1032, DPR 1, real input via Playwright CDP,
`COGIC_E2E_OBSERVABILITY=1`. Workspace: `docs/demo-workspace` copy (checkout.ts, Depth "1 · direct"). Free RAM during the
run was about 1 GB, so only light probes were run. Tools: `docs/p23/qa-tools/qa1-3.mjs` (they rely on the P23-C capture
helpers in `docs/p23/capture-tools/`). Evidence: `docs/p23/qa-evidence/*.jpg`.

**This is a partial audit.** Sections marked NOT AUDITED were not run and must not be read as passing.

## Confirmed defects

### QA-001 — Generate leaves the graph off-canvas (known issue 1) — High, release-blocking
- Env: WebGL, checkout.ts, Depth 1, canvas 1327x846.
- Repro: stage the panel, press Generate, wait 3 s and again 9 s.
- Expected: the graph framed in the canvas. Actual: viewport stays `{x:-1096,y:442,zoom:0.52}`; the 35-node Symbol-level
  graph has bbox centre 776 px left and 642 px below the canvas centre, so nearly all of it is outside the canvas
  (`qa-evidence/after-generate.jpg`). It does not self-correct with time.
- Code: `webview-ui/src/webgl/PixiGraphCanvas.tsx` (first-data `onInit` / `fitView` branch, ~L165-172) and
  `CanvasPane.tsx` `onInit` (~L5582, `ENABLE_AUTO_VIEWPORT_EFFECTS`).
- Cause (candidate): the first frame is framed against, or before, a layout that Semantic Zoom then replaces (35 Symbol nodes become 20
  File nodes in the same moment), or the framing runs before the canvas has its final size.
- Impact: first impression is an empty-looking canvas. Fix direction: frame after the first level/layout settle, then once more.

### QA-002 — First Fit Graph does not centre; second does (known issue 2) — High, release-blocking
- Repro: Generate, Fit Graph once (vp `{-187,198,0.396}`, bbox centre 287 px left / 114 px below), Fit Graph again
  (offset 0,0, zoom 0.416). Same after waiting 9 s before the first Fit. Evidence `fit1.jpg`, `fit2.jpg`.
- Cause (candidate): `Scene.fitView` (`webgl/scene.ts` ~L1561) measures the current `vnodes`; the new zoom flips Auto level (Symbol→File),
  the node set and bounds change, and nothing re-fits. The second press works because the level is already File.
- Fix direction: re-run fit when the level changes within the fit transition, or fit against the target level's layout.

### QA-003 — Architecture Health open/close does not re-frame the camera (known issue 3) — Medium
- Opening the panel narrows the canvas 1327→989 px; the camera is not adjusted (bbox 118 px left of centre; after Fit, 0).
  The panel stays open at the end of the rapid toggle test (see QA-V1).
- Combined with QA-002 the graph appears low/off-centre after entering Architecture Health.

### QA-004 — Narrow Cogic panel (535 px): layout degrades — Medium
- Repro: drag the editor sash so Cogic is about 535 px. Architecture Health docks at the bottom and takes 280 px of 950; the
  view bar wraps to three rows; the graph is clipped on the right and not re-framed (`narrow.jpg`).
- Toolbar buttons all remain on screen (programmatic check), so reachability is fine. The loss is canvas area and camera.

### QA-005 — Inspector pushes targets out of the canvas (known issue 4) — Medium
- Observed during P23-C capture (not re-measured now): opening the Inspector narrows the canvas, the selected class's member row (`priceCart()`) fell
  below the visible area; capture scripts had to pan by hand. Same root as QA-003 (no re-frame on canvas resize).

### QA-006 — Diagnostics count chip crowds the group title (known issue 5) — Low
- invoice.ts with two type errors: the "2" chip (top-left of the canvas) sits directly against the `invoice.ts` group title
  at 779,224 when zoomed to the file group (P23-C `diagnostics-p23.png`). Chip is at a fixed screen position, title moves with zoom.

## Pass 2 findings (HEAD fdca57e, isolated host per feature group)

### QA-007 — JPG/SVG export does not match the screen — High (pending a product decision on intent)
- Repro: WebGL renderer, Detail level, all 35 nodes visible, Fit. Download → JPG snapshot / SVG snapshot (VS Code simple dialog enabled) → files saved.
- Expected: the exported image shows what is on screen. Actual: the JPG (2870x2788) shows a different, coarser view: folders collapsed
  ("1 files hidden"), only checkout.ts expanded, aggregate edges "calls x3 / dataflow x5". The SVG is a `foreignObject` embedding the
  React Flow DOM (`class="react-flow"`), 1.7 MB, no vector text/paths (`<text>` 0), so it is not a real vector export and
  depends on the HTML renderer. Evidence `export-jpg.jpg`. JSON export (schema 17, graph + ui + analysisMeta) is plausible but was not diffed.
- Code: `webview-ui/src/App.tsx` `exportSnapshot` (~L2362-2435), `CodeGraphPanel.saveExportFile` (L1684). Cause candidate: export
  serialises the React Flow tree built from `nodes/edges` (collapsed-by-default state), not the Pixi scene or the current semantic level.
- Export did not change viewport or selection (passes). README says "Export the graph as JSON, SVG or JPG" without saying it is not WYSIWYG.

### QA-008 — Pick mode survives mode switches — Low/Medium
- Static: Pick End active (with "This symbol cannot be used as END") → Compare → Runtime → Static: still "Cancel End pick".
  Esc cancels (works). Evidence `qa7-tabs.jpg`. Expected: leaving Static ends the pick mode.

### QA-009 — Narrow sidebar view + Inspector "Left": panel clipped off the left edge — Medium
- Repro: Cogic in the sidebar (about 340 px wide; I reached it by choosing "Left sidebar" in the Inspector settings), Inspector Left.
  The Inspector is 360 px wide inside a 280 px canvas, placed at x=-66, with horizontal scroll; labels read "TIONS, AND ANALYSIS", "ode", "Position". Evidence `qa8-Left.jpg`.
- Cause candidate: min width 260/360 clamp (`App.tsx` `clampInspectorWidth`, `Inspector` left placement) is larger than the webview.
- Side effect on my scratch profile only: the Cogic location setting was switched to the sidebar during the probe.

### QA-010 — Search does not navigate — Low (UX)
- Typing "price" highlights `priceCart()` (amber), Enter changes nothing, viewport unchanged, no selection (`qa5-search-enter.jpg`). Expected by many users: Enter focuses the first match.

### QA-011 — Start and End can be the same symbol — Low
- Static: End candidates include the Start itself; END=START is accepted and "Explore paths" then shows no explanation. Also Start moved to the current End leaves START=END.
  Reverse (no path) is handled well: "This symbol cannot be used as END in the current GraphPayload".

### Passed in pass 2
- Hit-test: for all leaf code cards at Detail level, `hitAt(centre)` returned the card (0 misses). Group bodies are not hit-testable by centre (pane); not judged a defect.
- Group containment after rapid level switching, chip toggling, search and Re-layout: 0 overhanging painted bodies in 5 checkpoints (`bodies()`), no console/page errors.
- Regenerate keeps endpoints; Compare shows "Comparison unavailable..." text when no matching run; Runtime shows "Debug session: inactive".
- Export dialog flow works for JSON/SVG/JPG; no console errors.

### Media review (README GIFs, sampled every 2 s as 4x4 sheets; GIFs not played at full rate)
- M-1 `cogic-demo-p23.gif`: opens with the QA-001 state (graph low and left, mostly out of canvas) before the loading card; the Folder-level pass and the final frames
  leave the graph cut at the right/bottom edge (sheet 2, last frames). The overview is not recovered at the end. Evidence `sheet-cogic-demo-p23_*.jpg`.
- M-2 `architecture-health.gif`: the graph sits top-left and moves between steps; the bottom row of cards is cut by the canvas bottom in several steps (QA-003 on display).
- M-3 `graph-debugger-runtime.gif`: text in the debugger panel is small at README width; the Runtime Frame variables could not be judged at this sampling. Not verified.
- Description-versus-footage: README captions were rewritten in P23-C to match; not re-compared frame by frame.

## Observations that passed (limited scope)
- Light theme (Light Modern): toolbar, Architecture Health panel and export menu are readable; graph background follows the theme (`light-arch.jpg`, `light-export.jpg`).
- No console errors or page errors in any of the probes above.
- Export menu lists JSON, SVG and JPG; the files themselves were not opened (see gaps).
- Fan-in/Fan-out etc. render; the Inspector overview ("11 units, 10 directed pairs, 0 in cycles") matches the file-level graph.

## Verification gaps / possible issues
- QA-V1: rapid input storm (25 wheel events, level buttons, Fit, Architecture x2, Generate, Fit) left the viewport unchanged and Architecture Health open.
  Either the inputs were dropped or the geometry readout is stale; not resolved. Treat as a possible input-loss/state issue.
- QA-V2: the "known issue 6" (variable clipping in a narrow Runtime Frame panel) was NOT re-verified in this pass.

## NOT AUDITED after pass 2 (no result is claimed)
- Source edit → re-analysis, other Depth/Root values, a large open-source project (needs a heavier host / GitHub Actions; not started).
- Edge anchors, aggregate-edge hover/selection and edge hit areas (only node hit-test done).
- Semantic Zoom interruption by real wheel input over time, manual group expansion preservation, Multi-Focus add/remove.
- Graph Debugger Runtime error/cancel paths, mode switching during a live DAP session, Runtime Frame variable clipping (QA-V2), Follow Execution edge cases.
- Architecture Health Cycles with a real cycle, Folder/Symbol units, Value/Type policies.
- Inspector long names/signatures, resize drag, Bottom placement visual check, keyboard operation, tooltips, error/empty states.
- React Flow renderer comparison, Fallback / Retry WebGL.
- QA-V1 (input storm) remained inconclusive; the pass-2 interaction tests (rapid levels, search, Re-layout) did not reproduce lost input.
- README GIFs: full-rate playback not done; sampled 2 s sheets only for the main demo, Runtime and Architecture GIFs (Static, Compare, Semantic Zoom, Multi-Focus not re-sampled).
Blocking reason for the heavy items: about 1 GB free RAM on the audit machine; they need isolated hosts or CI.

## Release-blocking vs optional (provisional)
Must fix before release: QA-001, QA-002, and a decision on QA-007. Should fix: QA-003, QA-005, QA-004. Optional: QA-006, QA-008, QA-010, QA-011. QA-009 is Medium.
The audit is not complete; the NOT AUDITED list above needs its own passes.
