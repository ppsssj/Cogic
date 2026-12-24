# B7 defect and candidate log (post-study)

Found during the B7 (Adaptive Graph Readability) analysis. None of these change v0.3.0, the Analyzer or GraphPayload.
Each is handled in its own commit, separate from B7.

## D-FRAME-01 Initial framing cut a folder off (not reproduced, kept open)

- **Seen once:** Cogic panel beside an editor (canvas 863x846), Depth-3 graph at File level, right after Generate.
  Zoom 0.272 (equals the fit zoom), top margin 112 px instead of about 45, bottom folder cut by about 21 px.
  The graph layout was portrait (about 2129x2776 world). Fit Graph left it unchanged.
- **Measured afterwards** (temporary logging in `GraphScene.fitView` / `applyViewport`, not committed; page-side
  recorder sampling pane, canvas, camera, graph box and the four margins every 150 ms), fixed and density policies,
  same graph, 863x846 pane, 25 nodes at File level (landscape, 2766x2224 world):
  Generate, Generate again, Fit Graph (twice), Folder/File/Symbol/Detail/Auto, Inspector open/close, sidebar
  open/close, editor group maximize/restore. Every settled state had equal top/bottom and left/right margins and
  the whole graph inside the pane. Renderer size, host size and canvas size were equal in every `fitView` call.
- **Only transient mismatch:** after a pane resize (Inspector, sidebar, maximize) the old camera stays for a few
  hundred ms and is re-fitted once; no persistent offset.
- **Conclusion:** the camera math (`getViewportForBounds` on the target boxes) is correct when it runs; the one
  observed offset was not reproduced. Open item: the portrait layout of that session. If it appears again, check
  the layout boxes used by `fitView` (`trans.plans[].to`) against the boxes finally drawn.

## VIEW-DETAIL Symbol and Detail are hardly different

On the Depth-3 graph Symbol and Detail had the same graph box and zoom in the measurement; Detail adds the
signature on function cards only. Candidates: merge, or give Detail more (parameters, return type, call sites).

## EDGE-LABEL-OVERLAP Parameter data-flow edge labels overlap

Labels of parameter-flow edges can overlap each other. Candidates: collision avoidance and a stable label position.

## B6-DENSITY-LABEL Symbol/Detail card names were never enlarged (post-v0.3.0, density policy only)

`drawScaledName` got the vertical room `sub.top + sub.height - title.top`; on a plain card the caption is above the name, so it is
negative and the name stays at scale 1 (file and folder headers were enlarged). Found by logging the painter during B7. v0.3.0 and
`fixed` are not affected. `density` keeps the behaviour as a comparison baseline; `adaptive` uses `roomFix`. Evidence:
`recordings\b7\compare2\symbol-before-after-z0.3883.png`. Related, still open: class-card member rows are not enlarged by either policy.
