# P24-C2 Targeted Release Gate Closure

Final verified commit: `4d41116dd3c409cc9bb040892377f526256e9da3`. CI run **48344129936** (fidelity, ux, closure, package, legacy). Evidence copies: `docs/p24/p24c2-evidence/`. Earlier runs cited below: 48338466397 (`21aac9f`), 48332218411 (`c92d923`), 48318894640 (baseline). Environment: GitHub Actions ubuntu-24.04, Chromium/SwiftShader; Firefox via Playwright for the HTML reports.

**Verdict: READY FOR P25 WITH DOCUMENTED NON-BLOCKING RISKS**

## 1. Reused (not re-run)
QA-007/013 results, performance measurements, UX matrix (P24-C run 48326934989), Runtime-cancel 144-cycle result (cause still unproven, non-blocking), P24-C fidelity numbers. The UX and fidelity suites were re-run anyway by the push trigger and stay green (ux 6/6 jobs; fidelity WebGL 75 PASS, React Flow 6 PASS).

## 2. A. HTML security (run 48318940503 / 48326934989 / 48338466397 / 48344129936)
`reports.mjs` **had** run in CI (`|| true` step) at P24-C; my earlier report wrongly called it "not run". Results on real HTML from final code, Chromium and Firefox, WebGL vector report (3 levels) and React Flow report (base64 DOM SVG): 0 page errors, 0 CSP violations, 0 external requests, 0 injected elements, `__pwned` unset, base64 decoded and scanned (no path/credential/bidi leak), print layout ok, select/filter/zoom latency 7-34 ms, load 13-234 ms. New in C2: decoded base64 scanned for `<script`, `<img`, `on*=`, `javascript:`, `<iframe`; webview console CSP violations are asserted 0 in the fidelity and package runs (`F-csp-no-violations` PASS). Firefox ran as a smoke test and passed. The React Flow report has no selectable nodes (embedded image; limited HTML interaction by scope). `foreignObject` is allowed in the DOM-SVG path by design.

## 3. B. Legacy harness triage (the 9 failures)
Baseline run 48318894640 ran branch `p24c-baseline` = `8cd55b3` + a workflow-only commit, so product source is identical to `8cd55b3`. My first legacy matrix was itself wrong (no `WORKSPACE`/renderer/`FAULT`/numpy); it was corrected (run 48332218411 onward) and the results below are with the corrected configs. The baseline was not re-run with the corrected configs (limitation).

| Harness | Class | Evidence / disposition |
|---|---|---|
| export-viewport | Harness drift (4 causes), now **PASS 52/52** | (1) default renderer is WebGL and the harness reads `.react-flow__*`: needs `renderer=reactflow` + Semantic Zoom/Edge Focus off; (2) B9's helper opened the Export Inspector and never closed it, so later reads saw the hidden Inspector (fixed: close after each comparison); (3) aggregate panel selector `.kvRow .kvVal` no longer exists (selection itself was intact: pressed badge 1, panel present); (4) "no Focus dimming in the file" contradicts P24-A (Focus is recorded view state): assertion changed to the P24-A contract, documented, not weakened (Focus and dashes must be present). |
| focus-context | Invalid fixture assumption | "all groups expanded" fails because the runner's external `@types/node` groups (from the repo `node_modules`) are never expanded within the 8-pass cap; not export-related. Not fixed. Unverified. |
| dataflow-motion | Selector drift (UI retired) | `.inspectorFlowRow` exists only in CSS; no component renders it. Not fixed. |
| dataflow-release | Unresolved | group header click for a fixture file id times out. Not diagnosed further. |
| wc-csp | Unresolved | harness expects a live renderer switch to React Flow that does not occur in this setup. CSP is covered instead by `F-csp-no-violations` (0) and the HTML report checks; `CodeGraphPanel` CSP code unchanged since baseline. |
| wc-product | Product change + drift | `export svg`: asserts `react-flow__edge-path` in the SVG; the WebGL SVG is now vector (intentional P24-B). `trace`: Trace toolbar entry retired in `5ef9c28`. `keyboard selection and Inspector`: `webgl/keyboard.ts` unchanged since `8cd55b3`; the failure predates this work (unresolved). 5/8 pass incl. JPG export and context restore. |
| wc-semantic / wc-hsz | Harness stale vs product (P17-F/G, SZ default on) | `P17_HANDOFF.md` records hsz as not re-run after the level rename; semantic passes only against the P17-era setup. Unresolved; semantic-zoom behaviour is not part of the export contract. |
| wc-motion | Unresolved / drift | 29 of 47 fail on WebGL-geometry hooks under the wrong renderer and disabled view options. |

