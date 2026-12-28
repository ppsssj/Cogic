# Post-study autonomous run: progress and recovery

Branch `feat/post-study-preparation`. Not done by design: main merge, Marketplace release, version number change, default policy change, edits to frozen research or v0.3.0. Integrated state: `POST-STUDY-STATUS.md`.

## Done (record; commit)
- Stage 3 closed: `B7-STAGE3-RESULTS.md` (5566d12). AH-LABEL-01 verified, no product change: `B7-AH-LABEL-01.md` (04d7652).
- COMP-S3 call sites `sites[]` implemented (cb902f3) and finally verified (a472229): `COMP-S3-POST-STUDY.md` (18/19 facts by the tool, T1 stays IDE-assisted; exact source jumps checked against the text; omitted-site note visible).
- Formal large-graph run, fixed vs D2, 650 project and Hono cd50668, 3 repetitions: `LARGE-GRAPH-FORMAL.md` (d101fc8). Earlier pilot: `LARGE-GRAPH-PILOT.md`.
- Known limitations re-check: `KNOWN-LIMITS-RECHECK.md` (2688983, 9f7506b): Fit Graph floor fixed for D2 (0.04), last-resort leader for labels, D-FRAME-01 not reproduced (stays open).
- React Flow under D2: `REACTFLOW-GAP.md` - first frame (bdb98aa), Focus scope/bar/Detail (1f2dd5a), centred label (07736e0, 8e0b989: file AND folder groups centred, measured dx=dy=0), Wipe incl. group look (dc611d7, 4e615f0), Symbol label policy (4e615f0). Smokes: focus 4/4, wipe 4/4, centre 3/3.
- WebGL regression after all of the above: click/wipe 24 PASS, focus-release 13/13, camera 11/11.

## Done in the last stretch (baseline stage)
- Compare with a real observation 2/0/0 on three configurations; Cold/Warm before/after COMP-S3 unchanged; 650 layer-switch cost split (no optimisation: hitch needs a webview profile); React Flow rapid-click ghost leak fixed (2b72971); Reduced Motion, long class signature, edge labels checked. Record: `BASELINE-FINAL.md`; classification of what remains and the D2 recommendation: `POST-STUDY-STATUS.md` sections 4 and 7.

## Next
Goal changed: this branch is the stable development baseline for the survey-based redesign (no release work). Wait for the author's survey analysis; open items are in `POST-STUDY-STATUS.md` section 4.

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
