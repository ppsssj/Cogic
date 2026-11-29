# P16 GPU Renderer Prototype — handoff

Living checkpoint for Claude Code / Codex. **Do not mark unfinished work as done. Do not merge into main.**
Last update: 2026-11-29, handoff prepared because the weekly token budget is nearly used up (user notice).

## Repository state

| | |
|---|---|
| Repository | https://github.com/ppsssj/Cogic (push remote **`github`**; `origin` is a local bundle and rejects pushes) |
| Branch | `proto/p16-webgl-renderer` |
| Base | `main` @ `eab531ca7e3b5577dbbe1151279a47083f0cdbae` (PR #65 merged) |
| HEAD | `git log -1` (last checkpoint commit: "P16: handoff …", after `03d2060`) |
| Draft PR | https://github.com/ppsssj/Cogic/pull/66 (Draft, do not merge) |
| Local worktree | `C:\dev\p13\p16-webgl` |
| node_modules | root `node_modules` and `.vscode-test` are junctions to `C:\dev\p13\p12e6-product\...` (untracked). `webview-ui/node_modules` is a real install (`npm ci` + `pixi.js@8.23.0`). |
| Data (not committed) | `C:\dev\p13\p16-data\` (harness outputs); screenshots also in `%USERPROFILE%\Desktop\Cogic-WebGL-Comparison\` |

Scope limits (unchanged): no analyzer change, no C1 / GT v1 / scorer / PR #62 / Workbench change, no new relation
kinds, React Flow stays the default renderer, no removal of existing performance work.

## Status

### Done (implemented and observed in real VS Code)
- `pixi.js@8.23.0` (pinned; latest stable, published 2026-11-11), with `import "pixi.js/unsafe-eval"` for the
  nonce-only CSP. `autoDetectRenderer({preference:"webgl"})`; the backend is checked (`stats.renderer === "webgl"`,
  `stats.webglVersion`, `stats.gpu`).
- WebGL renderer, `webview-ui/src/webgl/`:
  - `css.ts`: Canvas2D painter for CSS boxes (outer and inset shadows, gradients, per-side borders), plus text.
  - `styleProbe.ts`: hidden templates with the real class names give theme colors, fonts, sizes and handle boxes.
  - `model.ts`: node boxes, z order, handle anchors, painters for cards, headers, badges and labels.
  - `atlas.ts`: 1024 px Canvas2D atlas pages (one GPU texture each) and zoom resolution buckets.
  - `edges.ts`: React Flow's own `getBezierPath` / `getSmoothStepPath`, dashes, ArrowClosed markers.
  - `scene.ts`:
    - on-demand rendering (no ticker), camera, culling;
    - edge layers with prebuilt dashed and solid variants (low-detail mode toggles visibility only);
    - badges at screen scale `max(1, 1/zoom)` with declutter;
    - hit testing, hover, drag, pulses;
    - context loss handling, `destroy()`.
  - `PixiGraphCanvas.tsx`: the React host. It sets CanvasPane's `rfRef` to a ReactFlowInstance-compatible
    adapter (`fitView`, `setCenter`, `setViewport`, `getViewport`, `zoomIn`/`zoomOut`, `getNode`/`getNodes`), so the
    existing viewport effects work unchanged.
  - `webgl.css`: probe and canvas styles.
- CanvasPane:
  - when `renderer === "webgl"`, renders `<PixiGraphCanvas nodes={displayNodes} edges={edges}>`, the same arrays
    React Flow gets;
  - overlays (zoom, focus, fit, banners, trace controls) are shared through `canvasOverlays`;
  - export throws "not available in the experimental WebGL renderer yet".
- Hidden setting `cogic.experimental.renderer` ("webgl" or anything else = React Flow), sent as the
  `canvasRenderer` message. It is added to the allowlist in `webview-ui/src/lib/vscode.ts`.
- Webview stays a single bundle (`inlineDynamicImports`). **Note:** `webview-ui/vite.config.js` is a tracked compiled
  copy that Vite loads before `vite.config.ts`; both carry the option. The bundle grows from 883 KB to 1,139 KB (Pixi),
  for both renderers.
- Harness `e2e/webgl-compare/run.mjs`, `diff.py`, `visual-batch.ps1`, `perf-batch.ps1` (copies of `C:\dev\p13\p16-data\*.ps1`).
- Pure parsers moved to `src/shared/cssValues.ts` and `src/shared/pathGeometry.ts`, with tests in
  `src/test/webglGeometry.test.ts`.

### Visual parity measured so far
Same graph, same viewport, same canvas size; the renderer is switched live in one session; DPR 1. The viewports
(x, y, zoom) are equal to within 1e-5 in every run. Pixels differ when a channel differs by more than 24/255.

| Run | View | Pixels differing | Mean abs diff |
|---|---|---|---|
| Hono D1, narrow canvas (`vis-hono-d1`) | fit / in3 / in6 | 1.18 / 2.13 / 2.70 % | 2.2 / 3.7 / 4.2 |
| Hono D1, wide, `getCookie()` selected + Focus (`vis-hono-d1-sel`) | fit / in3 / in6 | 0.24 / 0.26 / 0.59 % | 3.0 / 3.3 / 3.4 |
| r4 class card with methods (`vis-r4-class`) | fit / in4 | 1.45 / 2.17 % | 2.4 / 3.6 |
| 650 fixture, all expanded (`vis-650-expanded`) | | **running at handoff time; check `C:\dev\p13\p16-data\vis-650-expanded\`** | |

The side-by-side and heat-map images are `*-side.png` in each run folder and on the Desktop. The remaining differences
are mostly antialiasing on edges and text (±1 px baselines). **Not yet inspected in detail:** selected or focused
states, nested class cards, and the 650 view.

### Not done / not verified (do these next, in this order)
1. **`npm test` was not run after the last commit** (a VS Code test host could not run next to the visual batch on an
   8 GB machine). Run `npm test` and expect 193 existing tests plus 7 new ones in `webglGeometry.test.ts`.
2. Inspect the `vis-650-expanded` result (`diff.json`, `*-side.png`) and the `vis-hono-d1-sel` and `vis-r4-class`
   side images. Fix any remaining design differences; list what remains.
3. Performance batch (**not run yet**): `powershell -ExecutionPolicy Bypass -File C:\dev\p13\p16-data\perf-batch.ps1
   *> C:\dev\p13\p16-data\perf-batch.log`.
   - Sets: A Hono D2, B 650 fixture D3 expanded, C Vite D1, DE Vite D2 (default state, then expand-all).
   - 3 runs per renderer, alternating renderers.
   - `P16_SETS=A-hono-d2,...` limits the sets.
   - Results go to `C:\dev\p13\p16-data\perf\<set>-<renderer>-<rep>\result.json`.
   - Each run records:
     - cold timings (`analysisAndTransferMs`, `receiveToFirstFrameMs`, shared `layoutMs`);
     - WebGL `buildMs` (vnodes, nodes, edges, labels);
     - idle, pan, wheel and zoomed-pan rAF gaps (p50, p95, p99), long tasks, heap, renderer and GPU process working sets;
     - expand-all click-to-frame times; warm regenerate; regenerate cycles for memory recovery.
   - **Check `viewportMoved: true`** for every pan (an earlier harness bug: a pan that never moved).
   - Then write the comparison table.
   - Vite D2 analysis is heavy; the memory guard aborts below 500 MiB free (preflight 1400).
4. Interaction checks, not yet verified in WebGL:
   - node click selects and Inspector updates;
   - double-click opens source;
   - child (class member) click and double-click;
   - group header toggle (used by the harness expand-all in perf runs only);
   - aggregate badge click → Inspector;
   - node drag;
   - wheel zoom and pan (in perf runs);
   - Fit and Zoom buttons (used in visual runs, viewports matched);
   - Focus (the visual run with `FOCUS=1` ran; check its image).
5. Final report and PR #66 body update.

### Known gaps (not ported or approximate; must be listed in the final report)
- Export (JPG/SVG) is not ported; it throws a clear error.
- Not ported in WebGL:
  - legacy dataflow dash animation (`edge.animated`);
  - the `focused`-policy moving marker (`FlowMarker`);
  - expand/collapse CSS transitions (`--expanding` and `--collapsing` show at the end state; collapsing nodes alpha 0).
- Keyboard focus and accessibility: badges and headers are not focusable DOM buttons (React Flow's are). No Tab order.
- Diagonal CSS gradients (folder 135deg) are mapped corner to corner in WebGL (an approximation; the gradient is subtle).
- Dashed group borders use a 3×width dash (an approximation of Chrome's dashed border).
- Group outer shadows use a 9-slice shadow texture; inset rings are vector strokes.
- Edge alpha: the arrow fill and stroke overlap at partial opacity (SVG applies opacity per element); slightly darker
  arrows on muted edges.
- Node drag is a WebGL-only addition (React Flow runs with `nodesDraggable={false}`). Groups are not draggable (dragging
  them pans, as in React Flow). Drag positions reset on any layout change.
- `window.__cogicWebglStats` and `window.__cogicWebglDebug.geometry()` are read-only diagnostics for the harness.

## Design decisions (and why)
- **Shared computation:** both renderers take CanvasPane's final `displayNodes` / `edges`, so layout, file/folder
  groups, aggregation, focus classes, selection and diagnostics are identical by construction.
- **Style probe instead of hard-coded colors:** VS Code theme variables plus `color-mix` resolve in the browser; the
  probe reads computed values from hidden elements with the real classes. Hover rules are copied under
  `.cgProbeHover` in `webgl.css` (the webview stylesheets are cross-origin, so their rules cannot be read). **Keep in
  sync with CanvasPane.css.**
- **Cards as Canvas2D textures in atlas pages:** exact CSS-like painting (gradients, shadows, ellipsis) with few draw
  calls. Resolution buckets (`resolutionBucket(zoom * dpr)`, 0.25–4) are re-rasterized after the zoom settles (180 ms),
  only for visible items, so memory stays near the screen size.
- **Edges as vectors:** React Flow's path functions give identical curves; geometry is rebuilt only on data or state
  change (or low-detail toggle), never on pan or zoom.
- **Z order:** all nodes (style zIndex, then array order), then all edges (edge zIndex), then labels and badges.
  This matches React Flow v11: each edge z-level is its own `<svg class="react-flow__edges" style="z-index:N">`,
  above the `.react-flow__nodes` stacking context.
- **React state separated from the render loop:** zoom and pan touch only the camera; React effects call
  `scene.setData` when the arrays change.
- **Future (section 6), extension points:**
  - badge zoom scale: `placeLabels` / `labelScreenRect`;
  - semantic LOD: per-item paint functions and the resolution buckets; a LOD policy can choose painters per zoom
    band, separate from geometric zoom;
  - "expand all by default": CanvasPane collapse state;
  - variable and return-value flows: new edge styles in `rebuildEdges`.

## Failed approaches / pitfalls found
- `new TextureSource({resource: canvas})` uploads nothing in Pixi v8; use `CanvasSource`.
- `autoDetectRenderer` lazy-loads with `import()`; the resulting chunks don't load under the webview base href and
  nonce CSP. Fixed with `inlineDynamicImports`.
- The `canvasRenderer` message was dropped by the webview allowlist `isExtToWebviewMessage`.
- Background dot tile: four `arc()` calls in one path made a filled checkerboard; each dot needs its own path.
  The tile is POT (128 px) for repeat plus mipmaps.
- First z-order guess (edges under nodes) was wrong; see Design decisions.
- Harness: debug geometry is in iframe coordinates; add the frame offset for page mouse events. The pipeline log nests
  webview fields under `webview`.

## Commands
```
cd C:\dev\p13\p16-webgl
npm run build:all          # extension + webview (single bundle)
npm run lint:all
npm test                   # 193 existing + webglGeometry tests (not yet run on this HEAD)
# visual comparison (one session, live renderer switch):
$env:VSCODE_EXE="$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe"
$env:PLAYWRIGHT_CORE="C:\dev\p13\review-workbench\node_modules\playwright-core"
$env:MODE="visual"; $env:WORKSPACE="C:\dev\p11\projects\hono"; $env:FILE="src/helper/cookie/index.ts"; $env:DEPTH="1"; $env:VIEWS="fit,in3,in6"
node e2e\webgl-compare\run.mjs C:\dev\p13\p16-data\<new folder>
python e2e\webgl-compare\diff.py C:\dev\p13\p16-data\<folder> "$env:USERPROFILE\Desktop\Cogic-WebGL-Comparison"
# perf batch:
powershell -ExecutionPolicy Bypass -File C:\dev\p13\p16-data\perf-batch.ps1 *> C:\dev\p13\p16-data\perf-batch.log
```
Projects: Hono `C:\dev\p11\projects\hono`, Vite `C:\dev\p11\projects\vite` (file
`packages/vite/src/node/server/index.ts`), 650 fixture `FIXTURE=650` (from `e2e/dataflow-motion/make-fixture.mjs`).

## Prompt for the next agent (Codex)
> Continue P16 in `C:\dev\p13\p16-webgl` (branch `proto/p16-webgl-renderer`, Draft PR #66; do not merge; push to remote
> `github`). Read `P16_HANDOFF.md` first; do not redo the survey. Steps:
> 1. `npm run build:all`, `npm run lint:all`, `npm test`, and record the results.
> 2. Review the visual results in `C:\dev\p13\p16-data\vis-*` (`diff.json`, `*-side.png`). Fix the remaining
>    differences in `webview-ui/src/webgl/*` without simplifying the design. Rerun the visual harness and copy the
>    images to `Desktop\Cogic-WebGL-Comparison`.
> 3. Verify the interactions listed under "Not done / not verified" item 4 in real VS Code (add a harness phase if needed).
> 4. Run `perf-batch.ps1` (one VS Code at a time; 8 GB machine). Build the React Flow vs WebGL table for scenarios
>    A–E: first frame, layout, renderer build, expand-all, pan/zoom FPS, p50/p95/p99, long tasks, memory peak and
>    steady state, GPU process memory, drawn nodes and edges, memory after regenerate cycles. Report as measured; do
>    not assume WebGL is faster.
> 5. Update `P16_HANDOFF.md` and the PR #66 body with the final report (architecture, features, perf table,
>    screenshots, remaining design and function gaps, new bottlenecks, test/build/lint, go/no-go judgement, HEAD SHA).
>
> Keep: React Flow is the default; no analyzer, C1, GT, scorer, PR #62 or Workbench change; and the commit trailer
> `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (or your own) as the repo's convention requires.
