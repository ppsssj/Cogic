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

## Next (owner's order: Q3 done, Q2, Q4, Q1 / Q5 review, Adaptive Zoom)
1. Q2 Constructor: MERGED (#130 design, #131 implementation; screens 106/106, Host 738, pure 754, ACC-02 12/12). Symbol card name centring with the caption left out: MERGED (#132). Dev head after them: `93d4923`.
2. Q4 anonymous callbacks: MERGED (#133; Inspector only, optional `GraphEdge.callbackSites`). Known limits, kept on purpose: React Flow Inspector not re-checked separately, not in the export, callbacks passed through a variable and `.call`/`.bind` not recognised. Next: Q1 JSX Fragment (design first: manual expand only, default graph unchanged), then Q5; Adaptive Zoom untouched.
3. Adaptive Zoom: new zoom policy, dolly zoom, collision-limited scaling, Multi-Focus enlargement, the renderer layer difference. Not started.
4. Adopt the U4 acceptance test into `e2e/` (now in `agent-harness/examples/cogic-u4`; its path normaliser needs a workspace under `c:/dev/harness-runs/<a>/<b>/`).
- Q5 Decorator: Draft PR (information only): optional `GraphNode.decorators` on classes and methods; the card caption (class card and member row) ends with `@Log()`, so the existing caption policy decides when it shows; the Inspector Structure area lists each decorator (as written, source jump, definition, and on a decorator function what it is applied to). Calls stay the module's top-level `calls`. Supported: class and method decorators (legacy `experimentalDecorators` and TS 5 standard syntax, read syntactically). Not supported: property, accessor and parameter decorators (not nodes), decorators on anonymous class expressions, a decorator's run-time effect.

## Verification tools
- `npm run check:pr` (CI); `npm run verify:screens [-- --export]` (about 17 min, one Electron host; `--only`, `--baseline <folder>`); `node e2e/screens/density.mjs` (label overlap on a project; `--extension` for another build; fixtures `e2e/screens/fixtures/{props,aggregate,dense}`).
- Comparison builds are git worktrees outside the repository: `C:\dev\cogic-q3base` (before Q3 React Flow), `cogic-q3u3`, `cogic-tools`, `cogic-diag` (throwaway).

## Rules in force
- No main merge, no version change, no Marketplace publish. Visual changes stay Draft until the owner approves.
- Environment changes and product features go in separate PRs.
- No real OS mouse/keyboard automation; heavy checks only with approval.
