# P18-G handoff

## Initial checkpoint

- Branch `feat/p18g-integration`, created from #103 `e0a098d`; #104 remains on its separate research branch. No pre-existing worktree changes. Do not merge or alter #101/#105.
- Verified #88–#92, #94–#97, #100, #102 and #103 heads are ancestors; #93, #98, #99, #101, #104 and #105 heads are not. #105 object was fetched read-only for the check. `main...HEAD` has 578 changed files (535 docs, 19 src, 17 webview, 6 e2e, one handoff); investigate actual runtime and package before claiming separation.
- P18-F1 raw failures: aggregate-inspector 24/25 covered calls×25 badge click timeout; focus-context 55/56 `validate()` context selection; trace-exit 18/19 missing `/src/app` folder. Prior C3C report identifies possible Auto Semantic Zoom, covered badge and stale `external:` expectation; do not assume diagnosis without inspecting current fixture and assertions. Results in `docs/p18/p18f/raw/f1-e2e-*.json`.
- `.vscodeignore` excludes `docs/**`, `src/**`, `e2e/**` and source maps; package script stages selected outputs, but inspect actual VSIX contents. Root runtime dependency is TypeScript; verify research library reachability and local layout-lab package separately.
- Next: examine the three test and product paths, preserve assertions while fixing the root causes; retain canonical routing unless user authorizes a default/mode removal. Reuse P18-E/F artifacts, do not bypass E2E preflight, close unrelated processes, begin performance research, or start P19–P21 work.

## Work in progress

- Three focused E2E harness edits are present but unverified. Aggregate stale-selection uses the documented keyboard path for covered badges; the separate mouse test stays. Focus oracle reads displayed endpoints through existing profile diagnostics and adds an explicit external-resolution assertion. Trace folder selection expands a collapsed `/src` parent when necessary. These diagnoses are hypotheses until tests pass; see `E2E-FAILURE-ANALYSIS.md`.
- Existing E2E wrapper started with `REPO=/c/dev/p13/p18e-wt` and `SUITES='aggregate-inspector:canonical:false focus-context:canonical:false trace-exit:canonical:false'`, label `p18g-focused`, output `C:/dev/p13/p18f/p18g-focused.log`. It is waiting for its unchanged 2,250 MiB threshold; free memory was roughly 1.6–1.9 GiB. Individual suites also enforce 2,200 MiB. Do not bypass either or close user applications. Inspect `result.json`, not the wrapper pipeline exit code.
- `npm run build:all` passed. `npm run package:vsix` passed lint, strict builds and VSIX verification; `C:/dev/p13/p18g/cogic-p18g-review.vsix` SHA-256 `6edc3db9af4de1247505dac69710765d1879e925fcf2b660def66b1e8744da6e`. All 202 entry hashes match F1 product VSIX. This is not proof the new harness or full integration passes.
- `Desktop/Cogic-Edge-System/P18-G/` has the interim VSIX, documents and explicitly historical screenshots/video; no new light-theme or fallback-with-selection evidence exists. Keep status `INTEGRATION_PARTIAL` until all required regression and integration work completes.
- Initial audit and unverified E2E hypotheses committed as `9cdf6a1` and pushed to [Draft PR #106](https://github.com/ppsssj/Cogic/pull/106), base #103. Subsequent handoff-only commits may follow; use `git rev-parse HEAD` for the current HEAD. Required focused and full E2E, fresh live checks and final decision remain open.
