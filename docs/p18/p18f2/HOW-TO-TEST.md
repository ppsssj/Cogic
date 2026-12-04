# Review and reproduction

No research VSIX was created: the CPU geometry prototype failed the preregistered gate and was never integrated into a Webview. The F1 product VSIX remains unchanged. No before/after candidate video exists.

Read `REPORT.md` and `GEOMETRY-VALIDATION.md`, then inspect `raw/`. From the repository root, `python docs/p18/p18f2/classify.py docs/p18/p18f2/raw/out-f2-snapshot-650.json` recomputes the endpoint classification. The TypeScript prototype can be bundled with `webview-ui/node_modules/.bin/esbuild` for Node, then run with a snapshot JSON path; see `s1-bezier-check.ts`. It uses the existing `src/shared/edgeRoute.ts` CPU route function and tests synthetic anchor interpolation, not a live Webview candidate.

The raw snapshots were captured from the isolated P18-F1 product Webview using `snapshot.mjs`. For a new capture, use `docs/p18/p18f/probes/probe.sh` with the existing isolated profile and the target workspace; use `EXPAND_ALL=1` for synthetic-650. Inspect the JSON and log rather than the wrapper's exit code, which can hide errors. Do not bypass E2E memory preflight or close unrelated programs.
