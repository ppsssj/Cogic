# P24-C Export Final Verification & Release Gate

Branch `feat/p22-unified-graph-debugger`, PR #115. Final verified commit `6103fe1` (CI run 48326934989). Baseline for legacy attribution: `8cd55b3` (pre-B code, run 48318894640).

## 1. Environment
GitHub Actions ubuntu, Chromium (SwiftShader WebGL), Node 24. Numbers are harness values, not benchmarks. Firefox was not run (see 12).

## 2. B9 evidence reused
G1-G4 and the export controller unit tests from B9 were reused. B9 gaps found now: 4 stale toolbar-dropdown call sites in `e2e/webgl-compare/run.mjs` (fixed), and the B9 claim "3 lint errors not caused by this work" was **wrong**: they came from commit `31e1ed3` (the rewrite removed an App.tsx React-Compiler bail-out). Fixed: 0 lint errors, 7 warnings in webview-ui (`react-hooks/refs` is `warn` for `src/App.tsx` only).

## 3. New verification
`e2e/p24c/run.mjs` (fidelity, fallback, provenance, perf), `ux.mjs`, `reports.mjs`, workflow `p24c-verify.yml`.

## 4. G5/G5b
The old tight-bounds aspect assertion was a test-contract error. JPG = (world bounds + 2x96 px padding) x one uniform scale, scale = min(2, GPU limit, sqrt(8e6/pixels)). file level: 1170x2456 -> 1952x4098, scale 1.6684/1.6686 (pixel budget cap). folder 2.0, symbol 0.85. G5/G5b now assert uniform scale and the pixel budget. PASS at all three levels.

## 5. QA-007 / QA-013
- QA-007 (display model vs output): WebGL 73 PASS / 0 FAIL, React Flow 5 PASS / 0 FAIL after fixes (see 6). Resolved.
- QA-013 (snapshot consistency/invariance): state key now content-fingerprinted (FNV-1a) and includes renderer; no stale cancel after serialisation; 14 controller unit tests (4 new race cases). CI invariance checks (layout, viewport, selection unchanged) PASS. Resolved for the cases covered; renderer-switch and Runtime-session races are unit-level only.

## 6. Fidelity per renderer
WebGL: node geometry live vs JSON, hierarchy, route endpoints vs SVG (matched by geometry), aggregates/members vs JSON, arrowheads, JPG leaf coverage, HTML vs JSON, theme, silent DOM fallback announced (`.exportNotice`) and cleared next export. React Flow: DOM SVG ids and counts consistent with JSON; no vector engine (by scope).
Real product defects found and fixed: bidi/invisible characters in ids differed between JSON and SVG (`UNSAFE_TEXT` in `PortableIds.text()`), `path()` and provenance `repoPath` also leaked override characters. Deviation: names are no longer kept verbatim for override characters.

## 7. Invariance / consistency
See 5. No unconditional deep copy of the payload.

## 8. Provenance and security
Real git fixtures: clean-tracked verified; modified-after-analysis, dirty-analysed, dirty-then-reverted, HEAD-moved all `modified`; local-only commit, untracked, non-GitHub remote covered. Unsaved buffer: **not run in the real app** (unit-tested only). Submodule, multi-root, cache-restored, credentialed remote: unit-level only. Privacy scans (SVG, HTML, JSON, JPG metadata) for hostile and Unicode names: PASS after fixes. HTML-report CSP / external-request / Firefox checks (`reports.mjs`) **not run**.

## 9. Performance (CI SwiftShader, engine time, 3-5 repeats)
| Case | Nodes | SVG / report / JSON ms | JPG ms | JS heap | Sizes |
|---|---|---|---|---|---|
| small | 40 | ~190 / ~190-200 / ~170 | 570-660 | 16->18 MiB | SVG 299K, report 341K, JSON 76K, JPG 722K |
| 650 WebGL symbol | 363 | ~265 / ~280-340 / ~190 | 1.2-1.5 s | 41->42 MiB | SVG 2.93M, report 3.34M, JSON 912K, JPG 2.58M |
| 650 React Flow | 10 | ~1.0-1.2 s / ~1.1-1.25 s / ~170 | 1.6-1.9 s | 18->19 MiB | SVG 3.08M, report 4.52M, JPG 1.29M |
| Hono depth 2 | 101 | ~170 / ~178 / ~150 | 0.77-0.96 s | 18-20 MiB | SVG 846K, report 938K, JSON 197K, JPG 805K |
Presentation read has ~125-157 ms fixed cost (120 ms stabilisation). No monotonic RSS growth; GPU memory +~80 MiB once at first JPG then flat. Memory guards unchanged. Not covered: larger real projects, long soak.

## 10. UI evidence
`ux` suite, 6 themes/renderers (dark, light, HC, HC-light, dark-RF, light-RF): all PASS (16/16, RF 15 + 1 SKIP). Covers placements Right/Left/Bottom/Auto fit, narrow 760/560/420, WCAG contrast, keyboard-only tab order, keyboard save, Escape closes, focus returns to Download, per-output options, previous-mode restore. Fixes: panel takes focus on open, Escape closes, focus restored. SKIP: previous-mode restore in React Flow harness path.

## 11. Legacy harnesses (really run in CI; failures recorded as FAIL, not env)
Run on current code (`903e5d6`) and on pre-B baseline `8cd55b3`: export-viewport, focus-context, dataflow-motion, dataflow-release, wc-csp, wc-product, wc-semantic, wc-hsz, wc-motion **all fail on the baseline too with the same failure signatures** (e.g. group toggle timeout, null getBoundingClientRect, "renderer reactflow not ready", missing numpy). So they predate the B-series, i.e. harness rot, not an export regression. They were **not re-run after the final fixes** and were **not repaired**; their coverage is therefore not demonstrated by this gate. The export-relevant parts (viewport invariance, export) are covered by the new p24c suites.

## 12. Items
Release-blocking: none identified in what was run.
Unverified (not PASS): legacy harness suite (rot, unrepaired); `reports.mjs` (HTML report CSP/external requests/base64 decode/print/interaction, Firefox); unsaved-buffer, submodule, multi-root, cache-restored provenance in the real app; React Flow F6 narrow layout and Runtime-Follow + Inspector resize; renderer-switch/Runtime-session race beyond unit tests; larger-project perf.
Runtime cancel (P20-G single observation): 144 cancel cycles in 6 runs, 0 recurrences, no resume path in production code; **cause unproven**, non-blocking residual with a stronger test (`runtimeObservationLifecycle.test.ts`). One unrelated run failed on "Analysis did not render within 120 s" (not investigated).
Build/lint: `npm run build:all` passes; lint 0 errors (warnings 87 + 7). Packaging not re-run in this pass.

**Verdict: not a clean "ready"** — export behaviour verified; ship decision is conditional on running the unrun items above (HTML report checks, packaging, legacy repair).
