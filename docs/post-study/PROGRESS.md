# Post-study autonomous run: progress and recovery

Branch `feat/post-study-preparation`. Not done by design: main merge, Marketplace release, version number change, default policy change, edits to frozen research or v0.3.0.

## Done
- Stage 3 closed (record `B7-STAGE3-RESULTS.md`; unverified items listed there stay unverified).
- AH-LABEL-01 verified in WebGL D2 + SVG export, no product change (`B7-AH-LABEL-01.md`, commit 04d7652).
- COMP-S3 call-site preservation implemented and verified (`COMP-S3-POST-STUDY.md`).

- Large-graph pilot (650 generator project, fixed vs D2, one run each): `LARGE-GRAPH-PILOT.md` (D2 heap after forced GC: 74 -> 75 MiB over 120 show/hide clicks, no retained growth in one run).
- React Flow gap table and first probe: `REACTFLOW-GAP.md` (projection, Show/Hide, Focus, Inspector already work through shared code; centred label, route protection and Wipe are WebGL-only; an empty first frame under D2 on React Flow is a new defect).
- React Flow under D2: first frame, Focus scope/bar/Detail, centred label, Wipe (`REACTFLOW-GAP.md`); WebGL regression after them: 24 PASS, focus-release 13/13.
- Integrated state, unverified list, decisions, release checklist: `POST-STUDY-STATUS.md`.

## Current / next (in order)
1. Commit COMP-S3 (analyzer sites, Inspector list, export, tests, docs).
2. Large graph (Hono `cd50668` at `C:\dev\work\hono-w2`, the 650-node fixture): function and performance pilots, fixed vs D2 on this PC only.
3. Known limitations re-check (D-FRAME-01, label fallbacks, leaders, high-zoom click, simultaneous wipes, long member signatures, Detail label relayout).
4. React Flow synchronisation: follow the order in `REACTFLOW-GAP.md` (empty first frame, verify shared items, centred label, Wipe), then integration regression.
5. Stage 3 unverified items (Graph Debugger Compare / Runtime / Explore, HTML and JPG content), Trace Mode (no entry point: record as unsupported).
6. Final integrated document and release checklist.

## Resume
```
cd C:\dev\Cogic && git status && git log --oneline -8
npm run build:all && npx mocha --ui tdd out/test/callSites.test.js
cd C:\dev\cogic-vscode-sandbox\tools   # harness: s3a (camera) s3n (navigation) s3t (tools) s3i (integration) s3e (exports) s4 (AH-LABEL-01) s5 (COMP-S3)
$env:NOVIDEO=1; $env:WORKSPACE='C:\dev\Cogic\docs\demo-workspace'; node s3a.mjs adaptive ..\recordings\b7\x '{"fixedGeometry":"d2"}' 3
```
D2 hands-on window: `cd C:\dev\cogic-vscode-sandbox\tools; $env:MODE='d2'; $env:PORT='9335'; node interactive-setup2.mjs` (delete `user-data-d2\User\workspaceStorage` first if the layout is stuck).

## Latest commit
See `git log -1`; each section above names the commit that closed it.
