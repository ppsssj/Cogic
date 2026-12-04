# P18-G review — interim

`cogic-p18g-review.vsix` is a newly packaged review build, SHA-256 `6edc3db9af4de1247505dac69710765d1879e925fcf2b660def66b1e8744da6e`. All 202 uncompressed entries match the P18-F1 product VSIX. It has not completed the new P18-G integration regression and is not a release artifact.

Install from VSIX in an isolated VS Code profile and extensions directory. Open a TypeScript workspace, run **Cogic: Open Editor Panel**, Generate, then exercise edges, labels, selection, Focus, Inspector and export. Canonical routing remains the default; the existing hidden `cogic.experimental.edgeRouting` values remain unchanged. Existing P18-E/F screenshots are historical; no new light-theme or renderer-fallback-with-selection validation is claimed.

Read `REPORT.md`, `E2E-FAILURE-ANALYSIS.md`, `FINAL-REGRESSION.md` and `HANDOFF.md` before drawing a readiness conclusion. Never bypass the E2E memory preflight to reproduce tests.
