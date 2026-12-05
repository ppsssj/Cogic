# P18-H handoff

Live continuation: see `REPORT.md` for the completed Demo equal-zoom screenshots, partial Synthetic capture, A1 band/Inspector-open/renderer-switch observations, passing Fixed-policy regression checks, failed check 48 and Hono guard stops. The user explicitly allowed starting below the former 2,250 MiB preflight for this run; the in-run guard remained in force. Do not present the unequal camera positions as an identical-camera comparison or treat the guard stops as product OOMs. B0 remains default.

The A1 candidate is opt-in through `cogic.experimental.semanticZoomPolicy`, with B0 still the default. Read `REPORT.md` before changing the policy: the analyzer-graph policy probe is not a live UX comparison and the required adoption criteria have not been verified. Existing anchor compensation remains intentionally unchanged.

Next: with at least 2,250 MiB available, run the affected existing E2E sequentially and inspect each result JSON. Use the existing small, medium and synthetic-650 fixtures to capture actual B0/A1 views and metrics, including analyzed versus rendered node counts, fit bounds, transitions, card/text pixels, resize/filter/collapse/focus, renderer fallback/recovery and costs. Do not count the historical P18-G data as a new pass. Select A1 only if measured UX improvement and regression requirements are met; otherwise retain B0. Consider A2 only after that comparison.

For user comparison select Fixed or Adaptive in VS Code Settings, then zoom. The internal profiling harness also exposes `window.__CODEGRAPH_WEBVIEW_DEBUG__.setSemanticZoomPolicy('adaptive'|'fixed')`; `canvasSnapshot().semanticZoom` reports the stored reference and thresholds. Neither live path has been exercised in this run.

No E2E was started below its preflight. GitHub CLI previously reported invalid authentication; push/PR still need verification. The review VSIX retains B0 as its default and must not be represented as a validated adaptive release.
