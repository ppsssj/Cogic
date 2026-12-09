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
