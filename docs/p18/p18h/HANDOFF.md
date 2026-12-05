# P18-H handoff

The A1 candidate is implemented behind the pipeline profiling harness, with B0 still the default. Read `REPORT.md` before changing the policy: the arithmetic probe is not a live UX comparison and the required adoption criteria have not been verified. Existing anchor compensation remains intentionally unchanged.

Next: with at least 2,250 MiB available, run the affected existing E2E sequentially and inspect each result JSON. Use the existing small, medium and synthetic-650 fixtures to capture actual B0/A1 views and metrics, including analyzed versus rendered node counts, fit bounds, transitions, card/text pixels, resize/filter/collapse/focus, renderer fallback/recovery and costs. Do not count the historical P18-G data as a new pass. Select A1 only if measured UX improvement and regression requirements are met; otherwise retain B0. Consider A2 only after that comparison.

The comparison harness uses `COGIC_PIPELINE_PROFILE` and `window.__CODEGRAPH_WEBVIEW_DEBUG__.setSemanticZoomPolicy('adaptive'|'fixed')`; the next camera report evaluates the selected policy. `canvasSnapshot().semanticZoom` reports the stored reference, adaptive thresholds, policy and level. This interface is internal and has not been exercised in a live session yet.

No E2E was started below its preflight. GitHub CLI previously reported invalid authentication; push/PR still need verification. The review VSIX retains B0 as its default and must not be represented as a validated adaptive release.
