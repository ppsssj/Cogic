# Layer difference between WebGL and React Flow (2026-12-31)

**Question.** Same project and zoom, but WebGL showed the File layer where React Flow showed Symbol (project `webview-ui/src`, root `App.tsx`, depth 2, zoom 0.376 to 0.525).
**Answer.** A product difference by design, not a harness artefact: the decision inputs are identical except one parameter, `measuredRoom`, which only WebGL can measure. Nothing was changed in the product.

## Method
No product file was edited. A throwaway worktree of the development head (`C:\dev\cogic-diag`, not committed) logs every call of the layer decision (`nextAdaptiveLod`) with its inputs; `layerdiag.mjs` drives both renderers over the same 18 wheel steps (Fit, then `-120` at the pane centre) on the same project. A third run changes one thing: WebGL with `measuredRoom` removed from the parameters of the decision. Patch and script: `layer-parity/diag-patch.cjs`, `layer-parity/layerdiag.mjs`; raw rows: `layer-parity/layerdiag-webview-ui-src.json`.

## Inputs compared (step 13, zoom 0.3762, all three runs)
| Input | WebGL | React Flow | WebGL, room ignored |
|---|---|---|---|
| zoom path | same 19 values | same | same |
| pane size | 1436 x 819 | 1436 x 819 | 1436 x 819 |
| policy | adaptive, D2 | adaptive, D2 | adaptive, D2 |
| `totals` (all units per layer) | 4 / 15 / 630 / 630 | same | same |
| `visible` (estimated in view) | 1 / 2 / 92 / 92 | same | same |
| `fits` | 0.0433 for every layer | same | same |
| hysteresis state | decided by the same function from the same previous level at every step | | |
| **`measuredRoom`** | **1** | **none** | ignored (none) |
| **layer** | **file** | **symbol** | **symbol** |

Layer per step (steps 0 to 18): the three runs are equal except at steps 13, 14, 15 (zoom 0.376, 0.444, 0.525): WebGL `file`, React Flow `symbol`, WebGL-room-ignored `symbol`. From step 16 (0.620) all are `symbol`.

## Cause
`CanvasPane.tsx`: `adaptiveResolved = withMeasuredRoom(adaptiveBase, cardRoom ...)`. `cardRoom` is reported by the WebGL scene (`reportCardRoom`: the name room of the drawn cards); React Flow has no such measurement (comment in the code: "React Flow has no measurement and keeps the cap"). With `measuredRoom`, `decisionParams` lowers the label scale cap of Symbol and Detail (`Math.min(cap, measuredRoom)`), so Symbol counts as readable later. On this project the cards' names are longer than their cards (room clamps to 1), so WebGL enters Symbol at a higher zoom. On projects whose cards hold their names the measured room is not below the cap and the layers agree (`verify:screens` P1 passes on the fixtures).

## What this is and is not
- Not a harness difference (same build, project, window, wheel path, inputs). Not a GraphPayload difference (`totals` equal). Not hysteresis or threshold drift (same function, same history; removing one parameter makes the paths equal).
- It is a real, user-visible inconsistency between the renderers on projects with long names. WebGL's rule is the more faithful one (it reads what is drawn); React Flow shows Symbol with names the card cannot hold at that zoom.
- Options for the Semantic Zoom review (not done, the zoom policy is out of scope for this step): (a) React Flow measures its cards' name room from the DOM and reports it like WebGL; (b) keep it as a documented difference of the compatibility renderer; (c) drop the measurement from the decision in both.

## Limits
One project (`webview-ui/src`) shows the difference; the Portfolio and `dense` fixtures were not rerun with the instrumented build. The "room" is the 25th percentile of drawn card rooms (`roomQuantile`); only its value (1) was logged, not the per-card distribution.
