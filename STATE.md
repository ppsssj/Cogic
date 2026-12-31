# STATE.md — where the work stands (2026-12-31)

Update this file in every PR that changes the state below. Keep it under 60 lines.

## Baseline
- Development branch `feat/post-study-preparation` at the merge of PR #127 (`b416ac4`): U1, U2a, U2b (WebGL props label, owner-approved), the PR check CI (#124) and the React Flow zoom-lock fix (#127) are in.
- `main` = `8e45a0d`, `v0.3.0` frozen. Not touched.
- Default product settings are unchanged: Semantic Zoom policy `fixed`; the adaptive + D2 + WebGL baseline is a hidden setting.

## In flight (all open)
| PR | What | State |
|---|---|---|
| #121 | Q3 U3: props label in the React Flow renderer | Draft (visible). Owner screen review pending. Do not merge before approval. |
| #126 | Q3 U4: props of each relation in the aggregated Inspector | Draft (visible). Owner screen review pending. Acceptance 11/11 also on the integrated build. |
| #125 | `npm run verify:screens` | Conflict with the development branch resolved, PR check passes. Its React Flow label checks need #121: merge after #121. |
| #128 | Label overlap classifier + `density.mjs` + dense fixture + layer parity record (stacked on #125) | Tooling and records only. Do not merge before #125's dependencies are settled. |
| #129 | React Flow props label: `placeLabels` repair pass + leader (issue #123), stacked on #121 | Draft (visible). Dense fixture: labels over a card 2 -> 0; `verify:screens` subset 46/46. Owner screen review pending. |

## Verification state
- Integrated build (`integration/q3-u5-prep` = development head + #121 + #126 + #125, local only): `check:pr` passes (lint 0 errors, 93 / 7 warnings; 75 pure files, 709 passing with the new measure); `verify:screens --export --baseline <dev head>` 48/48; #126 acceptance 11/11. Record: `docs/post-study/Q3-U5-VERIFICATION.md`.
- Host suite (`npm test`): NOT_RUN on the integrated build (697 passing at the U3 head).
- Not verified: macOS Ctrl+wheel; a dense props-label state (the real projects measured hold 8 and 45 labels, at most 3 within 350 px); first cause of the NaN viewport (#122).

## Open issues
- #122 the camera lock is fixed by #127; **what first makes React Flow's viewport NaN is not known**, other readers of the viewport are not protected. Stays open.
- #123 props label overlap. Measured with `density.mjs` (see the record): WebGL 0 cards / 0 labels over, edges only; React Flow lays a label over a card. Cause: React Flow already uses the shared label placement store, but with one props label per node pair it only runs `labelPointOnPath` (a point ON the route, no leader), not the `placeLabels` repair pass that WebGL uses, and it draws no leader line. Not a new algorithm: reuse `placeLabels`.

## Next (proposed order, owner decides)
1. Owner reviews the #121 and #126 screens (evidence paths in the record); then merge #121, #125, #126.
2. #123 for React Flow: done in Draft #129 (stacked on #121); review its screens. WebGL is not touched.
3. Layer difference between renderers (WebGL file, React Flow symbol at zoom 0.38 to 0.44 on `webview-ui/src`): cause confirmed, see `docs/post-study/LAYER-PARITY.md`: WebGL measures the cards' name room (`measuredRoom`), React Flow cannot. Decision for the Semantic Zoom review; not changed.
4. Adopt the U4 acceptance test into `e2e/` after #125 and #126 are merged.
5. Q2 constructor relations, Q4 callback and call-site information, Q5 decorator details (analyzer work, one at a time).

## Rules in force
- No main merge, no version change, no Marketplace publish. Visual changes stay Draft until the owner approves.
- Environment changes and product features go in separate PRs.
- No real OS mouse/keyboard automation; heavy checks only with approval.
