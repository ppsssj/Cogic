# Post-study state: integrated status (branch `feat/post-study-preparation`)

Written from the records in this folder; each claim names its source. Nothing here changes the frozen v0.3.0, its VSIX or the research results; `main` is not merged; no release was made; the default Semantic Zoom policy is still `fixed`.

## 1. What exists beyond v0.3.0 (50 commits)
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
| Unit / host tests | 663 passing (host suite) at cb902f3; 288 in the focused subset after the React Flow work; lint baseline unchanged (93 / 7 warnings, 0 errors) | this run |
| Stage 3 (WebGL, D2): camera 11/11, navigation 13/13, Architecture Health, Graph Debugger (endpoints), SVG/JPG/JSON/HTML export, 8 integration checks | PASS | `B7-STAGE3-RESULTS.md` |
| AH-LABEL-01 | 9/9 | `B7-AH-LABEL-01.md` |
| COMP-S3 | relation sets identical to v0.3.0 analyser (3 jobs), ACC-02 12/12 exact before and after, cache on/off identical, Hono case recovered 85:44 / 87:42 / 94:30 | `COMP-S3-POST-STUDY.md` |
| Large graph (650 generator project, one run per policy) | same frame-time class; D2 heap flat after forced GC (74 -> 75 MiB over 120 show/hide) | `LARGE-GRAPH-PILOT.md` |
| React Flow D2: first frame, Multi-Focus/Detail (260x137, 260x120), hide releases Focus, canonical restore, Wipe | 4/4 + 4/4 smokes | `REACTFLOW-GAP.md` |
| WebGL regression after the React Flow changes | click/wipe 24 PASS, focus-release 13/13 | this run |

## 4. NOT verified / not done (not counted as passed)
- Hono and the all-groups-open 650 state in WebGL (functional and performance); layout/routing time split, GPU/CPU, texture cost, run-to-run variance.
- The known-limitation re-check list (D-FRAME-01, centred-label detour fallback, leader under another label, high-zoom click feel, simultaneous wipes of several groups, long member signatures, label relayout during Detail).
- React Flow: route protection around the centred label (reported, not measured), zoom scaling of the centred label (not implemented), edge-label tiers, rapid repeated wipe clicks, search / filter / Root / Depth / Architecture Health / Graph Debugger / Export under D2, Detail line appearance on a screenshot, renderer switch and compatibility-mode entry.
- Graph Debugger Compare, Runtime and path Explore; HTML export contents; JPG pixels. Trace Mode has no entry point in this build (constant false state): recorded as unsupported, not revived.
- The automated pass of the source-jump check for COMP-S3 (the editor positions were read in one run; a later full run hung in the tab switch of the harness).
- A new COMP-S3 evaluation run: the frozen 16/19 is untouched and was not re-scored.

## 5. Known differences and limitations
- D2 and React Flow: the centred label is not zoom-scaled; the wipe animates cards only (not group body, label, edge fade); React Flow's culling is off under D2 (all drawn nodes in the DOM).
- Initial camera of React Flow under D2 is framed for the smaller pane (Fit Graph centres it).
- The Show state of a group is keyed by path and survives Generate and Root Select (Focus does not); a filter that hides a focused card leaves its entry in the Focus bar. Both are current policy (author decision).
- Payload grows 15-18 % with `sites[]` (repeated file path); cold analysis time unchanged.

## 6. Frozen study vs this branch
v0.3.0 (tag, `C:\dev\cogic-v030`, VSIX) unchanged. Differences: the policies and D2 above (all behind hidden settings except `sites[]`, which is always produced), `GraphEdge.sites` / `siteCount` (optional), Graph Data export fields `sites` / `siteCount` (optional, schema id unchanged), React Flow behaviours under D2.

## 7. Decisions the author still owns
1. Whether D2 becomes the default policy (nothing was changed; needs the unverified list in 4 closed first).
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
