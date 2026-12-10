# P24-B Implementation Report (B1–B9)

Branch `feat/p22-unified-graph-debugger`, Draft PR #115. Design baseline: P24-A (`8cd55b3`). Implementation tip validated in CI: `ae02a55`.
P24-B9 ("Implementation Closure") is included. **P24-C (full verification) has not been started.** No README update, GIF re-recording, merge or deploy was done.

Evidence legend: **CI-real** = ran in the real VS Code + Cogic webview on the GitHub runner (Linux, SwiftShader software GL, not a hardware GPU). **Unit** = Node tests. **Not verified** = said so explicitly in §9.

---

## 1. D1–D8 outcomes

| # | Decision | Outcome |
|---|---|---|
| D1 | Re-apply the F2 fix, reuse the JPG path, vector SVG + standalone HTML from one snapshot | **Done.** B1 removed the export-driven semantic suspension, focus pause and live label-placement switch. The WebGL JPG snapshots the current state directly. The WebGL SVG is now a **vector** SVG painted by the scene's own painters into a recording `CanvasRenderingContext2D` (`SvgContext`), so there is no second renderer. The DOM SVG remains only as a fallback / for React Flow. |
| D2 | No PNG | Not added. |
| D3 | Export Inspector = transient overlay that restores the previous Inspector | **Done.** The underlying Inspector, Graph Debugger and Architecture panels stay mounted (`display:none` + `inert`) so state and effects survive; closing Export restores the previous Inspector open/closed state. Opening it does not start or stop Runtime Observation. |
| D4 | Graph Data v2, document v1→v2 | **Done** (schema `cogic.export.v2`). Differences in §3.3. v1 leaks were not kept. |
| D5 | Collision-free deterministic aliases for ids outside the workspace | **Done** (`PortableIds`): root-relative ids, `@rN/` aliases for multi-root, `external/<hash>/<name>`, `~n` suffix on collision. One mapping is shared by SVG attributes, report and JSON (Unit test: ids in the picture equal ids in the snapshot). |
| D6 | `vscode.git` API provenance, Export works without Git | **Done.** Host side, no shell, no network. CI-real runs with Git enabled (real repo + a credential-bearing remote) and with Git disabled (DAP harness: "unavailable" and the export still saves). |
| D7 | Source text and runtime variable values excluded by default; absolute paths removed | **Done for paths.** Source text and runtime variable values are **not implemented at all** (no such data is in the payload, and no option is shown). This is a scope decision (H): a future "include" option is possible but not built. The Inspector states what is never included. |
| D8 | Keep dropdown until the Inspector is done, then replace it | **Done.** Toolbar Export now toggles the Inspector; the dropdown is removed. |

Deviations from the P24-B design contract are in §9.3.

---

## 2. Commits and changed files

```
f92444d  B1   export no longer suspends Semantic Zoom / pauses focus / switches label placement
d7bbd2e  B4   portable id mapping, local path scrubbing, output-boundary escaping (shared, tested)
2ca0429  B5/7 provenance rules (pure, tested); SVG recording context and scene vector export
f432ac0  B5   host-side Git provenance via vscode.git, protocol messages
31e1ed3  B2..B8  snapshot, Graph Data v2, Analysis Report, vector SVG, Export Inspector (overlay), controller
80c9e37  B3   p23qa harness drives the Export Inspector; report verification harness
72ec8b7  B9   build fix, consistent reads, Graph Data presentation model, offscreen DOM export, no forced settle, conservative provenance, harness helper
1e825c0  B9   real-app harness (modes, cancel, Git + hostile fixtures), report verifier, Runtime/Compare in the DAP harness
41d82b7  B9   save-dialog helper (native or quick input), cancel like a user
064595b  B9   icons keep a real Path2D with source string -> vector export works at symbol level
84284cc  B9   home-folder label scrubbing, full titles as <title>, error capture
dd13278  B9   settled-presentation wait, controller behaviour tests, export tests in CI
bdfa8e2/4c33633/675ebd8/…/ae02a55  B9  messages name what changed, narrow layout, coarse RF key, hostile name in the real graph, harness fixes
```

