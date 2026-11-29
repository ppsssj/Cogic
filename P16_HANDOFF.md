# P16 GPU Renderer Prototype — handoff

Living checkpoint for Claude Code / Codex. Update it at every implementation step. Never mark unfinished work as done.

## Repository state

| | |
|---|---|
| Repository | https://github.com/ppsssj/Cogic (push remote name: `github`; `origin` is a local bundle and rejects pushes) |
| Branch | `proto/p16-webgl-renderer` |
| Base | `main` @ `eab531ca7e3b5577dbbe1151279a47083f0cdbae` (PR #65 merged) |
| HEAD | see `git log -1` (updated at each checkpoint below) |
| Draft PR | (filled in once created) |
| Local worktree | `C:\dev\p13\p16-webgl` |
| node_modules | root `node_modules` and `.vscode-test` are junctions to `C:\dev\p13\p12e6-product\...` (not tracked). `webview-ui/node_modules` is a real install (`npm ci` + `pixi.js@8.23.0`). |

Do not merge into main. Do not change the analyzer, C1, GT v1, scorer, PR #62, the Review Workbench, or the default renderer.

## Status

### Done
- Survey of the React Flow renderer (findings below).
- `pixi.js@8.23.0` added to `webview-ui` (pinned exact; latest stable, published 2026-11-11).
- Step 1 (first working version, checkpoint commit "P16: WebGL renderer prototype"): `webview-ui/src/webgl/`
  {css.ts, styleProbe.ts, model.ts, atlas.ts, edges.ts, scene.ts, PixiGraphCanvas.tsx, webgl.css}; CanvasPane
  renders `<PixiGraphCanvas nodes={displayNodes} edges={edges}>` when `renderer === "webgl"`; overlays shared.
- Step 2: hidden setting `cogic.experimental.renderer` → `canvasRenderer` message (added to the webview
  allowlist `isExtToWebviewMessage` in `webview-ui/src/lib/vscode.ts`: without it the message was dropped).
- Harness `e2e/webgl-compare/run.mjs` (MODE=visual|perf) + `diff.py`. First real check (Hono D1, 3 zoom levels):
  identical viewports (x, y, zoom equal to 1e-5) and 1.2–2.7 % of pixels differing by > 24/255
  (`C:\dev\p13\p16-datais-hono-d1`).

### In progress
- Visual parity checks on more states (class cards, selection, focus, collapsed/expanded, 650 fixture).
- Step 3: interactions (zoom/pan, select, drag, collapse, aggregate badge, inspector, open source, fit, focus).
- Step 4: visual comparison harness + screenshots (also to `%USERPROFILE%\Desktop\Cogic-WebGL-Comparison`).
- Step 5: performance harness and scenarios A–E; 3+ runs, cold/warm.
- Step 6: unit test / build / lint; Draft PR update; final report.

## Findings that drive the design (verified by reading the code at eab531c)

- `webview-ui/src/components/CanvasPane.tsx` (4041 lines) computes everything renderer-independent:
  - `toReactFlowNodes(...)` gives the layout (positions are relative to `parentNode`; groups carry explicit
    `style.width/height`; class cards with members have width 272 and height `94 + n*62`;
    other code nodes are sized by CSS: min-width 190, max-width 260, auto height).
  - `buildDrawnEdges` → `aggregateEdges` → `toReactFlowEdges(...)` gives edge styles, lanes, aggregates,
    focus classes and handle ids.
  - `displayNodes` (focus classes applied) and `edges` are the final arrays given to `<ReactFlow>`.
  - **Plan: the WebGL renderer consumes exactly `displayNodes` and `edges`**, so layout, groups,
    aggregation, focus and state are shared and identical.
- `rfRef.current` (ReactFlowInstance) is used by viewport effects: `fitView({padding,duration})`,
  `setCenter(x,y,{zoom,duration})`, `zoomIn/zoomOut`, `getNode(id)` (needs `positionAbsolute`, `width`, `height`),
  `getNodes`, `getViewport`, `setViewport`. **Plan: the WebGL canvas sets `rfRef.current` to an adapter with these
  methods**, so the existing effects (fit on topology change, focus requests, trace and runtime focus) work unchanged.
- React Flow settings in use: `nodesDraggable={false}` (so node drag is a WebGL addition), `minZoom 0.1`,
  `maxZoom 2.2`, `onlyRenderVisibleElements`, `fitView`, `zoomOnDoubleClick={false}`, `<Background gap={24} size={1}/>`
  (dots, default color `#91919a`).
- Edge geometry:
  - Structural and aggregate edges use `getBezierPath` (curvature 0.25).
  - Dataflow uses `getSmoothStepPath({borderRadius: 18, offset: 30 + |lane|*22})`, with source and target Y
    shifted by `lane*18`.
  - Markers are ArrowClosed 18×18 with `markerUnits=strokeWidth` and viewBox 20, so scale = `18*strokeWidth/20`,
    polyline `-5,-4 0,0 -5,4`, round joins. The default marker color is `#b1b1b7`; dataflow uses `#60a5fa` or
    `#38bdf8` when highlighted.
  - Default edge CSS: `stroke-width 2.2; stroke: color-mix(var(--fg) 65%)`.
  - Dataflow: dashes `8 6`, width 1.8 (2.8 highlighted).
  - Collapsed bridge: dashes `6 6`, width 1.7, opacity .28.
  - Low-detail mode (zoom ≤ 0.2, exit at 0.25, `src/shared/edgeDetail.ts`) removes dashes.
- Z order (React Flow v11):
  - Node z = max(parent z, own zIndex), plus 1000 when selected (`elevateNodesOnSelect`).
  - Edge layers use the edge's own zIndex: structural 1, bridges 1200, dataflow 3000.
  - On a tie, edges are drawn before nodes.
  - Badges and labels are on top (7000).
- Handles: React Flow anchors are handle-box edges (`getHandlePosition`). The base CSS is `left/right/top/bottom: -4px`;
  `.cgHandle` is 9px, `--child` 8px at ±14px, `--group` and `--folder` 10px, and the module handles sit at `top:28px; left: 50% ∓ 6px`.
- Aggregate badge: screen-size scale `max(1, 1/zoom)`. Dataflow badges are offset by -26 px (badge pixels). A declutter
  step hides badges that overlap group headers.
- Webview CSP: `script-src 'nonce-…'` without `unsafe-eval`, so Pixi needs `import "pixi.js/unsafe-eval"`.
- Pipeline profile events (`pipeline.canvas.commit`, `pipeline.canvas.twoAnimationFrames`) mark the first display.
- Perf references:
  - 650-node fixture generator: `e2e/dataflow-motion/make-fixture.mjs`.
  - Vite: `C:\dev\p11\projects\vite` (file `packages/vite/src/node/server/index.ts`).
  - Hono: `C:\dev\p11\projects\hono` (file `src/helper/cookie/index.ts`).
  - The machine has 8 GB total and about 2.5 GB free; use one VS Code session at a time with memory guards.
  - The `dataflow-motion` harness aborts on its 2200 MiB preflight here.

## Renderer design (planned; update when implemented)

- `webview-ui/src/webgl/`:
  - `css.ts`: parses computed CSS colors, gradients and shadows; paints CSS boxes into Canvas2D.
  - `styleProbe.ts`: hidden DOM templates with the real class names give exact theme colors, fonts, paddings,
    heights and handle offsets (theme-compatible, no hard-coded colors).
  - `atlas.ts`: card and header textures packed into shared Canvas2D atlas pages (one GPU texture per page, so
    few draw calls), re-rasterized at a zoom-dependent resolution bucket after zoom settles, only for visible items.
  - `edges.ts`: React Flow's own path functions; SVG path is parsed, then sampled for dashes. Solid and dashed
    geometry are built once per edge/state change, so zoom and pan never rebuild.
  - `PixiGraphCanvas.tsx`:
    - an explicit `WebGLRenderer` with on-demand rendering (no ticker, so a static graph does not redraw);
    - own camera with d3-compatible wheel zoom;
    - spatial hit testing; viewport culling;
    - a ReactFlowInstance adapter;
    - context loss handling and full GPU resource disposal on unmount.

## Failed approaches / pitfalls found

- `new TextureSource({resource: canvas})` uploads nothing in Pixi v8: use `CanvasSource`.
- `autoDetectRenderer` lazy-loads the renderer with `import()`: Vite then emits chunks that do not load under the
  webview base href / nonce CSP. Fixed with `inlineDynamicImports` — note `webview-ui/vite.config.js` is a tracked
  compiled copy that Vite loads before `vite.config.ts`; both carry the option.
- Z order: React Flow draws each edge z-level as its own `<svg class="react-flow__edges" style="z-index:N">` while
  `.react-flow__nodes` is one stacking context (z auto): **all edges paint above all nodes** (an earlier note here
  said the opposite; corrected).

## Unverified

Everything under "Not started".

## Next exact step / commands

```
cd C:\dev\p13\p16-webgl
npm run build:all   # extension + webview
npm run lint:all
npm test
```
