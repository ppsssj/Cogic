# F2 export edits (deferred to P24)

QA-007 / QA-013 moved to P24 by product decision. These edits were made, built and measured locally (WebGL: SVG titles then matched the on-screen level; camera stayed put), but are NOT in the product. Re-apply as the starting point of P24 if useful.

```
--- F2 (deferred)
  // P23-QA-F2: an export is a snapshot of the current graph state (Semantic Zoom level included), so it no longer suspends the level.
  const semanticSuspension = traceVisible ? "trace" : runtimeSessionActive ? "runtime" : null;
+++ original
  const semanticSuspension = renderAllForExport ? "export" : traceVisible ? "trace" : runtimeSessionActive ? "runtime" : null;

--- F2 (deferred)
    exporting: false, // P23-QA-F2: the export shows the current focus/highlight state
+++ original
    exporting: renderAllForExport,

--- F2 (deferred) WebGL JPG path
      // P23-QA-F2: the export contract is the whole graph in the current user state: the scene as drawn now (Semantic Zoom
      // level, group expansion, focus, theme), not only the viewport. Nothing is switched for the export, so the camera,
      // the level and the layout never change (no suspension, no re-layout, no camera compensation).
      return snapshot(EXPORT_PADDING, background);
```
