# P24-A Implementation plan (§11) and decisions

## P24-B stages (each independently reviewable; order by dependency)
| Stage | Scope | Depends on | Exit criterion |
|---|---|---|---|
| B1 | **Fix QA-007/013 minimal**: re-apply F2 (no level suspension, no focus pause), WebGL JPG snapshot of current state; keep DOM SVG | – | G1/G2/G5/G6 pass unchanged; SVG titles = screen at all 4 levels; camera/profile/level unchanged after export |
| B2 | Snapshot contract (`ExportSnapshot`, revision/session identity, stale handling) | B1 | unit tests: stale rejection, no mixing, no copies of large arrays |
| B3 | Export Inspector (overlay mode, return-to, progress/errors) | B2 | Runtime/Architecture state unchanged across open/close; narrow + both themes |
| B4 | Graph Data v2 (privacy, state, schema version) | B2 | compat note: v1 had no consumers in repo; absolute-path leak = 0 |
| B5 | Provenance (host git API, link states, policies) | B2 | every §8 case has a test; no shell; credentials stripped |
| B6 | Analysis Report (standalone HTML, per-mode contracts) | B2, B4, B5 | opens offline, CSP, XSS corpus, print |
| B7 | Vector SVG from snapshot (parity vs DOM SVG), then decide fallback removal | B2 | parity checks on routes, badges, levels |
| B8 | Integration, regression, docs | all | P24-C |
Optional (needs approval): PNG; chunked host transfer.

## P24-C verification plan
1. WebGL vs React Flow: same snapshot content (structural compare of boxes/edges/level), screen checks on both (closes the RF gap).
2. Folder/File/Symbol/Detail; manual group expansion; Focus/Multi-Focus; Static/Runtime/Compare; Architecture Health; light/dark.
3. Provenance: each policy case with real git repos (clean, dirty, untracked, no git, local-only, multi-root, submodule, non-GitHub, credential URL).
4. Standalone HTML: opened with network disabled, CSP violations = 0, malicious symbol/comment/URL corpus **in a real browser**, print preview.
5. Cancel/failure recovery; request during analysis/transition; repeated exports (resource cleanup: renderer WS after N exports, no leaked tree/texture).
6. Large graphs: reuse Hono benchmarks and the 500/1,400 MiB guards; memory, time, file size reported cold and warm.
7. Invariance: camera, Layout Profile, coordinates, level/policy, expansion, selection, Multi-Focus, debugger endpoints/observation, Architecture settings compared before/after (deep-equal of captured state, not string match).

### Resolution conditions
- **QA-007 resolved** when, for every level and renderer, the set of exported node ids and edge/aggregate ids equals the set drawn on screen at export time (compared structurally from the snapshot vs scene/RF state), titles/badges present, focus/theme match, in at least one real-app run per renderer.
- **QA-013 resolved** when the camera transform, Layout Profile, layout coordinates, level/policy, groups, selection and focus are deep-equal before/after export in G2/G6 on both renderers, and no camera compensation event fires during export.
- Not accepted as evidence: substring presence, file size, single-run success.

## Decisions needing approval
- D1 Backend: F2 now + vector SVG/HTML on one snapshot, DOM SVG as fallback (recommended).
- D2 PNG in scope? (recommend defer)
- D3 Export Inspector as transient overlay with `returnTo` rather than exclusive mode.
- D4 Graph Data schema v2 breaking change from `codegraph.flow.v1` (no repo consumers; external consumers unknown).
- D5 Stable alias for ids outside the workspace root (externals).
- D6 Provenance via `vscode.git` API; behaviour when the Git extension is disabled.
- D7 Defaults: source text and runtime values off; absolute paths never exported.
- D8 Keep the old dropdown until B3 lands.

## Carried items
QA-007/013 release-blocking until B1/P24-C evidence; single unresolved P20-G Runtime cancellation observation; React Flow F6 screen-verification gap.
