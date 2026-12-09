# P23-QA — Product quality audit (cumulative report)

Base HEAD f2ee553, branch `feat/p22-unified-graph-debugger`, PR #115. No product code was changed.
Environment: VS Code Extension Development Host, WebGL renderer, maximised 1920x1032, DPR 1, real input via Playwright CDP,
`COGIC_E2E_OBSERVABILITY=1`. Workspace: `docs/demo-workspace` copy (checkout.ts, Depth "1 · direct"). Free RAM during the
run was about 1 GB, so only light probes were run. Tools: `docs/p23/qa-tools/qa1-3.mjs` (they rely on the P23-C capture
helpers in `docs/p23/capture-tools/`). Evidence: `docs/p23/qa-evidence/*.jpg`.

Status: pass 3 closed (see "Coverage matrix" at the end). Items marked UNVERIFIED were not run and must not be read as passing. Older pass-1/2 notes below are kept as the first-found record; where the Pass 3 section differs (QA-V1, QA-007), Pass 3 is current.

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
  The panel stays open at the end of the rapid toggle test (see QA-V1: later explained as a harness artefact).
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
- (superseded by Pass 3: not reproduced) QA-V1: rapid input storm (25 wheel events, level buttons, Fit, Architecture x2, Generate, Fit) left the viewport unchanged and Architecture Health open.
  Either the inputs were dropped or the geometry readout is stale; not resolved. Treat as a possible input-loss/state issue.
- QA-V2: the "known issue 6" (variable clipping in a narrow Runtime Frame panel) was NOT re-verified in this pass.

## Pass 3 — remote verification (CI, Linux + xvfb + swiftshader, real VS Code Electron)

Product decisions received: QA-007 is a release blocker (export must be a whole-graph snapshot that reflects the current Semantic Zoom level,
group expansion, visible nodes/edges, theme and highlight; camera and user state preserved; no rewrite to pure-vector SVG now; foreignObject
compatibility is evaluated separately). QA-008: clear active pick state on mode switch, keep endpoints. QA-011: same endpoint is not forbidden; review
Static vs Runtime meaning and the result text.

Evidence (all at the SHAs below; harness `e2e/p23qa/run.mjs`, workflow `.github/workflows/p23-qa.yml`, `renderer` input):
- eac2615: P20-G Remote Validation run 48251993567 — 481 unit/integration tests passing; static call-path exploration with Inspector/canvas
  synchronisation `ok:true` in WebGL and in React Flow, with renderer parity evidence. P22 DAP Canvas run 48251999090 — actual DAP to Canvas `ok:true`.
  P22-D.2 Runtime Observation run 48252004641 — 19 passing, including "observes Start to End, preserves user breakpoints, and cleans up
  cancellation/incomplete runs", stale/other-session reply invalidation and "accepts an error only for its current request and debug session".
- 1c5de4a / 1512747: P23-QA runs 48252128692, 48253071559 (WebGL), 48253083829 and 48253718928 (React Flow). Fixture `e2e/aggregate-inspector/fixture`
  (3 nodes at Depth 1, 11 at Depth 2, 37 at Symbol level with externals). 0 console errors in all runs.

### QA-012 — Generate after a Depth change leaves the camera off-canvas (CI) — High (same family as QA-001/002)
- A1–A3 (Generate, Fit, Fit) PASS on the 3-node fixture, so QA-001/002 depend on graph size; B2b FAIL: Depth 2 → Generate gives 11 nodes with the graph
  centre 230 px left and 442 px below the canvas centre, `inside:false`, in both CI runs (deterministic). Confirms QA-001 on a second environment and
  shows the trigger is "node count grows / level changes after Generate", not only the first Generate.

### QA-013 — Export can move the camera (WebGL) — Medium/High, intermittent
- G2 "camera preserved across JSON+SVG export": run 48252128692 folder PASS, file PASS, symbol only float noise; run 48253071559 folder FAIL
  (x 27.6→269.4, y 174.8→13.3) and symbol FAIL (y 44.1→-381.1). The camera is unchanged in React Flow (PASS 3/3). Product decision: camera must not change.
  Cause candidate: the snapshot path temporarily fits/zooms the scene (see `exportSnapshot`, App.tsx ~L2362-2435) and restores late or not at all.

### QA-007 refined (CI, deterministic)
- At Folder, File and Symbol levels of the same graph the SVG has identical length (977,209 bytes) and contains 5 of 5, 5 of 11 and 7 of 37 on-screen titles,
  i.e. it does not follow the Semantic Zoom level or the expansion state; all SVGs are a `foreignObject` of the React Flow DOM. JSON export holds the graph (36 nodes), `ui` (filter, depth, selection, inspector) and
  `analysisMeta`; it does not record the Semantic Zoom level or expansion (not verified field by field). React Flow renderer: the export contains the on-screen cards (5/6, the miss is a card label string), camera preserved;
  note that React Flow disables the View level buttons (Semantic Zoom is WebGL-only), so no level mismatch can arise there.