Main files: `src/shared/{exportPortable,exportProvenance,exportSnapshot,exportReport}.ts`, `src/panel/exportProvenanceHost.ts`, `src/shared/protocol.ts`, `webview-ui/src/export/exportController.ts`, `webview-ui/src/components/{ExportPanel,Inspector,CanvasPane,Topbar}.tsx` (+ CSS), `webview-ui/src/webgl/{scene,svgContext,symbolIcons,PixiGraphCanvas}.ts(x)`, `webview-ui/vite.config.ts`, tests `src/test/export*.test.ts`, `webview-ui/scripts/export-controller.test.mjs`, harnesses `e2e/lib/exportInspector.mjs`, `e2e/p24b/run.mjs`, `experiments/p24a/verify-real-reports.mjs`.

---

## 3. Actual Snapshot structure and data flow

### 3.1 Flow (one export request)

1. **Context** is read once from live state (`App.buildExportContext`): graph, revision, depth, mode, filter, selection, analysis results, runtime/compare/architecture summaries, theme. A `stateKey()` (mode, level setting and applied level, filter, search, selection, analysis endpoints and sizes, runtime session and observation sizes, architecture level/policy, theme) is recorded.
2. **Presentation read** (`exporter({format:"presentation"})`, read-only, no drawing): displayed nodes with geometry (x, y, w, h, parent), displayed edges/aggregates with member ids, group expansion (collapsed files/folders), applied level. It is repeated until two reads agree (max 3 s), so a transition in flight is waited for, not forced.
3. **Picture** (SVG/JPG/report) is taken **before any other `await`**. WebGL waits until the scene reports `isSettled()` (no transition, camera animation, route refinement or pending rebuild; max 6 s) and never forces it.
4. **Git provenance** (host, async, ≤10 s, cancellable).
5. **Consistency check**: `stateKey()` and the presentation key must equal their step-1 values; the graph revision must be unchanged. Otherwise the export aborts with a message naming what changed (`app state: …` / `canvas state: …`) and **nothing is saved**.
6. Build the snapshot (`buildExportSnapshot`) with one shared `PortableIds`, serialise (JSON / report HTML), run the **final privacy gate** (`findLocalPaths`) over the finished artifact, then hand it to the host save dialog.

Graph Data (JSON) uses steps 1, 4, 5, 6 only: **no picture is produced**.

### 3.2 `cogic.export.v2` (top-level)

`schema, title, exportedAt, cogicVersion, identity{graphRevision, graphDepth, runtimeSessionId?, analysisAt}, scope{mode, renderer, semanticLevel, semanticSetting, filter, searchQuery, rootTarget, roots, analysisKind, nodes, edges}, graph{nodes, edges}, presentation{theme, focusedIds, collapsedFiles, collapsedFolders, display{nodeIds, nodes[id,kind,x,y,w,h,parent], edges[id,source,target,kind,members]}}, analysis{static?, observation?, architecture?}, provenance{included, state, summary, repos, counts, files, notices}, privacy{sourceTextIncluded:false, runtimeValuesIncluded:false, …}, limitations[]`.
Real example: `docs/p24/p24b-samples/explorer-folder.json`, `architecture.json`, `p24b-runtime.json`.

### 3.3 v1 → v2 (migration)

`codegraph.flow.v1` was `{schema, exportedAt, ui{filter, depth, search, rootTarget, selection, inspector placement/size}, activeFile{uri: file://…}, analysisMeta, graph}` with the raw payload.

| Change | v1 | v2 |
|---|---|---|
| Ids, paths, signatures | absolute local paths everywhere | root-relative / `@rN/` / `external/<hash>/<name>`, free text scrubbed |
| `activeFile.uri` | `file://` absolute URI | removed |
| `ui.inspector.*` | placement, width, height | removed (UI chrome, not analysis) |
| Display model | not present | `presentation.display` with geometry, aggregates, group expansion |
| Analysis | not present | static paths, observation counts, architecture metrics (per mode) |
| Provenance | none | per-file state + commit + sanitised remote |
| Limits | none | `limitations[]`, `privacy` block |