No failure was classified "current regression", but only export-viewport (all PASS) and the explained product changes are proven; **focus-context, dataflow-motion/release, wc-csp, wc-semantic, wc-hsz, wc-motion, and the keyboard check in wc-product are unverified**, with unique coverage (semantic-zoom policy, motion, canvas keyboard) outside the export release path. The replacement evidence for the export contract: p24c fidelity (structure of JSON/SVG/HTML/JPG vs the live model), p24b CI harness, export-viewport 52/52, ux suite.

## 4. C. Provenance
**Defect found and fixed:** the analysis time was the moment the graph reached the webview. The host keeps an analysis cache; a cache hit would therefore be timed as "now" and could be reported `verified`. Fix: the host records the real analysis time (`Date.now()` before analysis; a cache hit keeps the time of the run that produced it) and sends `analyzedAt` in `analysisResult`; the webview uses `min(arrival, analyzedAt)`. Real-app proof (`P-cache-restored`, PASS): analysis, then an empty commit moves HEAD, regenerate; the pipeline log shows `cache.lookup = hit`; every file is `modified` (not verified). The extension also invalidates the cache on any source file-system change, and the per-file mtime check still applies.
Unsaved buffer: policy is `modified` (unit-tested: `unsavedBuffer -> modified`); it could not be driven in the real app (opening a file replaces the Cogic panel tab in this harness), recorded as SKIP, not PASS. Multi-root and submodule: unit contracts only; any state other than a plain tracked, clean, pushed file is not `verified` (existing cases: clean, dirty, dirty-then-revert, HEAD moved, local-only, untracked, non-GitHub remote all PASS in the real app).

## 5. D. Remaining UI checks
- F6 narrow layout, React Flow: layout checks pass (3/3); the 4 interaction checks (QA-006/008/010/011) error because `f6.mjs` uses the WebGL-only `__cogicWebglDebug.geometry()` -> **unverified on React Flow** (non-blocking: Graph Debugger logic is renderer independent; QA-010 camera path differs).
- Runtime Frame (real DAP) in wide, narrow and expanded: PASS on WebGL and React Flow.
- Runtime-Follow active + Inspector close/reopen (`i`), window resize wide/narrow, close-then-reopen (new composite `P24C2`): **PASS on both renderers** (no overflow, canvas > 0, Follow state back on reopen, no error banner, frame cards back).
- Export Inspector close restores the analysis Inspector and the aggregate selection (export-viewport: pressed badge 1 + panel present after export), and the previous Graph Debugger mode (ux suite).
- Runtime cancel: unchanged (non-blocking residual, cause unproven).

## 6. E. Packaging (CI package job, run 48344129936, and locally)
`npm run build:all`, `npm run package:vsix` (233 files, 4.99 MB, version 0.1.0, local sha256 prefix `ec38735d9b705aab`), `npm run test:vsix`: PASS. Contents: export modules (`exportPortable/Provenance/Report/Snapshot/Styles`), WebGL chunk and lazy chunks present; no map/e2e/docs/.github/test files, no secret or local-path patterns. The VSIX was installed with the VS Code CLI into an isolated profile and drove Generate + all exports: 61 PASS, CSP violations 0. Marketplace publish not run. Lint: 0 errors (87 + 7 warnings). Unit: mocha export suites 27 pass, controller tests 14 pass.

## 7. F. Final classification
**Release-blocking:** none open. Closed in this phase: cache-restored provenance could report `verified` (fixed, proven); export-viewport state contract (selection/Focus) now verified.
**Non-blocking residual risk:** Runtime-cancel single observation (cause unproven); legacy harnesses unrepaired (list in 3); React Flow F6 interaction checks; unsaved-buffer / multi-root / submodule only unit-verified; large real-project performance; one unrelated CI flake "Analysis did not render within 120 s" seen once.
**Unverified:** Windows/macOS VS Code smoke (Linux CI only); real Marketplace install.

## 8. Changes in this phase
Product: `analyzedAt` plumbing (`protocol.ts`, `CodeGraphPanel.ts`, `App.tsx`). Harness/CI only otherwise: `e2e/p24c/*`, `e2e/p23qa/f6*.mjs` (renderer env, follow composite), `e2e/export-viewport/run.mjs`, `e2e/dataflow-motion/*` (settings env), workflow `p24c-verify.yml` (legacy matrix, package, closure jobs; push also triggers all suites).
Not done by instruction: README/GIF, merge, Marketplace publish, new features.
