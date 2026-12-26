# B7 Focus Detail and collision-free expansion layout

Policy `adaptive` only (experimental). `fixed` and `density` keep the global Detail level and are unchanged.

## What it is

- Auto is Folder -> File -> Symbol. The global Detail level is not part of it (`globalDetail`, default off; the View control has no Detail button
  under `adaptive`).
- Detail is what **Focus** gives one card. Single-Focus (a node click) expands that card; Multi-Focus (Ctrl/Cmd+click) expands every explicitly
  focused card. Connected neighbours are not focused and do not expand. Releasing the focus restores the Symbol form.
- Content comes from the analysis only (`src/shared/focusDetail.ts`): a function or method card shows its parameters (`name?: type`) and its
  return type under the unchanged card header (kind caption, icon, colour). A class card shows each member's signature in its rows (a focused
  method stands for the class that shows it). An interface or type card expands only when the analyzer gave it a signature text; the demo's
  interfaces have none, so they stay as they are (nothing is invented). No relation counts, no runtime values.
- Layout (`src/shared/expansionLayout.ts`, renderer-independent): canonical layout + the new card sizes -> boxes. An expanded card grows from its
  top-left corner. In each container (a file group's cards, a folder's files, the top level's folders) a box that is now in the way is pushed along the axis
  it was separated on (right of it stays right of it, below stays below), by as much as needed, cascading; a box not in the way does not move. The
  gap kept between boxes the expansion touched is the smaller of their canonical separation and 24 world px. File and folder groups grow bottom-up and
  never below their canonical size. The result depends only on (canonical layout, sizes): no expansion is the canonical layout exactly, and releasing returns to it
  (nothing accumulates). The scene already draws a card at its target size and follows interpolated geometry, so edge ends stay on the cards while they move.

## Verified on the real window (Playwright-Electron, WebGL, `e2e/b7-adaptive/focus-detail.mjs`)

Graphs: the demo (`checkout.ts`, Depth 3, 17 cards) and a stress fixture (`e2e/b7-adaptive/fixture-focus`, `checkoutFlow.ts`; functions with 4-10 parameters,
a class with three methods; Depth 0, 1 and 3; 4 to 16 cards). Per card click the harness samples every animation frame for 0.9 s.

| check | result (all runs) |
|---|---|
| overlapping cards, while moving and at rest | 0 |
| overlapping file/folder groups, cards or groups leaving their parent | 0 |
| smallest gap between cards after an expansion | 24 world px (80 / 122.5 where the layout had room; no card needed to move) |
| edge ends off the card border, during the transition | up to 3.6 px at zoom 1.2 (the normal arrowhead gap; fixed shows the same) |
| restoration after releasing 1, 3 or every card | worst difference 0.0-0.3 world px (exactly 0 for every-card releases) |
| repeated add and release x6 | 6/6 restored, camera zoom stable |
| every card of the graph focused (View pinned to Symbol, Fit after each click) | demo 17/17 (14 expanded), fixture 16/16 (15 expanded); 0 overlaps or exits at any step; world width 1846 -> 1866 |
| expanded sizes | `processOrder()` 211x64 -> 260x273 (10 parameters), `validateOrder()` 205x64 -> 260x171, `sendReceipt()` 190x64 -> 260x120 |

Examples that needed pushing: the fixture's `validateOrder()` pushes the class card below it (cardsMoved 1, gap 24). On the demo graph most expansions fit inside the
slack the canonical layout already reserves (cards are laid out in 260x96 cells on a 340x190 pitch), so nothing moves; the stress fixture is what exercises the push.

Camera: a node click already centres the camera on the card at zoom 1.2 in every policy (existing `canvasFocusRequest`); the expansion adds no further framing. Level
and the camera zoom are unchanged by the expansion itself. Alt zoom, a pinned layer, Auto return and Fit Graph behave as before (`contracts.mjs`: Alt zoom out x45 and a pinned Symbol
layer hold their level to zoom 0.10; Auto returns to the zoom-decided level; Fit Graph returns to File 0.329).

Evidence: `C:\dev\cogic-vscode-sandbox\recordings\b7\fd-*` (`results.json`, `shots`), baselines `fd-*-fixed` (no Detail expansion: the card stays 190x64).

## Known limits (not hidden)

- Class cards: members show their signatures in their rows; the card does not get taller and long signatures are cut (rows do not wrap).
- Properties, base classes and implemented interfaces are not in the analysis data, so they are not shown.
- The expansion size uses a character-width estimate (the same in every renderer); a very long type is cut with an ellipsis.
- React Flow does not draw the Detail form yet (WebGL first, by design); the decision and layout modules are renderer-independent.
- A node click centring the camera at zoom 1.2 is the existing behaviour and still applies.
- Hidden test setting for the old behaviour: `cogic.experimental.adaptiveParams` `{ "globalDetail": true }`.

## Fix: Inspector X left the Detail card in place (found in hands-on use)

**Symptom.** Ctrl+click several nodes (each becomes a Detail card), then X on one of them in the Inspector's "Selected nodes" list: it left the list, its card stayed Detail.

**Cause.** Detail was already derived from the focus state (`edgeFocus` -> `focusedNodeIds`; nothing is stored separately), and the Focus bar's chips read the same state.
The list's X is `Remove ... from selection`: it removed the node from the selection only and, by design of an earlier change, *detached* the node's focus from the
selection (`selectionFocusRef.delete`), so the focus - and with it the Detail card - stayed. Its `Clear` did the same for every node. The canvas does it the other way (Ctrl+re-click
toggles selection and focus together; Escape clears the selection and the focus the selection added), so the two paths disagreed.

**Fix** (`App.tsx`, `selectionEscape.ts`): removing a node from that list now also releases the focus *if the selection added it* (`releaseSelectedNodeFocus`); `Clear` does what
Escape does. A focus the user added on its own (the Inspector's node-focus toggle) is not owned by the selection and stays, as before. No Detail state was added: the card returns because the
focus is gone, through the same path as every other release; the layout is re-derived from the canonical layout and the remaining focus.

**Regression run** (`e2e/b7-adaptive/focus-release.mjs`, real window, 13 checks; Depth 0 and Depth 3 of the fixture). Per check: cards in Detail form, Focus bar chips, Inspector list,
overlaps / group exits / edge ends sampled every frame during the transition, and (after a full release) the layout against the canonical one.

| path | before | after |
|---|---|---|
| Inspector X on one of three | card stays Detail, chip stays | that card returns, the other two stay Detail |
| Inspector X until none left (then Ctrl+re-click on the last) | stays | canonical layout (worst 0.01 world px) |
| Inspector Clear | all three stay | all return (like Escape) |
| Inspector X on a self-added focus | kept | kept (meaning unchanged) |
| Inspector X on the selection-owned node while a self-added focus exists | stays | released, the self-added one stays |
| Ctrl+re-click, Focus bar chip X, Focus bar Clear, empty canvas click, Escape | correct | correct (unchanged; Clear and empty click: canonical layout, worst 0.07) |

Before: 5 of 13 failed (all Inspector list paths). After: 13 of 13, 0 overlaps, 0 group exits, edge ends <= 3.6 px, camera zoom and level unchanged. Evidence: `recordings\b7\fr-before`, `fr-after`, `fr-after-d3`.