Consumers of v1 must switch on `schema`. Ids are **not** compatible between v1 and v2 (v1 ids contained absolute paths); a consumer that joins v1 ids with v2 ids must map through the relative path.

---

## 4. The Export Inspector

Screens (real, CI-real, WebGL, VS Code dark): `docs/p24/p24b-samples/export-inspector-explorer-symbol.png` (wide, right placement), `export-inspector-static.png`, `export-inspector-narrow.png` (760 px window, bottom placement).

Behaviour: scope summary and a per-mode limitation note; outputs **Graph Snapshot** (SVG/JPG), **Analysis Report** (HTML), **Graph Data** (JSON); only valid options per output; "Include source provenance" applies to SVG/report/JSON and not to JPG; a standing note says source text and runtime values are never included and other text is not anonymised; phases (Reading Git → Drawing → Preparing → Waiting for the save dialog) instead of percentages (not measurable); **Cancel is enabled only during the Git lookup** (drawing/encoding are synchronous and not cancellable, and the UI does not claim otherwise); a cancelled save dialog is not an error (CI-real: no file, no error shown, the next export works).

Found and fixed during B9 via the real screenshots: in the bottom placement the panel inherited the horizontal strip layout and overflowed (852 px in a 351 px viewport). It now scrolls vertically; the harness asserts panel width ≤ viewport (CI-real PASS, 308 px in 351 px).

Not checked: light theme and high-contrast themes visually (only the default dark theme was captured); keyboard operation beyond what native radios/buttons give (focus-visible styles exist; no scripted keyboard test).

---

## 5. Real outputs (from the real app)

All files below were written by the real extension through the real save path, then opened in Chromium. Folder: `docs/p24/p24b-samples/`.

| Mode (WebGL) | SVG | JPG | HTML report | JSON |
|---|---|---|---|---|
| Explorer / folder | 25.6 KB | 143 KB | 63 KB | 45 KB |
| Explorer / file | 47 KB | 260 KB | 85 KB | 48 KB |
| Explorer / symbol | 276 KB | 690 KB | 313 KB | 70 KB |
| Focus (single) | 231 KB | 215 KB | 269 KB | 46 KB |
| Multi-Focus | 277 KB | 716 KB | 315 KB | 70 KB |
| Static | 228 KB | 183 KB | 266 KB | 45 KB |
| Architecture | 230 KB | 164 KB | 269 KB | 50 KB |
| Runtime (real DAP) | 49 KB | 119 KB | 62 KB | 10 KB |
| Compare (real DAP) | 49 KB | 121 KB | 63 KB | ok |

(Sizes from the harness at `bdfa8e2`; same code paths in the final tip. Symbol-level SVG was 5.36 MB with the DOM exporter before B9 and has `foreignObject`; the vector SVG is ~275 KB with none.)

Samples committed: `explorer-folder.{svg,jpg,html,json}`, `static.html`, `architecture.json`, `p24b-runtime.{html,json}`, `p24b-compare.{html,svg}`, plus result files.

Runtime example (`p24b-runtime.json`): `observation{status:"Observing", captureMode:"user-stepped-stops", snapshots:2, matchesStatic:1, runtimeOnly:0, staticOnly:8, possiblyObservedStaticRelations:0, unresolvedObservations:2, kind:"observed-stack-samples", completeTrace:false}`; limitations: *"Runtime content is a set of observed stack samples; it is not a complete execution trace."* Compare: *"'Static Only' means no observation matched it; it does not mean the relation is not executable."* and *"Relation counts and observation counts are reported separately and must not be added together."*

React Flow renderer: SVG/report are produced by the DOM exporter (`foreignObject`, selection inside the picture not available) — see §9.3.

---

## 6. Optimizations and guards reused

