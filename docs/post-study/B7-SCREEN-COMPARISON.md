# B7 Adaptive Graph Readability: on-screen comparison (round 2, replaces the first version)

Status: measured on a real window (Playwright-Electron, VS Code 1.151, WebGL), not a decision. Parameters are candidates for the
author. Default policy stays `fixed`; `density` (B6) and `fixed` are unchanged baselines.

## Correction of the first version

The first version of this file reported Symbol names of 9-10 px for `adaptive`. That number was computed from the policy's formula
(`nominal px x zoom x step`), not measured on the cards, and it was wrong: **in the drawn Symbol/Detail cards the names were not
enlarged at all.** Cause (found by logging the painter): `drawScaledName` was given the vertical room
`sub.top + sub.height - title.top`, but a plain card's caption sits above its name (11 px vs 33.5 px), so the value was -6 and every
card name stayed at scale 1. Only file and folder header names were enlarged. This defect is in B6 (`density`, commit e65f952) too; B6 is
kept as it was for comparison, and the fix (`roomFix`) is used by `adaptive` only. The harness now reads what each card really got
(`nameScale` in `__cogicWebglDebug.geometry()`), so every px below is a measured card name size.

## Conditions

Demo workspace, root `checkout.ts`; **Depth 3** (13 files, 44 symbols) and **Depth 0** (one file, 12 symbols); Cogic panel maximized,
Inspector closed, window 1900x1000. Fit Graph, 38 wheel steps in (about x1.056 each), 66 out. Harness `e2e/b7-adaptive/`
(`compare.mjs`, `summarize.mjs`, `contracts.mjs`); element-targeted, GitHub/Copilot/AI UI disabled. Raw data, shots and videos:
`C:\dev\cogic-vscode-sandbox\recordings\b7\` (`before-*`, `after2-*`, `contracts-d3`, `compare2\*.mp4`, `compare2\symbol-before-after-z0.3883.png`).

## What changed (this round)

1. Label size: 11 px is the minimum-readability target, not a fixed size. Above it the name follows the zoom (scale 1); below it the step is
   the smallest that reaches 11 px (steps 1, 1.1, 1.2 ... 3, at most ~10 % over). The decision uses the room the cards really have
   (a quantile of every plain card's own name room, measured by the renderer), not the configured cap; each card is still enlarged
   as far as its own room allows.
2. Card growth: kept as an option, default off (`nodeGrowMax` 1). 1.15 and 1.3 compared.
3. Zoom-out limit: the 75 % rule is gone (see below).

## Depth 3 graph: level switches and the sizes of the names that are actually drawn

Zoom of the first step in the new level. "cards" = plain function cards in Symbol (worst / median card), "header" = file/folder names.

| | Fit Graph | file -> symbol (in) | symbol -> file (out) | where zoom-out ends |
|---|---|---|---|---|
| fixed | file, header 3.9 px | 0.512, cards 5.4 px (name at scale 1) | 0.394 | 0.10 folder, 1.4 px, graph 1.4 % of the pane |
| density (B6) | file, header 5.9 | 0.573, cards 7.4 | 0.239, cards 3.3 (never enlarged) | 0.145 folder, 6.1 px, 3 % |
| adaptive, before this round | file, header 11.8 | 0.348, cards **4.5** (not enlarged) | 0.239 | 0.239 file, header 8.6, 23 % |
| **adaptive, after** | file, header 11.1 | 0.348, cards **6.9 / 9.0** | 0.299 | **0.296 file, header 10.7, 35 %** |
| after + growth 1.15 | same | 0.348, cards 8.4 / 9.9 | 0.239 | 0.239 file, 8.6, 23 % |
| after + growth 1.3 | same | 0.348, cards 8.9 / 10.1 | 0.227 | 0.227 file, 8.2, 21 % |
| after, `roomQuantile` 0.25 | same | 0.411, cards 8.2 / 10.7 | 0.353 | 0.296 file, 10.7, 35 % |

Detail switches at the same zooms in every policy (in 1.64, out 1.34). Over the whole Symbol range the worst card reaches 6.5 px in 98 %
of the steps (adaptive), 92 % (growth 1.15), 90 % (growth 1.3), 100 % (quantile 0.25); with B6 and fixed many cards stay near their
nominal 13 px x zoom (3.3 px at 0.25).

**Depth 0 (one file):** fixed and density end the zoom-out at a one-box folder/file view (1.4 px, graph 0.1 % of the pane; density 5.8 px,
1.2 %). adaptive stops at 0.90 (Symbol, cards 11.7 px, 44 % of the pane): a single file box adds nothing to zoom out for.

## 10 / 11 / 12 px

With the real card room the target matters less than the room: the three targets differ only in a narrow Symbol band, as before. 11 px stays
the working default.

## Card growth (option A)

- Off by default. Both factors: 0 overlapping cards, 0 cards outside their file group (cards are moved back inside), edge ends within 1-2.9 px of
  the card border (6.6 px in every policy at high zoom is the arrowhead gap), displayed card equals its box within 0.9 px.
- Growth lowers the zoom where Symbol is still readable (0.299 -> 0.239 / 0.227) but the worst cards then have fewer pixels (92 % / 90 % of the
  steps reach 6.5 px against 98 %), so "Symbol stays longer" is not by itself an improvement.
- Growth is uniform (width and height); only the width adds name room (the vertical block already holds x2.1), so a width-only growth is the
  natural next variant.
- Not covered / mismatches: class cards and their member rows are not grown and the member rows are not enlarged (class header names are);
  React Flow has label scaling by CSS only, no growth and no room measurement; WebGL routing obstacles follow the grown boxes, the shared
  route refiner still reads the layout boxes (mismatch up to (g-1)/2 of the card size per side).

## Zoom-out limit (new rule, parameters are candidates)

`adaptiveZoomOutLimit`: the drawn layout counts as fully in view at `zoomOutSlack` (0.9) of its fit zoom. Below that there is no limit only if a
coarser level exists that (a) holds at least 2 units and at most `aggregationGain` (0.6) of the drawn level's units and (b) is readable there; then
the level change takes over and the new layout's own limit applies. Not used: the share of the pane the graph covers. No camera move: the user
stops where the level changed (a limit never raises a zoom that is already lower). A pinned layer has no added limit; Alt zoom has none either
(scene: `e.altKey` with the adaptive policy; B6 keeps its old behaviour). Camera/level conflict seen and fixed: a change of the measured room
re-created the framing callback, which re-fitted the camera (the level flipped between File and Symbol at the same zoom in the growth runs).

Contracts checked on the real window (`contracts-d3`): Alt zoom out x45 holds the level (File) down to 0.10 and back; a manual Symbol layer holds the level
down to 0.10; Auto returns to the zoom-decided level (Folder at 0.10), one zoom step keeps it (hysteresis), Fit Graph returns to File at 0.329; the camera moves
at most 1 world unit between steps within a level.

Open points for the author: 0.6 / 0.9 are candidates (13 files -> 10 folders was judged "not worth leaving the view", 120 files -> 30 folders would be);
the limit belongs to the level drawn before a switch, so a level that stays readable below the coarser layout's own limit (growth) leaves the user a little
below it (0.227 against 0.296).

## D-FRAME-01

Not reproduced in any stable state (fixed and density, 33 states). Not marked solved. See `B7-DEFECT-LOG.md`.

## Not done / waiting for the author

Stage 3 (Alt zoom, manual layer, Auto return, Focus, Multi-Focus, Fit Graph, Inspector, source jump, pan, anchor) beyond the contract check above,
Hono, the 650-node graph and AH-LABEL-01.
