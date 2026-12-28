# React Flow vs WebGL under D2: gap table (first pass)

Method: the D2 setting (`{"fixedGeometry":"d2"}`) with `cogic.experimental.renderer = reactflow`, demo workspace, Depth 3, probe `e2e/b7-adaptive/reactflow-d2-probe.mjs` (DOM based, locators and element geometry), plus reading of `CanvasPane.tsx` / `webgl/scene.ts`. Nothing here is implemented yet; "observed" = seen in the probe, "by code" = from reading only, "unverified" = neither.

| # | D2 contract | WebGL | React Flow today |
|---|---|---|---|
| 1 | Visibility-based Semantic Zoom (projection, hidden nodes not passed to the renderer) | done | **observed works**: the projection lives in `CanvasPane`; the D2 graph (23 group nodes, 35 relations) is the same as fixed at the File layer |
| 2 | Folder/File Hidden/Show by clicking the group | done | **observed works**: a click on the `checkout.ts` group showed its two cards (`class CheckoutService`, `checkout()`); relations 35 -> 38 |
| 3 | Group centred label and counts | `centerLabel` painter in `webgl/model.ts` | by code: group header components only; **not implemented** |
| 4 | Group click, Focus, Root Select | shared | **observed**: a card click selects it, the Inspector shows `checkout` (38:1 -> 41:2); Root Select by code shared |
| 5 | A shown Symbol is drawn by what it is (no compact card by layer) | `cardLevelOf` in the scene | by code: React Flow chooses card form in its own node components; **unverified** |
| 6 | Adaptive label readability | scene label scale | by code: CSS scale from the same parameters; **unverified** under D2 |
| 7 | Single/Multi-Focus Detail | derived nodes in `CanvasPane` (shared) | **observed not working**: after a plain card click the Inspector selects but the card stays 190x64 and no Focus bar was found (cause not investigated) |
| 8 | Collision-free layout, group bounds, canonical restore | shared (`expansionLayout`) | by code shared; **unverified** |
| 9 | Manual Hidden releases the Focus inside | App-level callback (shared) | by code shared (`onReleaseGroupNodes` is called from the shared header handler); **unverified** |
| 10 | Camera moves and target zoom | `canvasFocusRequest` effect in `CanvasPane` (shared) | by code shared; **unverified** |
| 11 | Wipe Reveal (350 ms, reverse/continue, reduced motion) | `scene.ts` (masks, textures) | **not implemented** (no mask layer): a React Flow equivalent needs a clip-path / mask on the group node; its contract (direction, 350 ms in-out cubic, continue/reverse) can reuse `transitionMath.ts` |
| 12 | Centred-label protection of routes | refiner `labels` mode fed by `setCenterLabels` from the scene | **not implemented**: React Flow draws no centred label, so nothing is reported to the store |
| 13 | Edge label placement and overlap resolution | `edgeLabel.ts` (shared) | by code shared (`useLabelPoint` uses the same module) but the wrap / leader tiers and drawn-size inputs are WebGL-only; **partial** |
| 14 | Inspector, source jump (incl. call sites) | shared | **observed** for selection; call-site list is in the shared panel |
| 15 | Search, filter, Root, Depth | shared | by code shared; unverified here |
| 16 | Architecture Health, Export | AH badge word shared (`badgeKindText`); export by the DOM path | by code; unverified under D2 |

## Defect seen on the way (React Flow + D2)
- **The first frame is empty**: after Generate the canvas had 0 nodes until Fit Graph was pressed (fixed policy on React Flow shows its 23 nodes at once). Not seen with WebGL. Cause not investigated; candidate: the initial framing for the D2 layout runs before React Flow has measured its nodes (`D-FRAME-01` family).

## What the synchronisation needs (order, smallest first)
1. Fix the empty first frame (shared framing).
2. Verify items 5-10 and 15-16 with the DOM probe (they should already hold; measure Detail card height, the canonical restore and the hide-release).
3. Centre label and counts for hidden-content groups (item 3), then centred-label route protection (12) reusing `centerLabel.ts` and the refiner `labels` mode.
4. Wipe (11) with the shared timing and direction functions; reduced motion off-switch.
5. Label tiers (13) only if a measured overlap remains.
Large optimisation of React Flow is out of scope.

## Empty first frame: cause found and fixed (React Flow + D2)
Cause: React Flow's own culling (`onlyRenderVisibleElements`) rejected every node of the D2 layout at the first frame (0 nodes in the DOM although the camera was set; a delayed switch-on of the culling rejected them again). With the culling off, the first frame has its 23 nodes (probe `RF0`).
Fix (D2 only): `onlyRenderVisibleElements={!visibilityOn}` in `CanvasPane.tsx`; the projection already passes only what the layer shows, so React Flow renders those nodes; other policies keep the culling. Cost: a D2 graph shown at the Symbol layer renders all its nodes in the DOM (compatibility renderer; no optimisation done).
Not fixed: the initial camera is the framing of a smaller pane (scale 0.173, content at the left) and Fit Graph gives 0.228 centred: the known initial-framing item (D-FRAME-01 family), not changed here.

