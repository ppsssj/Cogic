# P18-H review

Install `cogic-p18h-review.vsix` in VS Code using **Extensions: Install from VSIX**, open a TypeScript project and run **Cogic: Open Editor Panel**. Auto currently uses the existing Fixed policy; this review package does not claim an adopted adaptive default.

For internal comparison, start the extension host with `COGIC_PIPELINE_PROFILE` set to a writable log path, open webview developer tools, and call `window.__CODEGRAPH_WEBVIEW_DEBUG__.setSemanticZoomPolicy('adaptive')`; move the zoom to apply it. Use `'fixed'` to return to B0. Inspect `window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot().semanticZoom` for reference bounds, fit and thresholds. This profiling path has not yet been verified live in P18-H.

Compare the same graph, viewport and camera path in each policy, including fit, local exploration, threshold jitter, focus, collapse, filter and renderer fallback. E2E runs require the existing 2,250 MiB start preflight; do not bypass it. No P18-H live E2E or before/after screenshots have yet been completed.
