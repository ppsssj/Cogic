# STATE.md — where the work stands (2026-12-31)

Update this file in every PR that changes the state below. Keep it under 60 lines.

## Baseline
- Development branch `feat/post-study-preparation`: Q3 (JSX props) is complete: U1, U2a, U2b (WebGL label), U3 (React Flow label, #121), the React Flow placement repair (#129), `verify:screens` (#125), U4 (aggregated Inspector, #126), the overlap measure (#128), the zoom-lock fix (#127), PR check CI (#124).
- `main` = `8e45a0d`, `v0.3.0` frozen. Not touched.
- Default product settings are unchanged: Semantic Zoom policy `fixed`; the adaptive + D2 + WebGL baseline is a hidden setting.

## Q3 done: criteria and evidence
| Criterion | Evidence |
|---|---|
| Props label on a JSX relation edge, both renderers, same text and count at every zoom | `verify:screens` P1-P3; Z1-Z5 (appears at the readable zoom, hides when zoomed out) |
| Aggregated Inspector lists each relation's props on demand | #126 acceptance 11/11; AG1-AG4 |
| Nothing else moved: layers, Alt/Ctrl zoom, Focus, policy `fixed`, renderer switch; exports carry no props label | Z6 golden, M, L, F, H, switch S1-S7, X (JPG / SVG / HTML) |
| Label overlap with cards | Dense fixture (17 labels): React Flow over a card 2 -> 0, WebGL unchanged (`density.mjs`) |
| Final integrated build | `verify:screens --export --baseline <dev head before Q3 React Flow>` **48/48**; `check:pr` passes (lint 0 errors, 93 / 7 warnings); each PR was merged on a head with a passing PR check. Record: `docs/post-study/Q3-U5-VERIFICATION.md` |

## Q3 remaining limits
- Host suite (`npm test`): NOT_RUN on the final build (697 passing at the U3 head). Frame performance: NOT_RUN (only the bundle: +0.2 %).
- Not verified: macOS Ctrl+wheel; a dense on-screen props-label state in a real project (measured: 8 and 45 labels, at most 3 within 350 px; only the synthetic dense fixture shows overlaps).
- React Flow: a label avoids only siblings of its own node pair (interactive mode); relation labels as obstacles are covered by a unit test, not by a live case.
- #122 stays open: the camera lock is fixed (#127), **the first cause of the NaN viewport is not known**; other readers of the viewport are unprotected.
- #123 stays open for the WebGL side and denser real cases (no case found); React Flow's card overlap is fixed.
- Renderer layer difference (WebGL `file`, React Flow `symbol` at zoom 0.38 to 0.52 on `webview-ui/src`): cause confirmed, `measuredRoom` exists only in WebGL (`docs/post-study/LAYER-PARITY.md`). Not changed; for the Adaptive Zoom review.

## Survey-based improvements Q1 to Q5: all implemented and merged (all information-only; the default graph, node sizes, layout, edge ends and the zoom policy are unchanged)
| Q | Survey asked for | Result | PR | Limits kept |
|---|---|---|---|---|
| Q1 JSX Fragment | JSX structure (Fragment membership) on request, default graph unchanged (survey: detail/zoom 12 of 27, always 6) | optional `GraphNode.jsxOutline` (fragments, elements, components, nesting, `via` for conditional / repeated); Focus Detail card shows a folded `+ JSX structure (n)` line, the `</>` toggle on the Focus bar chip opens it | #134 merged | no per-kind colour; class `render()` and JSX in props not listed; open state per session; payload not measured |
| Q2 Constructor | the constructor as a member, arguments end on it | `role: "constructor"` method node, cross-file `ctorTarget` | #130, #131 merged | see `docs/post-study/Q2-VERIFICATION.md` |
| Q3 Props | props label on a JSX relation | see "Q3 done" | #121 to #129 merged | see "Q3 remaining limits" |
| Q4 Callback | the call context of an anonymous callback | optional `GraphEdge.callbackSites`; the relation Inspector shows `in items.forEach(item => { … })` under the site | #133 merged | React Flow Inspector not separately checked; not in the export; callbacks via a variable and `.call` / `.bind` not recognised |
| Q5 Decorator | which declaration carries the decorator, the call stays top-level | optional `GraphNode.decorators` on classes and methods; the card / member-row caption ends with `@Log()` (also after the signature in Detail and Focus Detail); Inspector lists them with source jump and definition | #135 merged | caption text, not a drawn chip; property / accessor / parameter decorators not supported; hidden with the caption at low zoom |

Verification scope of Q1 to Q5: unit tests, type check, lint (0 errors, 93 / 7 warnings), build, PR check, and one VS Code Host script per feature (both renderers). Q2 alone had the full set (screens 106/106, Host 738, ACC-02 12/12). NOT_RUN for Q1, Q4, Q5 and the card fix: `verify:screens`, Host suite, ACC-02, performance, payload size. To run at release preparation.

## Adaptive Zoom V2 (Draft PR, not merged: awaiting the owner's screen review; adaptive policy only, `fixed` and `density` draw as before)
- A. Optical sizing (`src/shared/opticalSizing.ts`): a card name under 10 on-screen px is one weight heavier (700 at most), the icon grows with the name step (max 1.25, inside its slot), the step is kept near a boundary (`labelStepStable`, 4 % band), member-row names centre when the caption row is left out.
- B. Focus: one emphasis table (`src/shared/focusEmphasis.ts`; legacy = what fixed / density draw, adaptive = context 0.4, dim 0.65, edge 0.2, row 0.5, badge 0.4) read by both renderers, React Flow now draws "dim" in adaptive; a directly connected plain card names its relation to the focus in its caption (`calls save`). Which relations are drawn, Focus / Multi-Focus handling and Focus Detail are unchanged.
- C. `measuredRoom`: React Flow measures it with the same builder and style probe as WebGL (`cardRoomStats`), so the layer decision gets the same input in both. Layer thresholds, hysteresis, Alt/Ctrl zoom, layer pin, Dolly (`nodeGrowMax` = 1) and the export gate are untouched.
- Checks: unit tests (pure 780), type check, lint, build, PR check. NOT_RUN: `verify:screens`, Host suite, ACC-02, performance. Before / After windows for the owner: see the PR.

## Scroll-linked Semantic Zoom (Draft PR #137, experiment, stacked on #136; not merged)
- File <-> Symbol picture driven by the zoom (`src/shared/scrollZoom.ts`), adaptive + D2 + Auto + WebGL only. Band = octave from the policy's leave zoom (`MIN_BAND_RATIO` 2, experiment value). Symbol applied from the band start; View says `File -> Symbol n%`. Design, edge options, contract, limits: `docs/post-study/SCROLL-LINKED-ZOOM-DESIGN.md`.
- Checks: unit tests, type check, lint, build, PR check, one host run with a zoom sweep. NOT_RUN: `verify:screens`, Host suite, ACC-02, performance. React Flow, Folder <-> File, Symbol <-> Detail: not in scope.

## Regional reveal + display state (experiment on #137's branch, Draft #139; not merged)
- Files open by interest/footprint (`regionalZoom.ts`), folders show files (`folderReveal.ts`), Folder/File names readable on screen (`groupName.ts`); one display state: layer by the data's layer (`levelAdoption.ts`), per-file progress guarded per gesture (`fileProgress.ts`), relations by their two files (`relationPolicy.ts`), big-file structure by its size on screen (`fileStructure.ts`, candidate B of the V7 lab). Design: `docs/post-study/SCROLL-LINKED-ZOOM-DESIGN.md` sections 10-14. NOT_RUN: verify:screens, Host suite, ACC-02, performance, user study.
- Mixed regional projection follow-up: the WebGL scene computes progress from prepared file geometry; CanvasPane uses `regionalGroupState` and one `projectEdges` projection. A small demo host comparison was run against `fe12262`; it does not exercise the large-file / Folder case, and performance improvement is not established. Fit, Focus, Multi-Focus, holds, name duplication, large-project behaviour and full screen regression remain NOT_RUN. See design section 16.

## Next
1. Adaptive Zoom: reviewed first as an HTML prototype; not applied to product code. New zoom policy, dolly zoom, collision-limited scaling, Multi-Focus enlargement and the renderer layer difference stay unstarted.
2. Release preparation: the full checks listed above on the final build.
3. Adopt the U4 acceptance test into `e2e/` (now in `agent-harness/examples/cogic-u4`; its path normaliser needs a workspace under `c:/dev/harness-runs/<a>/<b>/`).

## Verification tools
- `npm run check:pr` (CI); `npm run verify:screens [-- --export]` (about 17 min, one Electron host; `--only`, `--baseline <folder>`); `node e2e/screens/density.mjs` (label overlap on a project; `--extension` for another build; fixtures `e2e/screens/fixtures/{props,aggregate,dense}`).
- Comparison builds are git worktrees outside the repository: `C:\dev\cogic-q3base` (before Q3 React Flow), `cogic-q3u3`, `cogic-tools`, `cogic-diag` (throwaway).

## Rules in force
- No main merge, no version change, no Marketplace publish. Visual changes stay Draft until the owner approves.
- Environment changes and product features go in separate PRs.
- No real OS mouse/keyboard automation; heavy checks only with approval.
