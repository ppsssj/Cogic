# Existing E2E failures: investigation in progress

Raw P18-F1 results are `docs/p18/p18f/raw/f1-e2e-*.json`. Previous wrapper exit codes reflect a pipeline, not the suite result; use each `result.json` and preserve individual assertions.

| Suite | Existing failure | Current investigation |
|---|---|---|
| aggregate-inspector | 24/25: calls ×25 click times out after dataflow selection | Existing declutter deliberately hides a covered badge from pointer events but leaves it keyboard accessible. P18-D documented this case. The stale-selection scenarios need to open the same relation, not specifically test pointer activation; they now activate that covered-capable button by keyboard. The separate earlier dataflow badge mouse-click assertion remains. Targeted verification pending. |
| focus-context | 55/56: `validate()` expected focus classes | P18-B resolves proven external duplicates in the displayed graph while preserving original relation IDs. The old oracle parsed original ID endpoints and could classify a resolved visible relation incorrectly. It now uses displayed endpoints for plain displayed edges while retaining independent class expectations. Targeted verification pending. |
| trace-exit | 18/19: no folder `/src/app` after an earlier root and reanalysis | Hypothesis: reanalysis leaves parent `/src` collapsed, hiding `/src/app`. The test now expands the collapsed parent through the UI before requiring the child. Assertions about inside/outside root behavior remain unchanged. Targeted verification pending. |

No skip or weakened product assertion is intended. Until the targeted runs finish, these are hypotheses/changes, not resolved failures. Full regression must also be run on the final build.