* WebGL JPG: existing `exportJpeg` snapshot path (P16/P23), unchanged except that it no longer forces a transition/camera/route finish.
* Canonical route geometry (P18-C1 `routes.get(id).geometry.cmds` → `commandsToPath`) and the scene's own painters (`paintCode`, `paintHeader`, `paintBox`, `paintAggregateBadge`, `paintEdgeLabel`, icon painters) — no second drawing implementation.
* Existing guards kept: `exporting` flag semantics, `EXPORT_PADDING`, export trace marks, the lazy `html-to-image` import (DOM fallback only), F1 world-centre resize preservation (Inspector open/close).
* Memory-protection thresholds in the harnesses were not lowered (CI `COGIC_E2E_MIN_FREE_MIB=1000`, local 1500).
* No unconditional deep copy of the live graph: the snapshot builds new objects only for the fields it emits (mapped ids, scrubbed text); it was not measured against a copy-everything alternative.

---

## 7. QA-007 / QA-013

* **Cause (QA-013, "export changes the level/camera"):** the old export set `semanticSuspension "export"`, which re-applied the level and triggered camera compensation, and paused Focus / switched label placement. B1 removes all three. CI-real before/after evidence: G2/G6 (camera preserved after SVG/JPG) failed before B1 on WebGL and **PASS at folder, file and symbol after**, and still PASS at the final tip. The controlled "is camera compensation called" instrumentation requested in B1 was **not** added; the evidence is the before/after outcome of the one change, not a call count.
* B9 additionally removed the remaining live mutations: no forced `finishTransition()`/camera/route completion; React Flow export now draws into a hidden second React Flow tree instead of switching the live DOM to render-all and rewriting inline sizes.
* Both stay **release-blocking until P24-C**, as instructed.
* G1 (all on-screen titles in the SVG) PASS at all three WebGL levels at the final tip (37/37 at symbol). G5 (unchanged) still FAILs at file level because it compares the JPG, which has 96 px padding per side, with tight bounds; G5b (padding-aware, 2 %) PASS at all levels. G5 was **not** weakened.

---

## 8. Provenance and privacy policy

### 8.1 Provenance
Host collects through `vscode.git` only: repo root, HEAD commit, remote names/URLs, change lists, tracked check via `getObjectDetails("HEAD", path)` (local object lookup, cap 2000 files). No shell, no network, no fetch/push. A `GitTracker` starts watching HEAD/working-tree changes when the panel opens.

States per file: `verified | unverified | local-only | modified | unavailable`; overall = most conservative. A source link is built only when the file matches its commit and the remote is a validated GitHub `https://github.com/<owner>/<repo>` (userinfo, tokens, queries dropped). **A link is not proof the commit is reachable by the reader.**

B9 corrections (D): a clean tree and unchanged HEAD **at export time** no longer count as "matches the analysis". `verified` requires: the host was already watching at `analysisAt` (`trackingSince ≤ analysisAt`), no HEAD change after it, the file was not cleaned/reverted/committed after it (`cleanedAt < analysisAt`), the file's mtime is not after it, no unsaved buffer, tracked, upstream known and not behind. If the Git API cannot say whether a file is tracked → `unverified` (it used to be assumed tracked). `analysisAt` is **when the graph reached the panel**, not when the source was read: a graph restored from an analysis cache cannot be distinguished — a known limit.
Unit-tested: HEAD changed after analysis, revert after analysis, tracking started after analysis, tracked-unknown, local-only, no remote, no upstream, untracked, unsaved. CI-real (Git enabled, remote without upstream): `unverified — no upstream branch to compare with`; Git disabled: `unavailable`.
Not exercised in a real repo: submodule, private repo, non-GitHub remote link suppression (unit only), multi-root.

### 8.2 Privacy
* Ids/paths: root-relative; outside paths hashed (`external/<hash>/<name>`); shortened home-folder canvas labels (`home/<user>/…/x`) become `~/…/x` (real defect found in CI by the leak scan, fixed).
* Escaping per output boundary: XML (controls and bidi marks dropped), JSON-in-HTML (`< > & U+2028/9` escaped), https-only URLs without credentials.
* **Final gate** `findLocalPaths` over the finished artifact; a hit blocks the save ("Nothing was saved").
* HTML: CSP `default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-…'; base-uri 'none'; form-action 'none'`; static sections escaped server-side; viewer script reads embedded JSON via `textContent`.
* **User-included content is not anonymised**: node names, file names and comments are exported as they are (the Inspector says so).
* CI-real scan over every produced artifact (all modes, both renderers, Git on): 0 local-path hits, 0 occurrences of the credential-bearing remote's user or token.

