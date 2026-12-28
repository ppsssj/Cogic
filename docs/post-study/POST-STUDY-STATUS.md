# Post-study state: integrated status (branch `feat/post-study-preparation`)

Written from the records in this folder; each claim names its source. Nothing here changes the frozen v0.3.0, its VSIX or the research results; `main` is not merged; no release was made; the default Semantic Zoom policy is still `fixed`.

## 1. What exists beyond v0.3.0
- **Semantic Zoom policies** (hidden settings): `fixed` (default), `density` (B6), `adaptive` with `fixedGeometry` `d1` / `d2`. D2 = Visibility-based Semantic Zoom: every layer is drawn on the Symbol layout's geometry; a layer only chooses which nodes exist for the renderer. (`B7-VISIBILITY-ZOOM.md`)
- **Focus Detail** and Multi-Focus, collision-free layout, canonical restore (`B7-FOCUS-DETAIL.md`); a shown Symbol is drawn and focused by what it is, not by the global layer.
- **Group Hidden/Show** by clicking the group, **Wipe Reveal** (350 ms in-out cubic, Hidden right to left, Show left to right, continue from the current boundary), group-click camera (180-450 ms), Symbol click camera (zoom >= 1.2, one move).
- **Label work**: centred group labels protect routes (labels mode, chained detours), edge labels (drawn size, relaxed end distance, repair, Focus first, two-line form, leaders).
- **Manual Hidden releases the selection and Focus inside the group.**
- **COMP-S3**: optional `GraphEdge.sites[]` (calls, constructs, dataflow call sites, cap 50 + `siteCount`) in the analyser, Inspector (list, exact line/column jump) and Graph Data export (`COMP-S3-POST-STUDY.md`). The only Analyzer / GraphPayload change, approved for that purpose.
- **React Flow under D2**: first frame, Focus scope and bar, Focus Detail card, centred label, Wipe (`REACTFLOW-GAP.md`).

## 2. Defects resolved (with where it is recorded)
Compact card / no Detail for Symbols shown at File/Folder layer (8ec3259); route through a centred label with several labels in a row (f6030a9); Hidden left the Focus of hidden cards (e5200b6); AH-LABEL-01 verified resolved (04d7652, fix f6520a3); React Flow empty first frame (bdb98aa); no Focus / Detail on React Flow (1f2dd5a); the COMP-S3 call-site loss (cb902f3).

## 3. Verification state
| Area | Result | Record |
|---|---|---|
| Unit / host tests | 663 passing (host suite); lint baseline 93 / 7 warnings, 0 errors | this run |
| Stage 3 (WebGL, D2): camera 11/11, navigation 13/13, tools, 8 integration checks, export formats 4/4 | PASS | `B7-STAGE3-RESULTS.md` |
| AH-LABEL-01 | 9/9 | `B7-AH-LABEL-01.md` |
| COMP-S3 | relation sets identical to v0.3.0 analyser (demo 42, Hono cookie 64, hono-base 166), ACC-02 12/12 before and after, cache off/cold/warm identical; **new evaluation 18/19 facts recovered by the tool** (T1 stays IDE-assisted; the frozen 16/19 is untouched, single AI evaluator); source jumps exact (Hono 3/3, 62-call fixture: 8 shown, "+12 more not listed (62 in all)") | `COMP-S3-POST-STUDY.md` |
| Large graph, formal, 3 repetitions each (650 project all-open 363 nodes / 1266 relations; Hono all-open 171 nodes / 517 relations) | same frame-time class (p95 about 16.8 ms); D2 layer switches have a worse worst frame (117-150 ms vs 67-117 ms); D2 operations no sustained slowness (max 100 ms); heap flat after forced GC (75 / 76 MiB) | `LARGE-GRAPH-FORMAL.md` |
| Known limitations (7) | see `KNOWN-LIMITS-RECHECK.md`: 2 defects found and fixed, 1 not reproduced (stays open), 4 pass | same |
| React Flow under D2 | Focus 4/4, Wipe 4/4, centre 3/3, navigation/tools 15/15 (Inspector, source, search, filter, AH, Graph Debugger endpoints, SVG, depth, Root); route protection measured: 0/35 (File) and 0/25 (Folder) routes cross a label block, control without protection 18 and 8; two defects found on review and fixed (card box grows with its Detail; Symbol click no longer zooms out) | `REACTFLOW-GAP.md` |
| Graph Debugger | path Explore + a real Node debug session (pause, step, Follow, Return to frame, Fit): 8/8 on WebGL D2, WebGL fixed and React Flow D2; the repo suite `MODE=graphDebugger` (static path exploration, Inspector/canvas sync) passes under D2 and fixed | `e2e/b7-adaptive/debugger-runtime-d2.mjs` |
| Exports (D2, Multi-Focus with two Detail cards) | JPG 2611x3065 decoded and looked at: groups, both Detail cards, edges and labels drawn; HTML report: title, Graph / Analysis / Source references / Provenance / Privacy sections, 2 tables, one inline SVG, no external references, no local path; JSON display holds exactly the 4 drawn cards and 2 focused ids; state unchanged after export | `B7-STAGE3-RESULTS.md`, `recordings/b7/s3e` |
| Renderer switch and compatibility mode | live WebGL -> React Flow -> WebGL on one graph under D2 (setting flipped in the profile): 25 nodes both ways, the 2 shown cards kept, toolbar kept (4/4); fatal WebGL faults (`chunk`, `create`, `scene`) fall back to React Flow with 25 nodes and no live renderer left (3/3) | `e2e/b7-adaptive/renderer-switch-d2-smoke.mjs`, `MODE=fault` |
| WebGL regression after the React Flow changes | click/wipe 24 PASS, focus-release 13/13, camera 11/11 | this run |

