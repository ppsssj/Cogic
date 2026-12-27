# AH-LABEL-01 verification (WebGL, D2) - HEAD 5566d12 + read-only diagnostics

Defect (fix f6520a3): an Architecture Health dependency badge showed the raw edge kind ("calls x N") for a dependency made of references / constructs relations; its `kindLabel` is "dependency".
Result: **resolved, no code change.** Only read-only diagnostic fields were added to `__cogicWebglDebug.labels()` (`shown`, `kind`, `kindLabel`, `memberIds`).

Smoke `e2e/b7-adaptive/ah-label-01-smoke.mjs` (Playwright-Electron, demo workspace, Depth 3, D2), 9/9 PASS:
- L1 39 drawn AH badges all read "dependency xN" (kind "calls" stays the style key).
- L2/L3 the original condition exists: 25 of 39 badges aggregate no call (relation kinds in the badges: calls 14, references 22, constructs 3); they all read "dependency".
- L4 each badge count equals its member relations; every member is an analysis relation of the same kind (id prefix = exported kind).
- L5 the Graph Data export taken before and during Architecture Health is identical in nodes (51) and relations (63), ids, kinds, endpoints.
- L6 every relation behind a badge runs between that badge's two endpoints.
- L7/L8 the SVG export has exactly the 39 drawn badges, each "dependency " + "xN"; no "calls" or "references" word.
- L9 outside Architecture Health the badges keep their own kind (dataflow, references); no "dependency" leaks.
Unit: `src/test/ahLabel01.test.ts` passes. Analyzer / GraphPayload unchanged since v0.3.0 (only an unrelated settings message type in protocol.ts).
React Flow: deferred to the renderer synchronisation step (its badge uses the same helper `badgeKindText`).