- Required fix direction (decision above): build the snapshot from the same graph state as the visible scene (current level, expansion, filter, highlight, theme),
  render it off-screen without touching the camera, then assert in a regression test that exported titles equal the on-screen titles at each level.

### QA-V1 — input loss: not reproduced
- With the pointer actually over the canvas, 25 wheel events change the zoom (0.325 → 0.214), rapid level/Fit/Architecture toggles end with a consistent state
  (Architecture panel closed after two toggles, fit centred). The earlier local observation is explained by the wheel being sent while the pointer was outside the canvas. Closed as not a product defect.

### Other CI results
- Anchors: 13 routes, every start/end within 6 px of its source/target card (0 far). Edge hit-test: no route midpoint lay outside the cards on the small fixture, so edge hit areas stay UNVERIFIED (see below).
- Architecture Health: Fan-in, Fan-out, Cycles and Instability all render (text length 864–2303 chars); All/Value/Type policies produce different panels; switching Symbol/File/Folder units is error-free. Numeric correctness against an independent count was not performed in this pass (covered by existing unit tests in the 481).
- Inspector: no clipped element and no horizontal scroll with a selected symbol at the default placement (F1). Key "I" did not toggle the Inspector in the harness (F2 OBS; the key may need webview focus) — unresolved.
- Source edit → Generate shows the new function (B1 PASS); Depth 0→2 grows the graph (B2 PASS).

### Media: automated full-frame analysis of all 7 GIFs (every frame, not sampled)
Per GIF (frames, duration, longest still, duplicate frames, largest inter-frame change on a 0–255 scale): main demo 950 / 39.6 s / 3.1 s / 134 / 4.3;
Semantic Zoom 238 / 9.9 s / 3.1 s / 97 / 1.8; Multi-Focus 125 / 5.2 s / 1.0 s / 18 / 2.4; Static 451 / 18.8 s / 2.7 s / 203 / 2.7; Runtime 917 / 38.2 s / 3.8 s / 261 / 5.5;
Compare 288 / 12.0 s / **5.2 s** / 180 / 2.0; Architecture 773 / 32.2 s / 4.2 s / 329 / 7.4. No camera jump above that scale; the largest changes (Architecture at 4.0 s and 14.2 s,
Runtime at 5.5 s, main demo at 12.9/22.7 s) were viewed as frame pairs: they are Auto level changes in Architecture Health (graph re-laid out and moved), a Runtime panel update and source-tab switches.
This is not a human real-time viewing; items judged on the viewed frames: M-1, M-2 (above), plus the Compare GIF holds one frame for 5.2 s (long, Low). M-3 (Runtime Frame variable clipping) still not judged.

## Coverage matrix (final state of this audit)

| Area | Status |
|---|---|
| A Generation / layout | Camera: FAIL (QA-001/002/012). Source edit + Depth: PASS. Containment: PASS (P23-C.2 + local checks). Large open-source project: NOT RUN (needs a big fixture; the P20-G/650-node CI exists but only measures performance, no layout assertions) |
| B Camera | FAIL (QA-001/002/003/005/012/013). Follow Execution / Return: verified only in the P23-C recording |
| C Nodes / edges | Anchors PASS (13 routes). Node hit-test PASS (local). Edge hit areas, aggregate-edge hover: UNVERIFIED (no suitable midpoints on the fixture; requires a graph with free route segments) |
| D Semantic Zoom / Multi-Focus | Rapid level changes + search + Re-layout: no containment or console issues (local). Multi-Focus add/remove and manual expansion during zoom: UNVERIFIED |
| E Graph Debugger | Static endpoints: QA-008/011. Real DAP, cancel, user-breakpoint preservation, stale-reply protection: PASS via CI evidence above. Mode switch during a live session and Runtime Frame variable clipping: UNVERIFIED (no live-session UI harness) |
| F Architecture Health | Metrics/policies/units: render, no error. Numeric accuracy: unit tests only |
| G Inspector / Diagnostics | Default placement no clipping (CI). QA-009 narrow Left clipping (local). Chip overlap QA-006. Long-string and Runtime variables: UNVERIFIED for long names |
| H Toolbar / design | Light and Dark readable (local). Keyboard: QA-V3 below. Narrow: QA-004 |
| I Export / renderer | QA-007/013 FAIL. JSON PASS. React Flow export PASS. WebGL fallback / Retry WebGL: only unit tests ("renderer switch keeps the level...", fallback tests in the 481); no live context-loss run |
| J Combined flows | Local combined runs and CI sequences: no console errors, no input loss. Memory/resource growth over repetition: existing P21-A.3 soak workflow not re-run (blocked by cost, last run is old) |

