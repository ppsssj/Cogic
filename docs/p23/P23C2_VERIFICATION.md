# P23-C.2 verification (WebGL group body size sync)

Fix under test: `rebuildNodes` repaints a group body whenever its drawn size (`bodySize`) differs from the vnode size (`groupBodyStale`, 532e898 + formatting). The group display key has no height, so nothing else repainted it.

## Method
- Real VS Code 1.149 (isolated user-data dir, extension dev host) with Playwright over CDP, real WebGL, no mocks.
- New debug bridge `window.__cogicWebglDebug.bodies()` reports, in world space, each vnode box, each group container position, the Graphics `bodySize`, and the Graphics `getLocalBounds()` (painted). A group passes when `bodySize == vnode` (0.5), painted bounds == vnode (stroke allowance 3 px per side), and every child's displayed box lies inside the painted parent body.
- Pre-fix build = the same tree with only the new `else if` in `rebuildNodes` removed.

## Results
| Check | Pre-fix | Fixed |
|---|---|---|
| `layoutTransition` tests (mocha, 15) | n/a | 15 pass |
| Animated level switch (Folder/File/Symbol), interrupted 40/90/150 ms later by a non-animated update (filter chip), 36 cases | 19 of 36 left a stale body (e.g. file painted 322x180 vs vnode 396x342, folder 421x338 vs 464x498, class overhanging); later cases inherit earlier stale state, so the count is not 19 independent failures | 0 of 36 |
| Plain level switches, reduced motion on and off, rapid sequences, Auto wheel bursts, edits that grow a class (checkout fixture) | no failure | no failure |
| Main hero script on the demo workspace (Generate, zoom to class, select priceCart, zoom out to Folder, back in), trimmed (see below) | not run | completes; 0 frames with a stale body or overhang outside a transition (about 2,400 sampled) |
| 15 settled samples after wheel bursts, a level switch cut into the zoom, 3 pointer positions, 42 transitions started | not run | 0 bad |

## Not established
- The original frame (`CheckoutService` outside `checkout.ts`/`app`) was not reproduced; the pre-fix hero sequence was not run. The interrupted-transition mechanism that reproduces the same visual symptom (class extending past its file and folder, persisting after the animation) is the confirmed defect; that it caused the recorded frame is still an inference.
- A purely height-only update with an unchanged key did not occur naturally in the fixtures: the key also carries count, summary and width, which change with the content. That path stays covered by the shared helper test, not by a live repro.
- The hero script could not run end to end in this environment: after the Inspector opens, the canvas is too short and the `priceCart` row is off canvas (harness layout drift, not a renderer fault). The Inspector/double-click/pan middle section was removed for the verification run; the rest of the sequence is unchanged.
- Separate observation, not changed: during active level transitions, child boxes can briefly lie outside the parent's displayed box (4 of ~4,800 sampled frames, max about 410 world units, never in a settled state). Not shown to be visible and not part of this fix.

## Follow-up (HEAD e92ff19 and later)

**Repeatable harness:** `e2e/p23c2-body-sync/` (README inside). `--quick` is 12 cases (one delay). Fixed build: 0 of 12 stale or overhanging. Same tree with only the `rebuildNodes` repaint removed: 9 of 12 fail. The full 36-case run (three delays) was not repeated.

**`bodies()` exposure:** now part of the opted-in E2E bridge only (`COGIC_E2E_OBSERVABILITY=1`, like `edgePresentation`); a normal session has no `bodies()`. It also reports the container and node alpha.

**Transient boundary overshoot during level transitions:** in the full hero run (1920x1032 window, 5,288 sampled frames) 10 frames showed children outside the parent's displayed box, all in the first frames of a "level" transition. Every one of the 30 recorded samples had the child's container alpha at 0 (entering or leaving cards), so nothing was drawn there. The largest overshoot (`subtotal.ts` in `pricing`, 484 world units) is in the same frames but its alpha was not recorded individually. At the previous 1440x900 window the 4 frames were not reproduced (0 in 5,469 wheel-driven frames at 1920x1032, 0 in four 25x slow-motion switches). Treated as an invisible intermediate state; no code change. Not checked frame by frame in recorded images.

**Full hero scenario:** the whole script ran to the end (Generate, zoom to the class, select `priceCart`, Inspector, double-click to source, pan to `calculateSubtotal`, double-click, Ctrl+click `applyDiscount`, zoom out to Folder, back in), 43 s. When the Inspector narrowed the canvas, the harness panned with real drags until the row was on canvas. After every transition had settled: 0 frames with a stale body or overhang (5,288 sampled frames).
Not good enough yet for publication: CDP screencast at 1920x1032 gave 809 frames (18.7 fps average, 178 gaps over 50 ms, one gap of 2.2 s), and the VS Code layout (large source editor, extra tabs) leaves the graph only about 880 px wide.