---

## 9. Test results, defects and unverified items

### 9.1 Passing

* **Unit** (`mocha`): exportPortable, exportProvenance, exportSnapshot — 24 passing (hostile corpus, stale revision/multi-root/external ids, 0 dangling references, mode wording, CSP hash equals script, provenance rules incl. the B9 cases, label scrubbing).
* **Workflow unit** (`webview-ui/scripts/export-controller.test.mjs`): 10 passing — view/app/canvas state change during the Git read aborts without saving, regeneration aborts, cancel aborts, call order (presentation → picture → Git → recheck), Graph Data has geometry/collapsed sets/no local path and renders no picture, Git unavailable still saves, one id mapping, a never-settling view is not exported.
* **Build**: `npm run build:all` (webview build, copy, extension compile) passes; webview `tsc -p tsconfig.app.json` clean. (`npm run lint`: 0 errors, 76 warnings; `eslint` on `webview-ui/src` still reports 3 errors that exist on untouched lines in `App.tsx` and are not caused by this work.)
* **CI-real, WebGL** (run 48306124820, `ae02a55`): p24b harness 31 PASS + environment OBS: SVG/JPG/HTML/JSON × {folder, file, symbol, Focus, Multi-Focus, Static, Architecture}; before/after of level, camera viewport, node count, selection and Graph Debugger sizes unchanged for every export; 0 leaks; save dialog cancelled → no file, no error, next export works; narrow layout. p23qa: G1/G2/G5b/G6 PASS at folder, file, symbol; G5 file FAIL (padding artefact, see §7).
* **CI-real, React Flow** (run 48306134117): p24b 19 PASS + OBS; p23qa G1 (case/whitespace-insensitive comparison, see §9.3), G2 PASS (camera unchanged) at all levels.
* **Runtime and Compare, real DAP** (P22 DAP harness): all four outputs exported in both modes, 0 local-path leaks, observation wording present, sizes in §5.
* **Real reports in Chromium** (`verify-real-reports.mjs`, 7 WebGL + 7 React Flow files): no page errors, no CSP violation, no external request, `window.__pwned` unset, no `[onerror]`/`[onload]` elements, CSP meta present; a hostile **file name** (`evil<img src=x onerror=…>&'q.ts`, imported by `main.ts` so it is in the real graph) is present in the artifacts and shown as text, with no raw markup. WebGL reports: node selection shows details, relation filter hides edges, zoom changes, print layout hides the side panel.

### 9.2 Defects found and fixed in B9 (by the real runs)
1. Build failure: `cogicVersion` undefined in `vite.config.ts` (now read from the extension `package.json`).
2. Vector export failed at symbol level ("unsupported Path2D"): the icon path cache did not keep source strings; symbol-level SVG silently fell back to the 5 MB DOM export.
3. Shortened home-folder labels leaked `home/<user>/…`.
4. Node title truncated by an ellipsis was missing from the SVG (G1 caught it); the full title is now a `<title>`.
5. Bottom-placement Export panel overflow.
6. React Flow: spurious "view changed" aborts from DOM-measured sizes in the consistency key (now rounded positions only).
7. Provenance could report `verified` for a revert/commit after the analysis, and assumed "tracked" when the API could not tell.