QA-V2 (Runtime Frame variable clipping in a narrow panel): UNVERIFIED. QA-V3: key "I" Inspector toggle not confirmed in the harness.

## Release classification (final)

Release blockers (must fix): **QA-001, QA-002, QA-012** (camera after Generate/Fit/Depth change), **QA-007** (export is not the visible graph), **QA-013** (export moves the camera).
Should fix before release: QA-003, QA-005 (no re-frame after canvas resize), QA-004, QA-009 (narrow layouts), QA-008 (clear pick state on mode switch).
Optional: QA-006, QA-010, QA-011 (explain a zero-length path; Static/Runtime meaning), M-1/M-2 media regression after QA-001/002 are fixed (the README GIFs must be re-recorded then, per the separate step), Compare GIF stills.
Residual risk: edge hit areas, Multi-Focus add/remove, large real project layout, live-session mode switching, variable clipping, WebGL context-loss fallback in a live session, long-session resource growth.

## P23-QA-F — Defect resolution status (supersedes earlier per-pass status lines)

Scope change (product decision): **Export (F2) is out of this task.** QA-007 and QA-013 are **Deferred to P24 and remain release-blocking**. The F2 edits made during this task were reverted from the product and archived in `docs/p23/deferred/F2-export-edits.md`. Harness cases G1/G2/G5/G6 keep reporting FAIL; strict mode lists them separately (`deferred export failures`) and they do not decide the gate for other fixes. No assertion was removed or relaxed.

| ID | Status | Root cause → fix | Evidence | Residual risk |
|---|---|---|---|---|
| QA-001/002/012 | Fixed (F1, 5b18e50) | Fit zoom flipped the Auto level and replaced the layout; anchor compensation skipped on graph changes, so nothing reframed. `frameGraph` records the framing and re-fits (≤2) when the level changes, unless the user moved the camera. | CI (WebGL, strict) at the fix commit: B2b PASS on the 11-node graph (dx 0, dy 0; before: dy 177 px outside). A real second cause: `fitView` measured the displayed in-between boxes during a layout transition; it now frames the target layout. A1–A3 PASS | Auto-level hysteresis oscillation bounded by the 2-pass limit |
| QA-003/005 | Fixed (F1, 7ae3893) | The resize effect was attached only at first mount, when the canvas element did not exist yet, so it never ran. Now keyed on graph presence; world centre at canvas centre is preserved, zoom/layout untouched, Layout Profile untouched (only Re-layout changes it). | R1–R7 PASS locally and in CI (WebGL strict gating 0); React Flow strict run recorded in the PR comment | Runtime-Follow + Inspector-resize composite not covered; resize-during-transition covered only by R6 |
| QA-004/009 | Fixed (F3) | Side placements fell back to bottom when the container is narrower than 260+280 px; Inspector width clamps to available space. | tsc + local build; narrow-sidebar visual check still to do | Needs a real narrow-sidebar capture |
| QA-006 | Fixed (F3) | Diagnostics summary moved to the top row beside the zoom controls so it no longer covers group titles. | CSS change; visual check pending | — |
| QA-V2 | Not reproduced | Runtime variable clipping not reproduced without a live DAP session; unchanged | — | Re-check in DAP CI |
| QA-008 | Fixed (F4) | Mode switch now clears pick mode, hover and pick error; endpoints kept. | code path; UI test pending | — |
| QA-011 | Fixed (F4) | Static PATH STATUS explains a same START/END (cycle needed; Runtime unchanged). | code path | — |
| QA-010 | Fixed (F4) | Enter in search centres the camera on the first match at current zoom. | code path; UI test pending | — |
| QA-V3 | Open | "I" shortcut contract not yet judged | — | — |
| QA-007/013 | **Deferred to P24, release-blocking** | Export redesign (Export Inspector) | G1/G2/G5/G6 FAIL retained | Blocks release |

Panel lifecycle note for the planned Export Inspector: it should reuse the same container-resize path (world-centre preservation) and must not call Fit or alter the Layout Profile on open/close.


Regression evidence (CI, feat/p22-unified-graph-debugger): P23-QA strict WebGL gating failures 0 (export G* deferred); P22 DAP Canvas success; P20-G Remote Validation success; P22-D.2 Runtime Observation fails identically at the base commit 57fa495 (`Timed out waiting for Start and End breakpoint verification`), i.e. not caused by these changes.
