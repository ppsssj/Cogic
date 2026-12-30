# STATE.md — where the work stands (2026-12-30)

Update this file in every PR that changes the state below. Keep it under 60 lines.

## Baseline
- Development branch `feat/post-study-preparation` at the merge of PR #120 (`9fb4071`): U1, U2a, U2b (WebGL JSX props label on relation edges, owner-approved design) are in.
- `main` = `8e45a0d`, `v0.3.0` frozen. Not touched.
- Default product settings are unchanged: Semantic Zoom policy `fixed`; the adaptive + D2 + WebGL baseline is a hidden setting.

## In flight
| Item | State |
|---|---|
| PR #121 Q3 U3: props label in the React Flow renderer | Draft, waiting for the owner's screen review. Verified: host tests 697, screens, aggregated edges, exports, renderer switch. Do not merge before approval. |
| Environment PR: PR check CI, `AGENTS.md`, `STATE.md` | this PR |
| Screen verification PR: one command for screen regressions | separate PR |
| U4 product PR: props of each relation in the aggregated Inspector, on demand | separate PR; spec `examples/cogic-u4` lives in the agent-harness repo (frozen start `9fb4071`) |

## Verification state
- Pure tests: 73 files, 699 passing (about 30 s). Host suite: 697 passing at the U3 head. Lint: 0 errors, 93 / 7 warnings.
- WebGL acceptance (props label, 19 checks) and geometry fingerprint (19 steps, no difference): pass on the U3 head.
- Not verified: macOS Ctrl+wheel; React Flow props label on a real project (see issue #122).

## Open issues
- #122 React Flow cannot be zoomed in on a larger real project (reproduced on the Before build too; cause unknown).
- #123 Props label overlaps (card, other label, other edges); not in U4. Measured: of 42 labels 1 over a card, 2 over labels, 39 over edges; on screen 0, 0, 3.

## Next (proposed order, owner decides)
1. Owner review of U3 screens, then merge PR #121.
2. U4 (aggregated Inspector props, spec and acceptance test ready).
3. U5: final integration check of Q3 (both renderers, exports, Focus, layers).
4. #122 React Flow zoom defect (investigate first, it blocks real-project checks in React Flow).
5. #123 label overlap (card, then labels, then edges; labels move or yield, layout and routes stay).
6. Q2 constructor relations, Q4 callback and call-site information, Q5 decorator details (analyzer work, one at a time).

## Rules in force
- No main merge, no version change, no Marketplace publish. Visual changes stay Draft until the owner approves.
- Environment changes and product features go in separate PRs.
- No real OS mouse/keyboard automation; heavy checks only with approval.