## 4. NOT verified / not done (not counted as passed)
- **Graph Debugger Compare with real counts**: Compare opens, but the relation counts stay "—" until "Observe Start–End" is armed; that scenario (repo P24B in `e2e/webgl-compare/run.mjs`, inside `dapCanvas`) was not run under D2. The repo's `MODE=runtime` and `MODE=switch` suites fail on both policies for stale harness reasons (they expect a layer / a Hono state that Auto no longer starts in): not used as evidence.
- Cold/Warm: cache off/cold/warm outputs are identical; a fresh timing comparison after COMP-S3 was not re-run (earlier: cold analysis time unchanged, payload +15-18 %).
- Layout/routing time split, GPU memory / textures, the P18 expanded 659-node state.
- React Flow: edge fade during the wipe (not implemented), rapid repeated wipe clicks and Reduced Motion (not measured), Detail line look beyond one screenshot, zoom-scaled centred label (CSS only).
- "Leader starts under another label" and D-FRAME-01 original portrait case: not reproduced / not separately measurable.
- Trace Mode has no entry point in this build (constant false state): recorded as unsupported, not revived.
- Survey mapping: no survey data in the repository.

## 5. Known differences and limitations
- D2 and React Flow: the centred label is not zoom-scaled; the wipe animates cards only (not group body, label, edge fade); React Flow's culling is off under D2 (all drawn nodes in the DOM).
- Initial camera of React Flow under D2 is framed for the smaller pane (Fit Graph centres it).
- The Show state of a group is keyed by path and survives Generate and Root Select (Focus does not); a filter that hides a focused card leaves its entry in the Focus bar. Both are current policy (author decision).
- Payload grows 15-18 % with `sites[]` (repeated file path); cold analysis time unchanged.

## 6. Frozen study vs this branch
v0.3.0 (tag, `C:\dev\cogic-v030`, VSIX) unchanged. Differences: the policies and D2 above (all behind hidden settings except `sites[]`, which is always produced), `GraphEdge.sites` / `siteCount` (optional), Graph Data export fields `sites` / `siteCount` (optional, schema id unchanged), React Flow behaviours under D2.

## 7. Decisions the author still owns
1. Whether D2 becomes the default policy (nothing was changed). Recommendation: not yet - D2 layer switches have a worse worst frame than fixed on large graphs, and Compare with real observations is unmeasured under D2.
2. Whether to compress `sites[]` (file once per edge) to cut the payload growth.
3. Whether the Show state should reset on Generate / Root Select; whether a filter should release the Focus of cards it hides.
4. Whether React Flow should get zoom-scaled centred labels and a body/edge wipe, or stay at the documented differences.
5. Release timing; version number; Marketplace.

## 8. Release checklist (nothing below was done)
- [ ] Close the unverified list in 4 (or accept it in writing).
- [ ] Decide the default policy and the settings documentation.
- [ ] Update README / user docs: Semantic Zoom policies and Hidden/Show/Wipe, Focus Detail, call sites in the Inspector, export fields.
- [ ] Version bump, CHANGELOG, `npm run test:vsix`, VSIX build and verify.
- [ ] Merge to main after review; tag; Marketplace publish.

## 9. README / docs candidates
D2 interaction guide (click semantics: hidden group select+show+focus, shown group header hides and releases its Focus, Ctrl/Cmd multi-focus); relation call sites in the Inspector; Graph Data `sites` field description.

## 10. Draft release notes (next release, not published)
Semantic Zoom (experimental settings): visibility-based layers keep one geometry; click a group to show or hide what it holds; focused Symbols expand to parameters and return types; edge labels and group labels avoid each other. Relations now remember every place they are written: the Inspector lists the call sites and opens each exactly; Graph Data exports them. React Flow follows the same behaviour with the documented differences.

## 11. Survey feedback mapping
No survey data file was found in this repository; the mapping is therefore not written (stated rather than invented).
