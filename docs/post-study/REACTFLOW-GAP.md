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
| 7 | Single/Multi-Focus Detail | derived nodes in `CanvasPane` (shared) | by code shared; the card form itself **unverified** (the probe did not measure the card height after Focus) |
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

## Empty first frame: evidence so far (cause NOT established)
Probe `reactflow-d2-probe.mjs`, WebGL absent, D2 setting, demo workspace:
- Right after Generate the DOM holds 0 nodes while the viewport is already set (`translate(23px, 131px) scale(0.173)`, pane 1436x819); the layout rect that framing used is 2706 x 3210 (the whole D2 layout, from `layoutBoxesRef`). The same graph with the fixed policy renders its 23 nodes at once.
- Pressing Fit Graph gives `translate(410px, 44px) scale(0.228)` and 23 nodes.
- So the camera exists but React Flow draws nothing (`onlyRenderVisibleElements` with nodes that have no measured size, `width/height` null in the nodes handed to React Flow) until the next viewport change. Hypothesis: the initial framing under D2 runs while the pane is still small / before React Flow has measured anything, and the culling test then rejects every node. Not confirmed; a temporary diagnostic was removed again. Next step: log the React Flow store's pane size and `fitViewOnInitDone` at the first render, and try `onlyRenderVisibleElements` off for the first frame only.
