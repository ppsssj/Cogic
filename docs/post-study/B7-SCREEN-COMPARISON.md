# B7 Adaptive Graph Readability: first on-screen comparison

Status: measured on a real window (Playwright-Electron, VS Code 1.151, WebGL renderer), not yet a decision. Parameters are
candidates to be agreed with the author. Default policy stays `fixed`; `density` (B6) and `fixed` are unchanged baselines.

## Conditions (same for every run)

- Graph: demo workspace, root `checkout.ts`, Depth 3 (13 files, 44 symbols), Cogic panel maximized, Inspector closed,
  window 1900x1000. Fit Graph, then 38 wheel steps in (about x1.056 each), then 66 steps out. Per step: zoom, applied level,
  name scale step, on-screen name size (`nominal px x zoom x step`, nominal 14/12/13/13 px per level), share of the pane the
  graph box covers, card overlaps, cards outside their file group, edge ends off the card border.
- Harness: `e2e/b7-adaptive/compare.mjs` (+ `summarize.mjs`). Element-targeted, no screen coordinates; GitHub, Copilot and AI
  UI are disabled in the settings. Raw steps, screenshots and videos: `C:\dev\cogic-vscode-sandbox\recordings\b7\`
  (`r2-*`, `r3-grow13`, `compare\*.mp4`, `compare\side-by-side-4.mp4`).

## Level switch zooms and label sizes (zoom of the first step in the new level; the previous step is in the raw data)

| policy | Fit Graph level, name px | file -> symbol (in) | symbol -> file (out) | file -> folder (out) | where zoom-out ends |
|---|---|---|---|---|---|
| fixed | file, 3.9 px | 0.512 (6.7 px) | 0.394 (4.7 px) | 0.192 (2.7 px) | 0.10, folder, 1.4 px, graph uses 1.4 % of the pane |
| density (B6) | file, 5.9 px | 0.573 (7.4 px) | 0.239 (5.8 px) | 0.145 (6.1 px) | 0.145, folder, 6.1 px, 3 % of the pane |
| adaptive 10/11/12 px | file, 11.8 px | 0.348 (9.0 px) | 0.239 (8.6 px) | not reached | 0.239, file, 8.6 px, 23 % of the pane |
| adaptive 11 px + card growth 1.3 | symbol, 7.4 px | (fit is Symbol) | 0.193 (6.9 px) | not reached | 0.193, file, 6.9 px, 15 % of the pane |

Detail switches at the same zoom in all policies (in 1.64, out 1.34; it follows the signature size).

## 10 / 11 / 12 px

The three targets draw the same names over most of the range: the scale steps are 1, 1.25, 1.5, 2, 2.5, 3 and the cap per level
(Symbol 2, File 3, Folder 3) binds first. They differ only in a band of Symbol zooms (about 0.54-0.90): 10 px gives 10.4-11.8 px
names, 11 px gives 12.5-13.7 px, 12 px gives up to 15.7 px. Over 11 px the names get larger than the card holds comfortably,
so the on-screen size is decided by the cap (what the card can hold), not by the target. Proposal: keep 11 px as the working
default; the real lever is the cap, i.e. card growth.

## Option A (cards grow up to x1.3 inside the layout slack)

- Default off (`nodeGrowMax` 1). With 1.3: Fit Graph can show all 44 symbols at 7.4 px names, and Symbol stays readable to 0.193.
- Geometry over 105 steps (grown run): 0 overlapping cards, 0 cards outside their file group (a first version had up to 3.1 px
  outside; the card is now moved back inside its group), edge ends within 2.9 px of the card border (the same arrowhead gap
  the other policies show, 6.6 px at high zoom), displayed card equals its box within 0.9 px.
- Not covered: class cards and members are not grown (structurally different); the React Flow renderer applies label scaling
  but not growth; routing obstacles in the shared refiner still use the layout boxes (WebGL obstacles use the grown boxes).

## Zoom-out limit (the 75 % of Fit rule is not final)

The limit is 75 % of the fit zoom of the drawn layout. Observed: it stops adaptive at a readable file view (8.6 px names) while
fixed runs on to a folder view of 1.4 px names. Weak points: (1) a wheel step can pass the limit by one step, and the limit
belongs to the level that was drawn before the switch (symbol 0.214 vs file 0.247); (2) it is derived from the layout size only,
not from how much information is in view; (3) the level change, not the limit, is what stops a large graph from getting
unreadable. Options to decide with the author: tie the limit to the coarsest level that is still readable, or to the share of
the pane the graph covers (for example stop when it falls under a quarter).

## D-FRAME-01

Not reproduced in any stable state (fixed and density, 33 states). It is not marked solved. See `B7-DEFECT-LOG.md`.

## Not yet done

Stage 3 interaction checks (Alt zoom, manual layer, Auto return, Focus, Multi-Focus, Fit Graph, Inspector, source jump,
pan, anchor), Hono, the 650-node graph and AH-LABEL-01 wait for the author's confirmation of this direction.