## Observed on React Flow after the fix (probe `reactflow-d2-probe.mjs`, demo workspace)
- Show by clicking the `checkout.ts` group: 2 cards appear, relations 35 -> 47 (D2 projection and edges work).
- Plain click on the `checkout()` card (first run, before the change below): Inspector selected, but no Focus bar, the card stayed 190x64 and the relations were not narrowed: the Edge Focus scope was computed for WebGL only (`edgeFocusScope`), and the Focus Detail lines were not drawn by the React Flow card.
- Hiding the group by its header was not exercised (the probe's click landed inside the group); item 9 stays unverified.

## Focus bar, Focus scope and Focus Detail on React Flow (D2): implemented
- `edgeFocusScope` is now computed on React Flow too when the D2 setting is on (`!activeWebgl && !visibilityOn` returns null as before for every other policy), so Focus, Multi-Focus, the relation narrowing and `focusDetailNodes` work on both renderers.
- The Focus bar is shown on React Flow (it was `activeWebgl` only).
- The React Flow card draws the Detail lines (`data.detail`, CSS `.cgNodeDetail`, the metrics of `focusDetail.ts`).
- Measured (probe, demo workspace): after a plain click on `checkout()` the card is **260 x 137**, the same as WebGL; the Focus bar reads "Focus 1 node checkout"; relations 47 -> 36 while focused. A click on a class member leaves the class card at 260 x 236 as before.
- Still unverified on React Flow: Multi-Focus across groups, release/canonical restore, hide-releases-Focus (the header click of the probe missed), centred labels, Wipe, label tiers. The visual look of the Detail lines was not inspected on a screenshot.

## Multi-Focus, Hidden release, canonical restore on React Flow (D2): measured, 4/4
`e2e/b7-adaptive/reactflow-d2-focus-smoke.mjs`: two groups shown; Multi-Focus across them (Detail 260x137 and 260x120, the same as WebGL); hiding `checkout.ts` by its header releases the Focus inside it and keeps the other group's Focus and Detail; clearing the Focus returns the card to 190x64 and the group to its canonical 736x342.

## Centred group label on React Flow (D2): implemented, not measured
- `canvasFlow--d2` + CSS move the header (name and counts) of a group whose content is hidden to the middle of its box (as WebGL).
- The block's rectangle (header box + the shared pad, world units, relative to the group) is reported to the same `setCenterLabels` store the WebGL scene uses, so the refiner `labels` mode and the label placement treat it as a protected region on React Flow too (effect in `CanvasPane`, 300 ms after a layout or node change; the store is emptied on unmount).
- Differences, recorded not hidden: the label is not scaled up with zoom (WebGL scales it to stay readable, up to 3x); whether routes really keep clear of it on React Flow was NOT measured; screenshot at Fit zoom shows tiny labels in the low-detail style.

## Wipe Reveal on React Flow (D2): implemented and measured 4/4
`webview-ui/src/rfWipe.ts` + hooks in `CanvasPane` (React Flow only; WebGL keeps its scene animation): same shared timing functions (`TRANSITION_MS.wipe` 350 ms, in-out cubic via `wipeLegPosition`, `wipeLegDuration` for a wipe that starts while the same group's wipe runs: it goes on from the boundary where it is). Hidden: the leaving cards are cloned (`[data-wipe-ghost]`, no pointer events) and wiped from the right edge to the left edge while the real state is already committed; Show: the arriving cards are clipped and revealed from the left edge to the right edge. The boundary and the clip are in world units, so a camera move during the wipe does not disturb them; reduced motion skips it.
Measured (`reactflow-d2-wipe-smoke.mjs`): Show clips the cards and unclips them at the end (W1), lasts 350 ms (W2), reveals left to right (W3); Hide shows ghost cards clipped from the right that are gone at the end while the real cards are already removed (W4).
Differences from WebGL, recorded: only the cards are wiped (the group's own body/label does not change look in the wipe), edges are not faded by the wipe progress, and ghosts exist for 350 ms in the DOM. Rapid repeated clicks (continue/reverse from the current boundary) were NOT measured.

## Second pass (this run)
- **Symbol label policy on React Flow (D2):** a shown Symbol is drawn by what it is at every layer, as in WebGL (`cardLevelOf`): CSS variables `--cg-card-label-scale`, `data-card-label-scale`, `data-card-secondary-off` are set by `SemanticZoomReporter` from `labelStepOf` / `secondaryVisible` at the Symbol level, and the layer rule that hid the caption at File/Folder is lifted under `canvasFlow--d2`. Implemented; the zoom-dependent result is measured below (see the label smoke).
- **Centred label:** scaled with the zoom (about 12 px on screen, capped at 3x and per group by its box: `--cg-center-scale`, `--cg-center-fit`); the protected region reported to the refiner is the block at its largest scale (as in WebGL), computed from layout sizes.
- **Wipe:** the group's own old look is kept as a clone and wiped with the cards (Hide: old open look left of the boundary, new closed look right; Show: the reverse), so the group body and label change look under the boundary. Measured again: W1-W4 pass (Show 378 ms; Hide ghosts now include the group clone, insets 0.4 -> 734 px). Edges are not faded (they follow the new state at once): a difference, recorded.

## Centred label: file and folder groups (fix after review)
The first version put the file group's name block at the box's left edge (computed `left: 12px`: the WebGL-design header rule `.cgDesign.cgDesign .cgGroupHeader` set left/top/text-align and beat my rule) and handled file groups only. Now `.canvasFlow.canvasFlow--d2 .cgGroup--collapsed > .cgGroupHeader` and `... .cgFolder--collapsed > .cgFolderHeader` set left/top 50 %, centred text and the zoom scale, with the specificity needed; the protected region is reported for both kinds. Measured (`reactflow-d2-centre-smoke.mjs`, demo workspace): every collapsed file group's header centre equals its box centre (dx = dy = 0) and inside the box, after zooming in as well, and at the Folder layer for the collapsed folder groups (Z1-Z3 pass).
Also found while running the React Flow navigation smoke: the manual View buttons (Auto/Folder/File/Symbol) are disabled on React Flow by design ("View levels are available with the WebGL renderer"); the layer there is Auto only. Not changed.

## Navigation, tools and route protection on React Flow (D2): measured
`reactflow-d2-nav-smoke.mjs`, 15/15 (demo workspace, DOM based): Show a group; Inspector shows the clicked Symbol (name, file, range 9:1 -> 11:2); Open source opens `shipping.ts` with the range selected (Ln 11, Col 2); search + Enter centres the match (offset 0, 0); filter Class and All; Architecture Health opens, its badges read `dependency xN` (no calls / references word) and Exit leaves the state as before; Graph Debugger opens and Pick Start / Pick End set both endpoints; Export (SVG) is written and contains the drawn cards; depth 0..3 gives 5, 18, 48, 51 symbols (the Export dialog count); Root Select is offered, regenerates the graph (10 -> 12 nodes) and Clear root removes the banner.
`reactflow-d2-route-protection-smoke.mjs`: edge paths are sampled every 6 px in world units against the centred label blocks (largest scale + pad). With the protection on: 0 of 35 routes (File layer, 13 labels) and 0 of 25 routes (Folder layer, 9 labels) cross a label block; the control with `labelAvoid:false` shows 18 and 8 routes through label blocks, so the measurement discriminates.
Notes: the manual View buttons are disabled on React Flow by design (Auto only); the first smoke runs failed on harness expectations (selection state of Architecture Health, Auto layer change with the depth, a mangled regular expression), not on product behaviour.

## Two visible defects found on review (React Flow, D2) and fixed
1. **A focused card's box did not grow.** The node wrapper was resized (260 x 120 / 137) but the card inside kept its header height, so the Detail lines hung below the card with no background. Fix: `cgNode--detail` (height 100 % of the node). Checked on a screenshot (Multi-Focus across two groups): the card now contains its lines.
2. **A Symbol click zoomed OUT to 1.2 on React Flow.** The adaptive rule (`symbolClickZoom`: below 1.2 raise to 1.2, at or above keep) applied to WebGL only, so on React Flow a click at zoom 1.8 pulled the view back to 1.2 and the nodes seemed to recede. Fix: the same rule for both renderers (plain click). Measured (`symbol-click-both-renderers-smoke.mjs`, zoom 1.819, three consecutive clicks): React Flow keeps the zoom (1.819 -> 1.819), the card ends exactly at the pane centre, expanded (260x137 / 260x120), no sample moves it away; before the fix React Flow went 1.819 -> 1.2. WebGL: same end state; in one sample of the second click the card is 8 px farther from the centre while it grows (Detail expansion), recorded.
Also measured: the card look by zoom on React Flow (shown Symbol at the File layer): zoom 1.2 name scale 1 with caption; 0.48 scale 1.8, caption left out; 0.32 scale 2, caption left out by the zoom rule (`reactflow-d2-card-look-smoke.mjs`; the same functions as WebGL, so the same steps).