### 9.3 Deviations from the P24-B design contract, with reasons
* **Contract B (snapshot consistency)**: implemented as *stale rejection*, not an immutable copy. The live scene arrays are not provably immutable, and a deep copy conflicts with contract D. A consistent read is guaranteed by: read once → picture first → recheck → abort. A change that goes out and returns to the same key during the export is not detected (no observed case).
* **Contract A**: the **React Flow DOM is no longer touched** (hidden second tree). The WebGL scene is not touched either. Remaining non-pure parts: (a) opening the Export Inspector resizes the canvas (F1 world-centre handles it; kept separate from the export in the harness); (b) the WebGL JPG path briefly sets the scene's `exporting` flag synchronously and restores it in the same task.
* **Multi-root ids**: the id mapping is fixed before drawing from the single `workspaceRoot` the webview knows; files under other workspace folders get the `external/<hash>/<name>` form (deterministic, collision-free, no local path) rather than `@rN/`. Unit tests of `PortableIds` cover true multi-root with explicit roots.
* **React Flow renderer**: no vector path (not a goal); SVG and report picture come from the DOM exporter (`foreignObject`, no selection inside the picture, ~0.8 MB SVG). Meets the privacy gate; fidelity vs the screen was checked only through G1 text comparison.
* **React Flow G1 comparison** is case- and whitespace-insensitive because the screen uppercases captions with CSS (`text-transform`) and the SVG holds source text split by tags; WebGL keeps the exact comparison. This is a documented harness correction, not a removed assertion; the same hint ("FUNCTION · main.ts:3" vs "function · main.ts:3") is visible in the file.
* **Cancel**: only the Git lookup is cancellable; this is stated in the UI.
* **Percent progress**: not shown (not measurable).

### 9.4 Not verified / still open
* **Light and high-contrast themes**, keyboard-only operation of the Inspector.
* **Existing harnesses updated to the Inspector but not executed**: `e2e/export-viewport`, `e2e/focus-context`, `e2e/dataflow-motion` (run.mjs, release.mjs). They were changed mechanically via the shared helper (`e2e/lib/exportInspector.mjs`), each opens the Inspector before taking its "before" state, and they pass `node --check`; there is no workflow for them and a local Electron launch failed in this environment ("Process failed to launch"). Assertions were not changed. Treat their results as **unknown** until run in P24-C. `e2e/webgl-compare` was exercised through the P22 DAP workflow (Runtime/Compare section passes), not its full run.
* **Large graphs**: no 650+ node benchmark, no repeated-export memory/soak run, no cold/warm separation. Timings below are CI harness wall-clock (include dialog answering and fixed sleeps) on a small fixture with software GL: ~2.1–3.0 s per export, ≈0.4–1.4 s for Runtime/Compare in the DAP harness. They are **not** performance claims.
* **Source text / runtime variable values** export: not implemented (H).
* **QA-007 / QA-013**: release-blocking until P24-C.
* **React Flow F6 screen-verification gap**: unchanged in scope (F6 itself — narrow layout/Runtime Frame — is WebGL-only); the React Flow export camera/consistency evidence above is new but is not F6.
* **P20-G Runtime cancellation**: the single unresolved observation is unchanged and unaddressed.
* Git: submodule, private repo, multi-root repo, non-GitHub link in a real repo; graph restored from an analysis cache (cannot be told from a fresh analysis).
* Hostile **symbol** names: identifiers cannot contain markup, so only file names/paths and unit-corpus strings were exercised end to end; comments and runtime strings are not in the payload.
* Real-browser check was Chromium only (Playwright), not VS Code's own browser or Firefox/Safari.

---

## 10. P24-C plan

1. Run the three updated legacy harnesses (export-viewport, focus-context, dataflow-motion) and the full webgl-compare; fix test-side drift without weakening assertions.
2. Large/real graphs: 650-node and one real repository; separate cold vs warm; peak memory; HTML size and render/interaction; repeated exports (soak) with the existing memory guards; time per phase (presentation read, picture, Git, snapshot, serialise, gate, host save).
3. Themes (light, high-contrast), keyboard-only Inspector use, screen-reader labels.
4. Git matrix in real repos: submodule, multi-root (and widen the webview's known roots), non-GitHub remote, private repo, dirty-then-reverted, HEAD moved after analysis, analysis restored from cache.
5. Decide on the React Flow story (keep DOM fallback with documented limits vs. retire) and run the F6-style screen verification for it.
6. Close or re-state QA-007/QA-013 with a call-count instrumentation of camera compensation, then flip them from release-blocking only if all of the above pass.
7. Re-evaluate the optional "include source text / variable values" export with a consent flow.
8. Only then: README, GIFs, release.
