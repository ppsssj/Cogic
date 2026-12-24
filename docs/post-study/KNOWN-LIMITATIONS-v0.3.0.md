# Known limitations of the frozen research version (v0.3.0)

Defects found after the freeze. v0.3.0, its VSIX and the study results are unchanged; fixes land on
`feat/post-study-preparation` only. This file records what a reader of the v0.3.0 results should know.

## L-1 Edges leave the drawn card after a manual View change (WebGL)

- **Seen:** in the WebGL renderer, choosing Symbol -> Detail with the top View buttons, with no zoom and no hover
  afterwards, left the call (grey) and parameter-flow (dashed) edges of a function card starting up to about 50
  px (at zoom 0.85) away from its drawn border. Class cards and their member rows were not affected.
- **Where:** present in v0.3.0 (reproduced on the frozen build), and in the fixed and density policies after it.
  React Flow is not affected (its View control is disabled). Auto zoom did not show it persistently, because every
  zoom step that changes the texture resolution bucket repainted the card.
- **Cause:** a plain card's texture was painted at the width a View transition interpolates (`v.w`), but cached
  under a key that encodes the target width; edge anchors use the final width. Detail also widened a card to its
  signature, which is what made the width change in the first place.
- **Effect on the study:** none that is known. The graph data, relations and levels were correct; only the
  drawn border and the edge ends disagreed in that state. Screenshots of Detail taken after a manual switch in
  v0.3.0 can show the gap.
- **Fixed in:** commit `3763435` ("card textures were painted at a transition's interpolated size"): textures are
  painted at the target size and shown at the current geometry; Detail keeps the Symbol card width.
- **Evidence:** a regression check reads the shown card box and the edge ends through the read-only
  `__cogicWebglDebug.geometry()` (`shown` vs `rect`) frame by frame; unit tests in `src/test/cardGeometry.test.ts`.
