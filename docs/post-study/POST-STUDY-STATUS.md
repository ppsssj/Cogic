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
| Compare with a real observation (Observe Start–End), fixture begin->middle->finish | Static + Runtime 2, Static Only 0, Runtime Only 0 on WebGL D2, WebGL fixed and React Flow D2 (expected 2/0/0) | `BASELINE-FINAL.md` section 2 |
| Cold / Warm analysis before vs after COMP-S3 (6 alternating runs, 3 projects) | cold and warm unchanged within run-to-run range; same edges; payload +15-18 % | `BASELINE-FINAL.md` section 3 |
| React Flow rapid wipe clicks, Reduced Motion, long class signature, edge labels | 5/5 after a leak fix; 0 label overlaps; both renderers ellipsize | `BASELINE-FINAL.md` section 4 |
| Renderer switch and compatibility mode | live WebGL -> React Flow -> WebGL on one graph under D2 (setting flipped in the profile): 25 nodes both ways, the 2 shown cards kept, toolbar kept (4/4); fatal WebGL faults (`chunk`, `create`, `scene`) fall back to React Flow with 25 nodes and no live renderer left (3/3) | `e2e/b7-adaptive/renderer-switch-d2-smoke.mjs`, `MODE=fault` |
| WebGL regression after the React Flow changes | click/wipe 24 PASS, focus-release 13/13, camera 11/11 | this run |

## 4. Remaining items, classified (details: `BASELINE-FINAL.md`)
**Blocks a release (must fix): none known at this HEAD.** Defects found in the last stretch were fixed: card box with Detail and Symbol click zoom-out on React Flow (a4602f5), leaked wipe ghosts after rapid clicks on React Flow (2b72971).

**Accepted known limits**
- D2 layer switch on a 650-node all-open graph: one transition-start hitch, worst frame 81-133 ms against 55-83 ms fixed (sections 1 of `BASELINE-FINAL.md`); no sustained slowdown.
- React Flow: no edge fade in the wipe, no label leaders / tiered placement, zoom-scaled centred label only as CSS, culling off under D2, long member names cut shorter than on WebGL.
- Show state of a group survives Generate / Root Select; a filter that hides a focused card leaves its Focus entry (current policy).
- D-FRAME-01 original portrait case not reproduced (open, not solved); "leader starts under another label" not separately measurable.
- Trace Mode has no entry point (unsupported, not revived).
- Payload +15-18 % with `sites[]` (no time effect measured).

**Post-baseline candidates**
- Remove the D2 transition-start hitch (split the data swap from the first rebuilds / refine at idle) after a webview-process profile.
- Layout / projection split, GPU memory and texture cost (not measured).
- React Flow: edge fade, label placement parity, centred label zoom scaling.
- Survey mapping (no survey data in this repository; the author will provide it).

## 5. Known differences and limitations
- D2 and React Flow: the centred label is not zoom-scaled; the wipe animates cards only (not group body, label, edge fade); React Flow's culling is off under D2 (all drawn nodes in the DOM).
- Initial camera of React Flow under D2 is framed for the smaller pane (Fit Graph centres it).
- The Show state of a group is keyed by path and survives Generate and Root Select (Focus does not); a filter that hides a focused card leaves its entry in the Focus bar. Both are current policy (author decision).
- Payload grows 15-18 % with `sites[]` (repeated file path); cold analysis time unchanged.

## 6. Frozen study vs this branch
v0.3.0 (tag, `C:\dev\cogic-v030`, VSIX) unchanged. Differences: the policies and D2 above (all behind hidden settings except `sites[]`, which is always produced), `GraphEdge.sites` / `siteCount` (optional), Graph Data export fields `sites` / `siteCount` (optional, schema id unchanged), React Flow behaviours under D2.

## 7. Decisions the author still owns
1. Whether D2 becomes the default policy. **Recommendation: not as the default yet; keep it as the opt-in hidden policy.** Evidence: on the 650-node all-open graph pan/zoom and D2's own operations are in the same frame class as fixed (p95 about 16.8 ms, max 100 ms for show/focus/release/hide), heap flat, GPU process CPU lower (2.7 vs 3.2 %), Compare/Graph Debugger/export/renderer switch behave the same - but each layer change costs a transition-start hitch (worst frame 81-133 ms against 55-83 ms), 7 frames over 100 ms against 1 in the formal run, and the interaction design is the part the survey will reshape. Revisit after the survey-based redesign and the hitch work.
2. Whether to compress `sites[]` (file once per edge) to cut the payload growth.
3. Whether the Show state should reset on Generate / Root Select; whether a filter should release the Focus of cards it hides.
4. Whether React Flow should get zoom-scaled centred labels and a body/edge wipe, or stay at the documented differences.
5. Release timing; version number; Marketplace.

## 8. Release checklist (paused: the current goal is a development baseline for the survey-based redesign; nothing below was done)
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
