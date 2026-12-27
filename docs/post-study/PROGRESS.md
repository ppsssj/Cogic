# Post-study autonomous run: progress and recovery

Branch `feat/post-study-preparation`. Not done by design: main merge, Marketplace release, version number change, default policy change, edits to frozen research or v0.3.0. Integrated state: `POST-STUDY-STATUS.md`.

## Done (record; commit)
- Stage 3 closed: `B7-STAGE3-RESULTS.md` (5566d12). AH-LABEL-01 verified, no product change: `B7-AH-LABEL-01.md` (04d7652).
- COMP-S3 call sites `sites[]` implemented (cb902f3) and finally verified (a472229): `COMP-S3-POST-STUDY.md` (18/19 facts by the tool, T1 stays IDE-assisted; exact source jumps checked against the text; omitted-site note visible).
- Formal large-graph run, fixed vs D2, 650 project and Hono cd50668, 3 repetitions: `LARGE-GRAPH-FORMAL.md` (d101fc8). Earlier pilot: `LARGE-GRAPH-PILOT.md`.
- Known limitations re-check: `KNOWN-LIMITS-RECHECK.md` (2688983, 9f7506b): Fit Graph floor fixed for D2 (0.04), last-resort leader for labels, D-FRAME-01 not reproduced (stays open).
- React Flow under D2: `REACTFLOW-GAP.md` - first frame (bdb98aa), Focus scope/bar/Detail (1f2dd5a), centred label (07736e0, 8e0b989: file AND folder groups centred, measured dx=dy=0), Wipe incl. group look (dc611d7, 4e615f0), Symbol label policy (4e615f0). Smokes: focus 4/4, wipe 4/4, centre 3/3.
- WebGL regression after all of the above: click/wipe 24 PASS, focus-release 13/13, camera 11/11.

## Next (in this order)
1. React Flow navigation/tools smoke `e2e/b7-adaptive/reactflow-d2-nav-smoke.mjs` (last run 11/15; the 4 failures were harness expectations): N6 open Architecture Health WITHOUT a selection and zoom in 10 wheel steps, then read `.react-flow__edgelabel-renderer > *` (the probe `dependency x1` was found that way); N14 read the symbol count from the Export dialog ("N symbols") per depth instead of counting groups (the Auto layer changes with the depth); N11/N12 follow from N14. Manual View buttons are disabled on React Flow by design (Auto only).
2. React Flow: measure that routes keep clear of the centred label (the protected region is reported to `setCenterLabels`; no DOM measurement of routes yet); Detail line appearance on a screenshot; rapid repeated clicks during the wipe.
3. Graph Debugger Compare, Runtime, path Explore; HTML export contents; JPG pixels (Stage 3 unverified).
4. Whole-analysis accuracy after COMP-S3 (ACC-02 was run: 12/12 before and after; add the Cold/Warm timing comparison and the GraphPayload/export compatibility note).
5. Renderer switch and WebGL compatibility-mode entry (if automation is blocked, record why). Trace Mode: no entry point, record as unsupported.
6. Update `POST-STUDY-STATUS.md` (it still lists items now done), release checklist, release-note draft. Survey: no data file in the repository, leave pending.

## Resume
```
cd C:\dev\Cogic; git status; git log --oneline -8
npm run build:all
npx mocha --ui tdd out/test/callSites.test.js out/test/p18dFollowup.test.js out/test/centerLabelRouting.test.js
```
Harness (outside the repo, copies in `e2e/b7-adaptive/`): `C:\dev\cogic-vscode-sandbox\tools`. Pattern: `s3a.mjs` prelude + `parts/<name>-body.txt`; run `node sX.mjs <policy> <outDir> '<adaptiveParams json>' <depth>` with env `NOVIDEO=1 DY=60 WORKSPACE=<dir> ROOT_FILE=<quick-open text> ROOT_ROW=<row text> [RENDERER=reactflow]`. Workspaces: demo `C:\Cogic\docs\demo-workspace`, 650 project `C:\dev\work\fixture-650`, Hono `C:\dev\work\hono-w2` (commit cd50668), call-site cap fixture `C:\dev\work\fixture-sites`. Analyzer comparison scripts: `docs/post-study/comp-s3-tools/`.
D2 hands-on window: `cd C:\dev\cogic-vscode-sandbox\tools; $env:MODE='d2'; $env:PORT='9335'; node interactive-setup2.mjs` (delete `user-data-d2\User\workspaceStorage` first if the layout is stuck).

## Harness cautions (not product defects)
Window too small: buttons outside the viewport (use dispatchEvent); the focus button is "Clear focus"; Auto + Fit resets manual Show (layer change); a card click moves the camera (Fit between clicks); the start click at the canvas corner can select/show/focus a group under D2 (clear the start state before measuring); a throttled window gives ~1 s frames (discard and repeat); in node `-e`/template strings backslash regexes get mangled (use heredoc files and String.raw); `pkill -f` can kill the shell (use PowerShell with a command-line filter); node's `/tmp` is `C:\tmp` on Windows.
