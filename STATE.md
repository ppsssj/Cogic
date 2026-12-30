# STATE.md — where the work stands (2026-12-30)

Update this file in every PR that changes the state below. Keep it under 60 lines.

## Baseline
- Development branch `feat/post-study-preparation` at the merge of PR #120 (`9fb4071`): U1, U2a, U2b (WebGL JSX props label on relation edges, owner-approved design) are in.
- `main` = `8e45a0d`, `v0.3.0` frozen. Not touched.
- Default product settings are unchanged: Semantic Zoom policy `fixed`; the adaptive + D2 + WebGL baseline is a hidden setting.

## In flight (all open, none merged)
| PR | What | State |
|---|---|---|
| #121 | Q3 U3: props label in the React Flow renderer | Draft, waiting for the owner's screen review. Do not merge before approval. |
| #124 | Environment: PR check CI, pure-test runner, AGENTS.md, STATE.md | CI passes. Merge first (the others get the check after it). |
| #125 | `npm run verify:screens`: one command for screen regressions, both renderers | Depends on #121 (React Flow label checks, golden). Merge after #121. |
| #126 | Q3 U4: props of each relation in the aggregated Inspector, on demand | Draft (visible UI change). Acceptance 11/11. Independent of #121. |

## Verification state
- PR check (CI, about 2 min): lint, build, 73 pure test files / 699 passing + 30 webview tests. Host suite: 697 passing at the U3 head. Lint: 0 errors, 93 / 7 warnings.
- `verify:screens` on the U3 head: 48/48 (both renderers, aggregates, switch, exports); it fails the React Flow label checks on a build without #121, as it should.
- Not verified: macOS Ctrl+wheel; React Flow props label on a real project (see issue #122).

## Open issues
- #122 React Flow cannot be zoomed in on a larger real project (reproduced on the Before build too; cause unknown).
- #123 Props label overlaps (card, other label, other edges); not in U4. Measured: of 42 labels 1 over a card, 2 over labels, 39 over edges; on screen 0, 0, 3.

## Next (proposed order, owner decides)
1. Owner review of the U3 and U4 screens; merge #124, #121, then #125; U4 (#126) when approved.
2. U5: final integration check of Q3 with `verify:screens --export` (both renderers, exports, Focus, layers).
3. #122 React Flow zoom defect (investigate first: it blocks real-project checks in React Flow).
4. #123 label overlap (card, then labels, then edges; labels move or yield, layout and routes stay).
5. Adopt the U4 acceptance test into `e2e/` as a regular check (after #125 and #126 are merged).
6. Q2 constructor relations, Q4 callback and call-site information, Q5 decorator details (analyzer work, one at a time, each with fixtures and a test).

## Rules in force
- No main merge, no version change, no Marketplace publish. Visual changes stay Draft until the owner approves.
- Environment changes and product features go in separate PRs.
- No real OS mouse/keyboard automation; heavy checks only with approval.
