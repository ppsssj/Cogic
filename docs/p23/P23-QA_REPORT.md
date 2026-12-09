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

## Observations that passed (limited scope)
- Light theme (Light Modern): toolbar, Architecture Health panel and export menu are readable; graph background follows the theme (`light-arch.jpg`, `light-export.jpg`).
- No console errors or page errors in any of the probes above.
- Export menu lists JSON, SVG and JPG; the files themselves were not opened (see gaps).
- Fan-in/Fan-out etc. render; the Inspector overview ("11 units, 10 directed pairs, 0 in cycles") matches the file-level graph.

## Verification gaps / possible issues
- QA-V1: rapid input storm (25 wheel events, level buttons, Fit, Architecture x2, Generate, Fit) left the viewport unchanged and Architecture Health open.
  Either the inputs were dropped or the geometry readout is stale; not resolved. Treat as a possible input-loss/state issue.
- QA-V2: the "known issue 6" (variable clipping in a narrow Runtime Frame panel) was NOT re-verified in this pass.

## NOT AUDITED (no result is claimed)
A. layout details beyond camera (overlap, group re-layout, source-edit re-analysis, other Depth/root values, large open-source project);
C. edge anchors, aggregate edges, Hover/selection, hit areas; D. Semantic Zoom interruption and manual-expansion cases, Multi-Focus with search;
E. Graph Debugger Static/Compare/Runtime edge cases (invalid endpoints, cancel, errors, mode switching during a session);
F. Architecture Health Cycles/Instability/Folder/Symbol policies; G. Inspector left/bottom placement, resize, long names;
H. keyboard operation, tooltips, empty and error states; I. Export file content vs screen, Fallback / Retry WebGL, React Flow comparison;
J. long multi-feature flows, resource growth after repetition, Runtime cancel; README/GIF full-playback review (the P23-C GIFs were only checked via contact sheets).

## Release-blocking vs optional (provisional)
Must fix before release: QA-001, QA-002. Should fix: QA-003, QA-005, QA-004. Optional: QA-006.
The audit is not complete; the NOT AUDITED list above needs its own passes.
