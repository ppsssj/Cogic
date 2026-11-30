# P16-E final blocker resolution — READY FOR MERGE (PR stays draft; merge is the owner's decision)

Inherited `18a384e`, clean, matching `github/proto/p16-webgl-renderer`; no test or Code processes running. Final HEAD `8654e21`. Product source last changed in `9ed0bf5`; `1947a62` (packaging check) and `8654e21` (test lint) do not change shipped files. Raw data: `C:\dev\p13\p16-data\p16e\f1-*`, `f2-*`, `f3-*`, `final-*`. React Flow remains the default renderer. Nothing published.

## F1 — rapid group toggle: product defect, fixed (`3e1a66e`)

**Cause (measured, not inferred).** The WebGL keyboard layer (`webgl/keyboard.ts`) rebuilds its controls, and the `onToggleCollapsed` closures they call, in the scene's next animation frame (`scene.ts` `syncKeyboardControls`). `handleToggleFileGroup` / `handleToggleFolderGroup` decided expand vs collapse from that render's `collapsed*Set` / `collapsing*Set`. A second key press inside the same frame called the previous render's handler, which saw the state from before the first press and repeated the first action (collapse, collapse), so the group ended collapsed. Evidence `f1-rapid-unfixed-3`: Space callback at +1.0 ms, Enter callback at +4.2 ms, same group path, focus kept on the same control. The second callback reported `sawCollapsed=false sawCollapsing=false` and took `collapse`; the wrong state held after settling plus a 400 ms hold. Ruled out: a different target group or ID, focus loss, and a check that ran too early. Timers were not involved. React Flow passed the same matrix (its node data is replaced every render).

**Fix.** Handlers read the latest committed group view from a ref (refreshed in a layout effect and advanced immediately on each toggle, so presses in one React batch also alternate). The transition moved to `src/shared/groupToggle.ts` (+5 unit tests). Profile-only `groupToggles` trace records group path, state seen and branch.

**Harness.** `MODE=rapid` tracks one file and one folder group by ID in WebGL and React Flow. Cases: single, rapid ×2 and ×3 from each start state, expand while collapsing, collapse while expanding. It waits until no transition is pending and the renderer agrees (WebGL `aria-expanded` and geometry; React Flow renderer input and DOM class), holds 400 ms past the 180/220 ms timers to catch residual transitions, and checks focus plus every callback's branch. The product `keyboard` check now tracks the group by ID and waits for the settled state instead of `sleep(260)`. React Flow consumes Space as its pan-activation key, so React Flow headers are driven with Enter (pre-existing React Flow behaviour; see limitations).

| run | build | result |
|---|---|---|
| `f1-rapid-unfixed-3` | dev, unfixed | 6/32 cases FAIL (WebGL only); callback gaps 3–15 ms |
| `f1-rapid-fixed-1` | dev, fixed | 35/35 PASS; 12/12 WebGL rapid callback gaps < 16 ms (same condition) |
| `f1-product-small-1` | dev, fixed | 8/8 PASS incl. `keyboard`, `keyboard selection and Inspector`, context fallback |
| `final-vsix-small-rapid-1` | final VSIX | 35/35 PASS, 12/12 gaps < 16 ms, focus kept, switches keep group state, Inspector ID |
| `final-vsix-small-product-1` | final VSIX | 8/8 PASS |
| `final-vsix-hono-switch-1` | final VSIX | 6/6 PASS (both directions, scene release, file toggle, context-loss fallback) |

## F2 — Hono React Flow JPG: product memory requirement, reduced; PASS (`3225c5e`)

Graph: Hono `src/helper/cookie/index.ts` depth 2, 20 nodes, 56 edges, bounds 2438×2470, export 2630×2662 CSS px, pixelRatio 2 → **5260×5324 px** (28 MP, RGBA 107 MiB, within the 16384 canvas limit). Host: 8 GB, about 3.2 GB free before VS Code; the Hono session itself uses about 1.9 GB of VS Code working set (extension host about 800 MB, renderer about 770 MB), leaving about 1.7–1.9 GB free.

Measured stages (in-page trace + Electron `app.getAppMetrics()` per process, sampled in the main process every 250 ms; no extra processes):

| stage | old path (`f2-hono-rf-jpg-mem-2`) | effect |
|---|---|---|
| `toSvg` clone, inline styles, serialize (21.6 MB data URL) | 0.2–2.3 s | renderer +~500 MB |
| image decode, `drawImage` | 2.3–3.1 s | small (GPU canvas only records the draw) |
| `toDataURL` on html-to-image's default (GPU) canvas | 3.1–4.9 s | **GPU process 134→796 MB WS, 1504 MB private**; host free 1891→500 MiB → guard |

The old export did finish encoding (4.5 MB data URL) just as the guard closed VS Code, so this is a real product memory requirement of about 1.4 GB transient for a 28 MP snapshot, which exceeds this host's headroom. It is not a measurement artifact.

**Fix (minimal; output policy unchanged).** `lib/snapshotJpeg.ts` runs html-to-image's own `toJpeg` steps explicitly: same `toSvg` options, same canvas size and auto-scale rule, background, `drawImage`, JPEG quality 0.94, pixelRatio 2. It uses a `willReadFrequently` (CPU-backed) 2D context and releases the image and canvas store afterwards. Resolution, bounds, quality and detail are unchanged. Old vs new React Flow JPG on the small fixture (`release-small-csp-1` vs `f2-small-csp-1`): PSNR 45.2 dB, mean abs diff 0.8/255, 4 px differ by >48. The differences are GPU gradient dithering and edge anti-aliasing (the new file is 11% smaller for that reason).

Final VSIX `final-vsix-hono-csp-1` (one session, every export, `EXPORT_MEMORY=1 EXPORT_REPEAT=2`, eval probe): **all 7 checks PASS**, min free 588 MiB, no guard.

| export | time | renderer WS base→peak→+6 s | GPU WS peak | output |
|---|---|---|---|---|
| React Flow JPG #1 | 5.3 s | 762→1697→1373 MB | 140 MB | 5260×5324, 2,283,331 B |
| React Flow JPG #2 | 4.8 s | 1224→1685→1388 MB | 136 MB | byte-identical to #1 |
| React Flow SVG | 2.4 s | 1388→1494 MB | 137 MB | 17.0 MB, 56 edge paths, 20 nodes |
| WebGL JPG ×2 / SVG | 0.6 / 0.4 / 2.9 s | — | 315 MB | 2811×2846 / 17.0 MB |

Camera, effective groups and selection were identical before and after every export. JPG validated (SOI/EOI, SOF size); the full image shows every group, node, edge and aggregate badge (preview checked). Reclamation: the second JPG peaks and settles at the first one's level, so the about 0.6 GB the renderer keeps after an export is one-time retention (allocator and Blink caches), not a per-export leak.

## F3 — E6 design comparison: complete; one WebGL defect fixed (`9ed0bf5`)

Pairs: `C:\Users\SCH\Desktop\Cogic-WebGL-Comparison\P16-E\final-e6\` (`E6-<view>-reactflow.png` / `-webgl.png` + `E6-record.json`), from `f3-e6-hono-4` (dev build of the final product source). The same four pairs were repeated on the final VSIX (`final-vsix-hono-e6-1`, 4/4 PASS). Hono `cookie/index.ts` depth 2, VS Code window 1600×1000, Cogic editor group maximized, canvas 703×815 (365×815 with the Inspector), DPR 1. For each pair, camera, effective groups, selection, Inspector ID, graph signature and canvas size are asserted equal across the switch. The Cogic TypeScript-diagnostic card is hidden only during capture (recorded).

| view | camera | selection | result |
|---|---|---|---|
| A full graph | fit, zoom 0.257 | none | same groups, nodes, edges, 10 aggregate badges |
| B class detail | Focus Selection on `class:…/context.ts:9216`, zoom 1.2 | cleared | method rows, METHOD tags, file:line, handles, arrows match |
| B2 whole class card | zoom 0.579 | none | full `class Context` card, NESTED 16, all 16 methods |
| C method selection | revealed `render()` row, zoom 1.2 | `method:…/context.ts:13731` = Inspector ID | same row highlight, Inspector with signature/parameters |

**Fixed:** the WebGL edge label (e.g. `html <- content`) was drawn about 3 lines tall, overlapping neighbouring rows, while React Flow draws a one-line pill. Cause: the style probe measured `.cgEdgeLabel` (absolutely positioned) inside a zero-width probe wrapper, so the sample wrapped at min-content. The probe wrapper now has a layer-like width. Verified in the dev and VSIX E6 C pairs.

**Accepted minor differences (no information loss):** no dotted background grid in WebGL; slightly different aggregate-badge border tints (the kind is in the badge text in both); small secondary text slightly softer in WebGL below zoom 1 (texture scaling); WebGL shows its keyboard focus ring when a graph control has focus (intended).

## F4 — packaging and CI

The repository has never had a workflow (no `.github` in any branch; 0 Actions runs). Releases are built locally and attached to the GitHub release with the exact Marketplace VSIX and its `.sha256` (v0.0.6). **Hosted CI is not a release condition**, so no workflow was added. Local CI-mode packaging from a clean detached worktree with physical `npm ci` installs is the established equivalent. It found a real tooling defect: `verify-vsix.mjs` ran whichever `tar` was first on PATH, and GNU tar (Git Bash, any Linux runner) cannot read the zip VSIX (`Cannot connect to C: resolve failed`). It now names bsdtar on Windows/macOS and `unzip` on Linux (`1947a62`). If hosted CI is wanted later, the minimal job is: `windows-latest`, `npm ci` in the root and `webview-ui`, `CI=true npm run package:vsix`, upload the VSIX as an artifact; no secrets and never `--publish`.

## Final verification (HEAD `8654e21`)

- Build `npm run build:all` exit 0; lint `npm run lint:all` exit 0; `npm test` exit 0, **210 passing** (205 + 5 group toggle), log `final2-unit-8654e21.log`.
- Clean detached worktree `p16e\final-clean-worktree` at `8654e21`, physical `node_modules` via `npm ci` (root and `webview-ui`), `CI=true npm run package:vsix` exit 0: lint 0 problems, build, locked production install, archive dependency and TypeScript library check passed. Log `final-clean-package-3.log`.
- **Final VSIX `C:\dev\p13\p16-data\p16e\p16e-final-8654e21.vsix`, 22,624,689 bytes, SHA-256 `b54169b7633f394ff323e90dd08556718e653f9adc308d70050c3f1864d2856b`** (`.sha256` beside it). 198 entries, 11 JS chunks + CSS, no tests, maps, e2e or handoff. Supersedes `p16e-release-final.vsix` (`d623f37`, `30ab0058…`).
- Installed-VSIX (isolated profile) runs, all PASS: `final-vsix-small-csp-1` 7/7 (both renderers, CSP, chunks, JPG/SVG, injection probes), `final-vsix-small-rapid-1` 35/35, `final-vsix-small-product-1` 8/8, `final-vsix-hono-csp-1` 7/7, `final-vsix-hono-switch-1` 6/6, `final-vsix-hono-e6-1` 4/4.
- Not re-run (code unchanged since they passed): lifecycle, fault injection, Runtime Debug, Aggregate Badge pagination, performance. No new performance samples.

## Remaining limitations

- Memory headroom: a 28 MP React Flow JPG still needs about 0.9 GB of renderer working set transiently (DOM serialization plus a CPU raster) on top of a 1.9 GB Hono session. On this 8 GB host the all-exports session bottomed at 588 MiB free. Larger graphs at pixelRatio 2 will need more; resolution policy was intentionally not changed.
- About 0.6 GB of renderer memory stays allocated after a large export (retention, not growth).
- React Flow group headers cannot be activated with Space (React Flow's pan-activation key); Enter works. Pre-existing; not changed because React Flow is the default renderer.
- Hosted CI has never run; only local CI-mode packaging.
- E6 minor visual differences listed above.

**Decision: READY FOR MERGE.** All four P16-E blockers are resolved with evidence. The PR stays draft as instructed; merging and any Marketplace publish are the owner's decision. P17, G1.2, P14-E and the static analysis engine were not touched.

---
# P16-E final release verification — BLOCKED

Source HEAD `d623f378e3e5ca3e5598b20ff609fd46a698515f`. Direct `npm test` completed with 205 passing and actual process exit 0. A separate detached clean worktree `p16e\release-clean-worktree` installed both lockfiles via `npm ci` with physical directories and ran `CI=true npm run package:vsix`; build, lint, locked production dependency install, archive resolution/library/chunk checks and package all passed. This is local CI-mode execution, not a hosted CI run; repository has no listed GitHub workflows. Original junction was untouched. VSIX `p16e\p16e-release-final.vsix`, 22,623,008 bytes, SHA-256 `30ab0058e76473ed2dfd98602efa4c733601743108b24c2b3e2914fa368ef145`.

Isolated installed VSIX: `release-small-csp-1` passed both renderers, CSP, chunks, JPG/SVG and security probes. `release-small-keyboard-2` independently passed keyboard node selection and Inspector ID. `release-small-product-1` and `release-small-rapid-2` failed interrupted rapid group-toggle check; first subsequent Inspector test was affected by collapsed groups, while independent test passed. Product versus harness/timing cause remains unresolved; do not classify as pass. Small context loss/fallback passed in `release-small-product-1`.

Hono installed VSIX: `release-hono-switch-1` reports all six checks passing including both directions, group toggles and context fallback (PowerShell stderr redirection wrapper exit 1 but result.ok true). `release-hono-webgl-jpg-1`, `release-hono-webgl-svg-1`, `release-hono-rf-svg-1` passed separate exports and CSP/chunk checks. `release-hono-rf-jpg-1` stopped at the unchanged 500 MiB guard (396 MiB observed, min 388); previous all-in-one Hono attempt also guarded. React Flow Hono JPG remains NOT VERIFIED; memory increase coincides with export, but host pressure versus product requirement is unresolved. Never lower thresholds or kill user processes.

E6 paired actual screenshots are at `C:\Users\SCH\Desktop\Cogic-WebGL-Comparison\P16-E`, including `release-hono-reactflow.png` and `release-hono-webgl.png`, with graph and camera recorded in the associated run. Cropping/overlay prevents a complete class-card and selection comparison. Full E6 remains incomplete. Remaining blockers: investigate interrupted toggle failure, Hono RF JPG, hosted CI verification, complete visual review. PR remains draft; do not merge.

---
# P16-E product Hono follow-up — release BLOCKED

`p16e\final-lifecycle-hono-1`: rapid switches, superseded analysis, and closing panel before graph arrives then reopening all passed; minimum 1630 MiB. `final-product-hono-1`: motion, culling, keyboard groups, WebGL JPG/SVG and Trace passed; its Inspector and fallback checks used invalid assumptions. `final-product-hono-2` passed selection ID/Inspector but fallback camera comparison was made while the keyboard camera animation was moving. `final-product-hono-3` waits for settle and passed keyboard, selected ID/Inspector, context restore and fallback with effective group comparison and renderer release, minimum 1669 MiB. Preserve all runs.

Candidate installed small VSIX `p16e\final-vsix-small-2` reports all CSP, both renderers, dynamic chunks, JPG/SVG, injection-blocking checks passed and result.ok=true, minimum 1445 MiB; PowerShell redirected process wrapper returned 1 despite result success. Hono candidate VSIX remains guarded/unverified (`final-vsix-hono-1`). This candidate was built from product source `cc145aa`; later commits modify packaging/harness/handoff. Group parity PASS; release remains BLOCKED pending installed Hono VSIX, final release build/package verification, remaining failure recovery checks and CI/non-junction packaging. The requested small fixture keyboard Inspector regression was not repeated, although the same harness fix passed on Hono.

---
# P16-E Hono interaction and packaging follow-up — BLOCKED

Hono `p16e\final-interaction-2` passed node/Inspector, Focus, Aggregate Badge (all 31 members after pagination), file and folder toggles, camera, drag and source navigation at line 48. `final-interaction-1` failed because the harness assumed all members appeared in the first 20-item page and omitted SOURCE_LINE; both failure records are retained. The harness now pages through the list.

Packaging now invokes npm through Node without a shell, pins VSCE 4.1.1, checks TypeScript library references and HTML/chunk references after extraction. Packaging to a path containing spaces passed with build/lint, lockfile production install and archive checks. Candidate `C:\dev\p13\p16-data\p16e\cogic-final-parity.vsix`, 22,623,010 bytes, SHA-256 `374b302987b12aa5bc39a95ac381380924f15f7f49b01b41cda551bdf052b0b2`. CI and ordinary non-junction packaging not tested. VSIX Hono `p16e\final-vsix-hono-1` reached policy and React Flow, then the 500 MiB guard fired during export (minimum 324 MiB); subsequent no file and missing renderer are not conclusive product failures. Final installed VSIX on Hono and remaining product/lifecycle checks are unverified. Do not merge.

---
# P16-E group and selection parity — PASS (release still BLOCKED)

Hono `p16e\final-parity-4` passed: expanded `file:c:/dev/p11/projects/hono/src/context.ts:0` while `file:c:/dev/p11/projects/hono/src/request.ts` remained collapsed, collapsed their parent `folder:c:/dev/p11/projects/hono/src`, switched renderer, expanded parent and checked both restored states in renderer inputs and WebGL geometry/controls. It moved `context.ts` outside the viewport (header x=1502, viewport right=385), preserved camera and effective state across switching, then focused the group back into view and verified geometry state. Actual keyboard selection of `method:c:/dev/p11/projects/hono/src/context.ts:13731` matched selected IDs and Inspector ID, and React Flow displayed its selected child after switching. Original first run `final-parity-1` failed because Inspector was closed; test now opens it. `final-selection-3` independently passed selection. Raw snapshots and logs are preserved. The original 3 -> 7 -> 3 run lacks IDs; no claim to reconstruct them.

Profile-only diagnostics include selected IDs and renderer selection; Inspector exposes selected node ID, and child IDs are exposed only during profiling. Build and lint passed. Unit log `p16e\final-parity-unit.log` reports 205 passing and test runner Exit code 0; PowerShell redirection wrapper returned 1 due to native stderr, so retain that qualification. Overall release remains BLOCKED: remaining Hono feature checks and packaging review/fixes have not been completed.

---
# P16-E effective collapse follow-up

Hono `p16e\effective-hono-5` passed the previous semantic checks and added actual file group `file:c:/dev/p11/projects/hono/src/context.ts:0` expand, WebGL -> React Flow -> WebGL, and recollapse. Folder toggled was the `@types/node` folder. The file-control focus moved the camera from approximately (-32, 238) to (-1339, -6066), but this alone does not establish an explicit offscreen-before/after assertion. Context-loss fallback passed. Minimum free memory 1573 MiB. Parent-collapsed hidden child restoration and explicit offscreen state checks remain unverified; selection is still checked via first Inspector value, not node ID. Full requested verification remains BLOCKED.

---
# P16-E effective collapse diagnostics — partial, BLOCKED

Adds an on-demand read-only semantic snapshot gated by pipeline profiling, with effective collapse and transition state, normalized sets, display node/group and edge inputs, renderer and graph identity, and renderer getNodes group state. The harness compares semantic snapshots rather than incompatible DOM/geometry counts and records DOM IDs and WebGL geometry IDs separately. No React Fiber inspection. Build and lint passed.

Hono `p16e\effective-hono-4` passed default RF -> WebGL -> RF semantic inputs, renderer group inputs, WebGL geometry, camera, Inspector first value and request count. A collapsed folder was expanded through an actual keyboard control, preserved WebGL -> RF -> WebGL and collapsed again. Context loss fallback preserved the captured semantic state. Minimum free memory 1370 MiB. `effective-hono-3` also passed the changed group transition; `effective-hono-2` had an uninitialized keyboard control failure and is retained. The test currently checks first Inspector value rather than selected node ID. It does not independently exercise a file toggle, parent-hidden child state, or offscreen group after camera movement; do not mark full requested parity complete.

In `effective-hono-2` RF DOM contained only collapsed `file:c:/dev/p11/projects/hono/src/types.ts`; WebGL geometry had that ID plus `file:c:/dev/p11/projects/hono/src/context.test.ts`, `file:c:/dev/p11/projects/hono/src/context.ts:0`, `file:c:/dev/p11/projects/hono/src/request.ts`, `file:c:/dev/p11/projects/hono/src/router.ts`, `folder:C:/dev/p11/projects/hono/node_modules/.pnpm/@types+node@24.13.6/node_modules/@types/node`, and `folder:c:/dev/p11/projects/hono/src/utils`. These are different visibility scopes; old 3 -> 7 -> 3 run did not record IDs, so its exact three cannot be reconstructed. Full parity is not yet established. PR stays draft and BLOCKED.

---
# P16-E renderer parity investigation — BLOCKED

Inherited `c076340`, clean, matched remote. `official-switch-hono-1` compares viewport-culled React Flow DOM with all WebGL geometry, so its 3 -> 7 -> 3 count is not a valid logical-state comparison. New `p16e\parity-investigation-1` observed 0 versus 7 with a different viewport; common-state probe unavailable. `p16e\parity-investigation-2` read React hook `layoutState` arrays as empty and reported pass, but that pass is INVALID: when `layoutState.key` differs from `layoutStateKey`, CanvasPane actually uses computed `defaultLayoutState`. Probe changes were reverted. No group-state preservation conclusion is established. Product or harness defect is unresolved; implement a reliable snapshot of effectiveLayoutState, renderer inputs and visible/cull sets, then run the full requested transition cases.

Packaging review: `package-vsix.mjs` executes npm/npx via Windows shell and passes output path without argument escaping, so spaces and shell metacharacters are unsafe; `npx @vscode/vsce` is unpinned. `verify-vsix.mjs` only checks the TypeScript default library and superficial HTML strings; referenced libraries and every imported chunk are not verified. No packaging fixes were made. Existing Hono screenshots are viewport-clipped and unsuitable for full E6 review. Keyboard/Inspector and remaining Hono tests remain open. No new product build or release decision. Draft PR remains BLOCKED.

---
# P16-E packaging continuation — BLOCKED

Source commit `52c8940`: automated isolated production dependency staging, prepublish lint/build, archive extraction and runtime resolution check. `npm run package:vsix` passed on the junction worktree; `npm test` passed 205 tests. Marketplace script uses the verified package but was not published. Normal non-junction and CI environments have not been exercised. Windows shell argument handling and archive inspection coverage deserve review before release.

Official VSIX `C:\dev\p13\p16-data\p16e\cogic-p16e-official.vsix` (22,622,448 bytes), SHA-256 `95fd29c329fa80c1aa3a1cf6f24a9c18047848bf4d28d5f1367d8a09d18fdf72`, built from same product source as `52c8940` before its documentation commit. Installed isolated small CSP test `p16e\official-vsix-small-1` passed activation, React Flow, WebGL, chunk, CSP, blocked probes and both exports. Bidirectional switch is not fully established by this test.

Hono `p16e\official-switch-hono-1`: FAILED collapsed count check 3 -> 7 -> 3, cause uninvestigated; camera, selection, request count and scene release held. Do not classify this as product or harness defect without investigation. Keyboard Inspector, class method, remaining Hono interaction/product/lifecycle/installed VSIX, E6, complete switch coverage remain unverified. Previous runtime small passed; no new perf results. PR remains draft and BLOCKED.

---
# P16-E continuation — BLOCKED (Codex)

Inherited HEAD `fa38b18d612a826d4ba5be52f220f77048a56bb6`, clean and matched GitHub. Existing queue stopped; no queue or Code processes remained. Previous Hono attempts hit the 500 MiB guard; retain original data. React Flow stays default; PR #66 remains draft.

The original isolated VSIX installed `ppsssj.cogic-0.0.6`, but `onCommand:codegraph.open` activation failed with `Cannot find module 'typescript'` in the extension host, before a panel could be created. The worktree `node_modules` is a junction; the original package contains no node_modules. This was a packaging failure, not evidence of a CSP or webview lookup defect. The harness disables only VS Code's built-in TypeScript language feature, not Cogic.

A temporary staging directory with physical production dependencies produced `C:\dev\p13\p16-data\p16e\cogic-p16e-codex.vsix`, SHA-256 `07100a98796035254890e9d58832c8ba0adf0659f6499e3f772e38d67ba2f3bf`. This is an experimental package, not a reproducible repository packaging fix: staging removed the prepublish script from its package manifest and used the existing built output. Do not release it as the final package. Add and verify a reproducible packaging fix and rebuild from final source.

Isolated VSIX test `p16e\codex-vsix-small-2` PASSED: activation, both renderers, dynamic chunks, actual CSP, renderer switch, JPG/SVG on both, zero product CSP reports and blocked injection/eval/fetch. `codex-vsix-small-1` passed product checks but failed the injection check because eval-probe was omitted. Original failure logs: `p16e\queue\vsix-csp-small-a1`.

Development build Runtime Debug `p16e\codex-runtime-small-1` PASSED: compute line 5 pause, step to line 6, six-node graph restored; minimum free memory 1725 MiB. No new Hono or performance samples. Existing small fixture keyboard Inspector timeout remains unresolved; E6 comparison absent. The Hono core checks, final-package repeat, keyboard/Inspector, and final build/lint/test remain mandatory. Existing build/lint/205 tests and small fixture lifecycle/fault results are documented below. Performance sample count for this continuation: 0. Screenshots for E6 not yet captured.

---
# P16-E checkpoint — IN PROGRESS (handoff to Codex)

Branch `proto/p16-webgl-renderer`, Draft PR #66 (do not merge). P16-D HEAD `bf25ead`. Code under test was frozen at `12f8da0`; later commits are harness/handoff only. Raw data: `C:\dev\p13\p16-data\p16e` (queue sessions in `p16e\queue\<name>-a<attempt>` + `.log`, summary in `p16e\queue.log`). VSIX: `C:\dev\p13\p16-data\p16e\cogic-p16e.vsix` (18,134,257 B, 65 files). A background queue (`e2e\webgl-compare\p16e-queue.ps1`) may still be running when you read this. Check `Get-Process Code` and `queue.log` before you start another session.

## Done and verified

**E1 CSP (cause and fix).** `webview-ui/index.html` had no CSP `<meta>`. `html.ts` only replaced an existing one, so the nonce policy was never served. `html.ts` now always inserts one policy right after `<head>`, before any script, and removes any existing one. `index.html` stays policy-free, so `vite dev` works. The policy is `default-src 'none'; script-src 'nonce-…'; style-src <cspSource> 'unsafe-inline'; img-src <cspSource> data: blob:; font-src <cspSource>; connect-src <cspSource>; base-uri 'none'; form-action 'none'`. Remote `https:` images were dropped; the logos are inlined `data:` URIs. Pixi needs no eval: `pixi.js/unsafe-eval` replaces both eval checks and the generated sync code.
- Real VS Code, dev build, small fixture: `p16e\csp-small-2` (`MODE=csp`, `FAULT=eval-probe`). Every check PASSES.
  - One policy is served.
  - React Flow and WebGL load. The chunk is fetched and the shaders start: 4 frames, 2 edge meshes.
  - JPG (2672×1760) and SVG (12 vector edge paths, 6 nodes, foreignObject) are valid for both renderers.
  - The product makes zero CSP reports (zero console reports too).
  - Blocked: inline script, page-script `eval` and `new Function` (EvalError), remote script, local script without a nonce, and remote fetch. The violations were reported.
  - DevTools evaluation is exempt from CSP, so the eval probe runs from page script (`fault.ts`, `eval-probe`).
- Unit test `webviewBundle.test.ts` pins the policy.

**E2 lifecycle.**
- `warmRenderer.ts` destroys the renderer when compile or resize fails, and when the warm renderer is unusable. All destruction goes through `destroyRenderer`, which counts in `window.__cogicWebglLedger` (created, destroyed, adopted, failures).
- The scene destroys a renderer that is acquired after disposal and never attaches it.
- The prewarm moved from App to CanvasPane, which also releases it on fallback or switch.
- Fault hooks are test-only: the env var `COGIC_WEBGL_FAULT` becomes a meta. There is no setting or UI.
- Fault results on the small fixture (`p16e\faults*`). All PASS; none sent an analysis request.
  - `chunk`, `create` and `scene` fell back to React Flow with 0 renderers alive.
  - `warm-create`, `compile` and `resize` still drew WebGL with exactly 1 renderer alive. The faulted warm renderer was destroyed and not adopted.
- Lifecycle on the small fixture (`queue\lifecycle-small-a1`) PASSES:
  - Rapid toggles: 1 renderer alive on WebGL, 0 on React Flow, and no analysis request.
  - Superseded analysis: `setData` ran once and 1 renderer is alive.
  - Panel close, then reopen: the old frame detached and the new one has 1 renderer alive.
  - The small fixture's analysis is cached, so the graph rendered before the close. The real "before the graph arrives" case needs Hono, which the guard blocked.

**E3, small fixture only, E build** (`queue\product-small-a1`):
- PASS: settled motion, pan culling, keyboard groups, JPG/SVG export, trace, context loss → restore → unrecovered loss → React Flow. The fallback kept the viewport and collapsed state, ran no analysis, and left 0 renderers alive.
- FAIL: "keyboard selection and Inspector" timed out waiting for the Inspector text `add`. This is probably harness-specific: the small fixture's first keyboard node is `add`. Not investigated.

**Build and tests.** `build:all`, `lint:all`, `npm test` **205 passing**. The VSIX packaged; it contains all 11 chunks and the CSS, and no tests, maps, e2e, `webview-ui` or `node_modules`. `P16_HANDOFF.md` is now excluded.

## Not verified / failed (next steps, in order)

1. **VSIX installed run FAILED: "Cogic webview not found"** (`queue\vsix-csp-small-a1`, with `error.png` and `vsix-install.log`). The install into the isolated `--extensions-dir` succeeded (`ppsssj.cogic-0.0.6`). Find out whether the extension activated, whether the harness's `--disable-extension`/command flow differs without `--extensionDevelopmentPath`, or whether the packaged webview failed to load (check `error.png` and the extension host log under `user-data\logs`). **This is a merge blocker until it passes.**
2. All Hono sessions so far stopped at the 500 MiB guard (switch, interaction, product, lifecycle-hono, 3 attempts each). The host's Chrome was using about 2.5 GB. Rerun with `$env:P16E_ONLY="switch-hono,interaction-hono,product-hono,lifecycle-hono,runtime-small,vsix-csp-hono"; .\e2e\webgl-compare\p16e-queue.ps1`. Use a fresh queue root, or the existing `-aN` folders will make the harness throw.
3. `runtime-small` (Runtime Debug) and the perf sessions are queued. Read `queue.log`. Perf: Hono D2 React Flow/WebGL ×3 with `CYCLES=2` (resource reclaim), Vite D1 WebGL ×3, Vite D2 smoke. Aggregate with `node e2e/webgl-compare/p16d-report.mjs <root>`; the report expects `<set>-<c|d>-<renderer>-<rep>` names, so adapt it for queue names. Compare only with same-condition P16-C runs (`p16d\init\*-c-*`), and normalize by idle FPS.
4. The small-fixture keyboard-selection failure above.
5. E6 design review: not started. Use the Hono `switch-*` screenshots (same graph and camera, both renderers) once `switch-hono` passes. Put them in Desktop `Cogic-WebGL-Comparison\P16-E`.
6. Then update this section and the PR #66 body, and give the merge decision. Mandatory items still open: VSIX run, Hono functional checks.

## Harness additions (`e2e/webgl-compare/run.mjs`)

`MODE=csp | fault (FAULT=<point>) | lifecycle | switch`. `VSIX=<file>` installs into the run's own profile and drops `--extensionDevelopmentPath`. Console CSP messages are captured. The context-loss check now asserts state and ledger. Scripts: `p16e-faults.ps1`, `p16e-queue.ps1` (gate: wait for 1,900 MiB free, then 3 attempts).

---

# P16-D checkpoint — initial render and bundle

Continue on `proto/p16-webgl-renderer` (Draft PR #66, not to be merged). P16-C reference: `8d5e34b`. Codex had not started P16-D (HEAD was `8d5e34b`, clean tree, no P16-D data); everything below was done by Claude Code. React Flow stays the default. Raw data: `C:\dev\p13\p16-data\p16d` (`init\*`, `switch-*`, `smoke-*`, `bundle-p16c.txt`, `bundle-p16d.txt`, `report-all.json`, both VSIX files).

## What changed

- **Bundle split (D2).** `vite.config.ts` drops `inlineDynamicImports`, turns off modulepreload and CSS code splitting. The tracked, hand-synced `webview-ui/vite.config.js(.map)` was removed: Vite resolved it before the `.ts`, so config edits had no effect. `CanvasPane` loads the renderer via `webgl/loadRenderer.ts` → `import("./webglChunk")` (one shared promise, retried after a failure, fallback to React Flow on a chunk error). `html-to-image` loads on the first export. Chunk URLs are relative to `import.meta.url`; no CDN, no new script source, `html.ts` unchanged.
- **Warm renderer (D1/D3).** `webgl/warmRenderer.ts`: when the `canvasRenderer=webgl` message arrives, App loads the chunk and creates one Pixi renderer (1×1, same options) and draws one throwaway sprite/graphics/tiling/edge-mesh item so their programs are linked while the analysis runs. `GraphScene.init` adopts it via `acquireRenderer` (resized), so the context is created once. It is never created while a scene is live, and is destroyed on a switch back to React Flow before use.
- **Atlas and fit (D3).** At the first fit, before anything is painted, the atlas resolution for the fit zoom is chosen immediately (was: paint every card at zoom 1, repaint 180 ms later). `PixiGraphCanvas` fits only if CanvasPane's `onInit` did not move the camera (was: fit 0.1 then fit 0.12).
- **Renderer switch (D4).** A user switch on the same graph keeps the camera: a layout effect reads the outgoing renderer's viewport (React Flow store / scene) before the incoming `onInit`. Group, selection, Inspector state stay in CanvasPane/App as before.
- **Diagnostics.** `stats.init` (renderer, setup, first setData, first frame prep/render, atlas paints, presented), `window.__cogicBoot`, `__cogicWebglChunk`, `__cogicWarmRenderer`; harness `run.boot`; `MODE=switch`; `p16d-batch.ps1` (P16-C webview extracted from its VSIX vs current build); `p16d-report.mjs`.
- `.vscodeignore` excludes the `.vscode-test` junction itself (vsce failed with EISDIR in this worktree).

## Bundle (measured on the built files; VS Code resource timing confirms what each session fetched)

| | P16-C | P16-D |
|---|---|---|
| React Flow session JS | 1 file, 1,167,535 B min / 349,062 B gzip | 1 file (`index-*`), 500,090 B / 155,274 B gzip (−57% / −56%) |
| WebGL session JS | same 1,167,535 B | 8 files, 1,082,884 B (entry + `webglChunk` 402,060 + Pixi WebGL/system chunks); WebGPU, Canvas renderer and html-to-image not fetched |
| Export | in the bundle | `html-to-image` chunk 13,771 B, first export only |
| CSS | 71,045 B | 71,045 B, one file |
| VSIX | 18,143,964 B | 18,152,600 B (+8.6 kB, 66 vs 56 files) |

Entry evaluation (D, `__cogicBoot` − entry `responseEnd`): 23.5–26.8 ms on Hono. P16-C has no marker, and navigation timing inside the webview iframe belongs to the shell document, so no paired parse figure exists for C.

## Initialization (real VS Code, GT 710 / ANGLE D3D11, graph receipt → first WebGL frame)

| Workload | P16-C | P16-D | Change |
|---|---|---|---|
| Small runtime fixture (6 nodes) | 620.5 ms (D build before the warm renderer) | 205.6 ms | −67% |
| Hono D2 (20 nodes / 56 edges) | 498.3 ms (n=1; the P16-C handoff recorded 495.3) | 283.5 ms (full run), 298.9 ms (cold, run guarded later) | −40% to −43% |
| Vite D1 | 725.5 ms (n=1; handoff 717.1) | not measured: 4 attempts guarded during Generate | — |

Hono D breakdown: renderer adopt 63–66 ms (vs ~210 ms create), scene build 60 ms, first frame 128–138 ms (prep 8, render 120–130), 29 atlas paints at resolution 0.5 directly; warm create 118–131 ms + compile 70–72 ms happened during the 2.9 s analysis. Small fixture: first render 298 → 123 ms, renderer 214.5 → 11.8 ms. Remaining first-render cost is texture upload / GPU work, not program linking (the tiling and NineSlice items are batched with the warmed batcher). `setData` ran once at cold.

Memory at cold (renderer / GPU / heap MiB): Hono C 781/167/14, D 742/168/13 and 631/169/13; after input C 573/158/19, D 570/155/17. Pan/Zoom: Hono D Pan 104.7, zoomed Pan 101.8, Wheel 102.2 at 102.7 FPS idle (C 120/120/120 at 120 idle; the session refresh rate differs), zero Long Tasks in both. React Flow D on Hono: 74.5 ms receive → two frames (C React Flow sessions were all guarded).

Small samples: the 8 GB host was in concurrent use; most paired sessions stopped at the 500 MiB guard (logs in `init\*.log`). Treat the Hono figures as n=1–2.

## Verification

- `build:all`, `lint:all`, `npm test`: **205 passing** (new `webviewBundle.test.ts`: one nonce'd module entry, no modulepreload, WebGL/edge shader outside the entry, chunk imported lazily with relative URLs).
- VSIX packaged; contents checked (14 webview files). Not installed into a separate VS Code profile.
- Real VS Code: WebGL sessions loaded the chunk (33–100 ms) and adopted the warm renderer; React Flow sessions fetched only `index-*.js` + CSS; Pan/Wheel ran with `viewportMoved=true`.
- `MODE=switch`, small fixture (`switch-small-2`): React Flow → WebGL and back kept the camera (±0.001 px), selection/Inspector, group state, and sent no analysis request; the WebGL scene was released. The first attempt (`switch-small-1`) found the camera reset on React Flow → WebGL and led to the outgoing-instance fix. The Hono switch run (collapsed groups) was guarded during Generate.
- Not re-run in P16-D: product checks (JPG/SVG export to file, context loss → fallback, keyboard). The code paths are unchanged except the lazy `html-to-image` import and the chunk loader; rerun `MODE=product` in P16-E.

## Finding: no CSP meta in the webview

`webview-ui/index.html` (and the built HTML, also in P16-C) has no `<meta http-equiv="Content-Security-Policy">`; `html.ts` only rewrites one if present, so the nonce-only policy is never applied. Scripts do carry the nonce. P16-D did not add or relax any policy. Adding the meta (scripts nonce-only; styles `cspSource` + inline; images `data:`/`blob:` for exports; fonts) is a separate hardening change and must be verified in VS Code, including the dynamic chunk imports.

## P16-E list

1. Paired Vite D1 (both renderers) and Hono React Flow C/D when RAM allows; Vite D2 smoke; the deferred P16-C large/expanded and regeneration series.
2. `MODE=switch` on Hono (collapsed groups, Aggregate selection) and `MODE=product` (exports, fallback, context loss, keyboard) on the D build.
3. Initialization-failure fallback with the lazy chunk (simulated chunk/renderer failure).
4. CSP meta hardening (above).
5. Optional: first-frame texture upload (two 4 MiB atlas pages for small graphs); WebGL sessions still evaluate React Flow (needed for layout helpers and SVG export).

---

# P16-C checkpoint ? WebGL functional parity

Continue on `proto/p16-webgl-renderer` in `C:\dev\p13\p16-webgl`. Draft PR [#66](https://github.com/ppsssj/Cogic/pull/66) stays open. P16-B at `e8b8ad5497bcf13da7b6fa1571944189d97239f8` is the comparison reference. React Flow is the default.

## Implementation

- `edgeMeshes.ts` uses the existing stroke buffer's signed dash period to identify animated strokes. The shader receives the React Flow 500 ms, 10 px dash-offset cycle through a uniform. Mesh topology and indices are reused during animation. `scene.ts` samples the cached tessellated centerline for the marker and uses the existing duration formula `clamp(length ? 2.5, 1200, 6000)` in milliseconds. The shared CanvasPane policy authorizes each effect. `safe` is static, `legacy` animates eligible dashes, `focused` animates explicitly highlighted eligible dashes, and `safe-marker` puts a marker on explicitly highlighted eligible relations. The existing zoom hysteresis suppresses dashes in the low-detail range. Visible moving effects schedule frames. Hidden documents and disposed scenes stop the loop.
- `scene.ts` applies per-node alpha and transforms over the existing 180 ms collapse and 220 ms expand states. The shared layout and timing determine when the topology and Aggregate edges switch. The transition owns no additional graph or mesh. Per-frame interpolation covers node and group opacity and transforms. Aggregate edge crossfades and interpolated path endpoints remain open.
- `CanvasPane.tsx` temporarily mounts an inert React Flow canvas for SVG export using the existing DOM/vector snapshot pipeline. It removes the temporary tree in `finally`. JPG renders the entire graph using WebGL, flattens it over the existing background, and scales output to the GL texture/renderbuffer limit, an 8,192 px side, and an 8 MP pixel budget. It uses a single-sample offscreen render target to avoid resizing the live canvas and allocating a second multisampled framebuffer. The temporary export atlases are destroyed and the original viewport and atlases are restored. JPG uses quality 0.94 and up to the existing 2? export scale.
- `keyboard.ts` adds semantic controls on entry to the graph. Controls reuse selection and group callbacks and expose focused node, class member, group header, edge and Aggregate Badge targets. The canvas continues to draw the graph.
- Initialization, draw, data, and restoration errors take the existing graph view back to React Flow. After context loss, Pixi can restore the scene. After five seconds without recovery the UI falls back and restores the last camera when available. Theme attribute changes invalidate the existing probes and atlases. The graph and selection state stay in CanvasPane/App.
- `e2e/webgl-compare/run.mjs` has guarded `product` and `runtime` modes. Product checks cover idle/moving frames, geometry reuse on pan, keyboard navigation, export to real files, Trace, and context loss. Runtime starts the existing P15 JavaScript debugger fixture. The benchmark can enable a named `MOTION_POLICY`, reports at least one topology check per Generate cycle, and disables group transitions for the matched P16-B controls.

## Verification state

`build:all`, `lint:all`, and `npm test` passed. The test runner reported 202 passing. The final offscreen JPG build and actual VS Code save are separately verified.

| Feature | P16-C status | Evidence and remaining coverage |
|---|---|---|
| Graph display | PASS | Real VS Code displayed Hono D2, Vite D1, and the 650 fixture. Guarded expanded and Vite D2 input measurements are listed separately. |
| Node / edge selection and Inspector | PASS | Actual VS Code selected getCookie() with the mouse and calculate() by Enter, and displayed each Inspector. Space selected a regular edge and Enter reached the Aggregate Inspector. |
| Source navigation | PASS | Actual Hono double-click opened the source range ending on line 48. Keyboard class-member navigation remains open. |
| File/folder collapse and Aggregate Badge | PASS | The 650 E2E opened all 64 file groups. Hono verified file and folder collapse/expand separately and a dataflow Aggregate Badge with eight relations. The small guarded fixture verified keyboard activation. |
| Zoom/Pan/Fit | PASS | Three Hono D2 and two Vite D1 safe runs exercised Fit, Wheel, Fit Pan and zoomed Pan with a changing viewport. |
| Focus | PASS | Hono selected getCookie() and showed the active one-hop Focus state. The standalone P16-C capture is in the Desktop folder. |
| Trace | PARTIAL | Actual VS Code entered Trace, reached Step 4, and restored the original 12-node graph on exit. Source navigation and independent group-state edits during trace remain open. |
| Runtime Debug | PASS | Actual Node debug session paused at compute(), line 5, selected the node and ancestors in WebGL, stepped over to line 6, and stopped. The normal six-node graph returned. The first attempt stopped at 493 MiB before verifying shutdown. |
| Dataflow Motion | PASS | A live selected relation in VS Code produced legacy and focused dashes, one safe-marker, then static safe. The independent legacy product check observed frame progression with stable edge-work counters. Safe mode stopped at rest. Active performance remains a separate check. |
| Group transition | PARTIAL | VS Code group controls completed sequential and interrupted toggles with normal transitions enabled. Aggregate edges change at the shared layout commit. Animated edge endpoints/crossfades and large-scale visual timing remain open. |
| JPG export | PASS | VS Code saved a full 2672 ? 1760, 340,719-byte JPG from the offscreen WebGL capture. Manual inspection found the file/folder hierarchy, node cards, curves, dashes and arrow tips. Large-graph export memory remains open. |
| SVG export | PASS | VS Code saved a 1336 ? 880 SVG using the existing vector/foreignObject structure. XML parsing found 12 actual edge paths. The temporary React Flow tree was removed. |
| Keyboard accessibility | PARTIAL | Real VS Code Tab, Shift+Tab, node/edge/badge activation, Inspector and consecutive/interrupted group toggles passed. A keyboard class-member/source-navigation run remains open. |
| Renderer fallback | PASS | Real VS Code simulated loss, restored WebGL and observed a new frame. Unrecovered repeat loss switched the existing graph to React Flow. Initialization-failure and full state continuity checks remain open. |

## Guarded performance and memory

The Windows host still uses the existing 1,400 MiB launch / 500 MiB abort rules. One VS Code session ran at a time. The usable C scenes reported hardware WebGL 2 on ANGLE, NVIDIA GeForce GT 710, D3D11. Safe benchmark motion and the group animation flag matched P16-B's static comparison. The timings below refer to the instrumented P16-C checkpoint build. Final export, keyboard and lifecycle hardening was built separately.

| Workload | P16-B valid n, idle FPS, Pan / Wheel / zoomed Pan FPS | P16-C valid n, idle FPS, Pan / Wheel / zoomed Pan FPS |
|---|---|---|
| Hono D2 | 3 ? 102.3 ? 104.9 / 102.5 / 101.9 | 3 ? 120 ? 120 / 119.5 / 120 |
| Vite D1 | 3 ? 103 ? 102.4 / 102.7 / 104.1 | 2 ? 120 ? 119.9 / 120 / 119.9 |
| 650 all expanded | 3 ? 101.8 ? 104.4 / 102.3 / 104.9 | 0 ? All 64 groups opened once, then guarded during settle |
| Vite D2 | 3 ? 102 ? 102.9 / 102.7 / 102.8 | 0 ? Guarded during Generate |
| Vite D2 all expanded | 3 ? 101.7 ? 103.4 / 103 / 99.7 | 0 ? Guarded during Generate |

Hono's normalized Wheel was 99.9% of idle in B and 99.6% in C. Vite D1 was 99.7% in B and 100.0% in C. Gestures in the valid C runs recorded `viewportMoved=true`. The Hono P50/P95/P99 were 8.3/8.5/8.6 ms for Fit Pan, 8.3/8.5/8.5 for Wheel and 8.3/8.5/8.5 for zoomed Pan. Vite D1 recorded 8.3/8.5/about 8.6, 8.3/8.5/8.5 and 8.3/8.5/about 8.6 ms. All valid C input windows recorded zero Long Tasks.

| Case and stage | B renderer / GPU working set / JS heap (MiB) | C renderer / GPU working set / JS heap (MiB) |
|---|---|---|
| Hono Fit | 639 / 161 / 15 | 632 / 158 / 15 |
| Hono after input | 573 / 152 / 19 | 570 / 155 / 19 |
| Vite D1 Fit | 676 / 173 / 22 | 694 / 177.5 / 21.5 |
| Vite D1 after input | 593 / 161 / 24 | 588.5 / 164 / 26.5 |

Hono Fit displayed 20 nodes / 56 edges. Vite D1 Fit displayed 30 nodes / 260 edges. Vite D1 used 1,498,848 vertex and 333,408 index bytes in both versions. Both workloads used 4 MiB each for the card and UI atlases at Fit in both versions. Hono C first draw from graph receipt was 495.3 ms versus 512.1 ms in B. Vite D1 C was 717.1 ms versus 660.1 ms in B. Hono C static analysis had a 3,371.8 ms median. Vite D1 C static analysis took 5,460.3 and 5,831.5 ms. These are separate from graph receipt and draw. Scene and edge pass snapshots are in the raw runs. Some samples captured the last setData pass following the first draw.

All nine Hono C Generate cycles kept the same graph counts and collapsed group IDs. Renderer working set ranged from 566 to 596 MiB, GPU from 151 to 159 MiB, and JS heap from 15 to 19 MiB. Two C Vite D1 runs retained their graph counts and completed three Generate attempts. The first version of the equality check also compared request IDs, so those cycles lack the corrected validation. The D/E regeneration and resource-release series is pending.

Two B attempts failed preflight at 1,025 and 1,263 MiB. The third opened all 64 groups with 52,494 ms harness wall time and 7,808 ms summed click-to-frame, then stopped at 491 MiB during the expanded settle. Three E attempts stopped during Generate at 494, 497 and 493 MiB. The D runs stopped at 496, 497 and 480 MiB during Generate. A final-build D retry stopped at 487 MiB during setup. The third Vite D1 run stopped at 493 MiB during input. The first D smoke stopped during Generate at 474 MiB. Earlier Hono and fixture product attempts stopped at 493 and 488 MiB. These incomplete attempts supply no paired regression result.

Raw attempts are in `C:\dev\p13\p16-data\p16c-safe-expanded`, `p16c-safe-default`, `p16c-smoke`, and `p16c-product-*`. Hono source navigation, Focus, group and pointer checks are in `p16c-interaction-hono`. The successful functional sessions are `p16c-export-recovery`, `p16c-runtime-verify`, `p16c-motion-trace` for animation and keyboard, `p16c-trace-verify` for Trace, and `p16c-motion-policies` for the four policies. Inspect each `result.json` and corresponding `.log`. Admission failures only produce logs.

### Design evidence

Desktop `Cogic-WebGL-Comparison/P16-C/vite-d1-safe-p16b-vs-p16c.png` contains the physically captured 703 ? 815 VS Code panes at Fit, zoom 0.1. Both runs preserved the 182-node / 456-edge analysis payload and 61-node / 260-edge display topology. Direct inspection shows matching strokes, badges and dense placement. The pixel files were identical. The existing TypeScript diagnostic banner is present in both captures. Hono D2 at zoom 0.25746 is also available as `hono-d2-safe-p16b-vs-p16c.png`. Its curves, dash cadence, group boxes and badge outlines matched at Fit. The corresponding raw files differed in about 0.15% of pixels. Actual JPG/SVG exports, the Hono D1 Focus capture, Trace step 4, the paused debugger, and a capture for each Dataflow policy are under the same Desktop folder. The paired React Flow/WebGL Focus attempt stopped at 493 MiB during Generate. Dense expanded, selected class-card comparisons, and shader visual-polish conclusions remain pending.

## Default-renderer decision

Keep React Flow as the default. The functional checks cover typical small graphs. The large guarded input and regeneration series, dense/class-card visual review, group edge interpolation and independent state-continuity checks are still required for a default switch. Build and lint pass, the final unit run reports 202 passing, and the branch stays a draft.

## Resume commands

Run in PowerShell from the worktree. Use fresh output directories. Leave the memory guard thresholds at their existing defaults.

```powershell
npm.cmd run build:all
npm.cmd run lint:all
npm.cmd test

$env:VSCODE_EXE = "$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe"
$env:PLAYWRIGHT_CORE = "C:\dev\p13\review-workbench\node_modules\playwright-core"
$env:MODE = "product"
$env:RENDERER = "webgl"
$env:WORKSPACE = "C:\dev\p11\projects\hono"
$env:FILE = "src/helper/cookie/index.ts"
$env:DEPTH = "2"
node e2e/webgl-compare/run.mjs C:/dev/p13/p16-data/p16c-product-hono-next

$env:MODE = "runtime"
$env:WORKSPACE = "C:\dev\p13\p15rc-data\default-runtime1\workspace"
$env:FILE = "src/server.js"
$env:DEPTH = "0"
node e2e/webgl-compare/run.mjs C:/dev/p13/p16-data/p16c-runtime-next

$env:P16_RENDERERS = "webgl"
$env:P16_REPS = "1,2,3"
$env:P16_CYCLES = "3"
$env:P16_WARM = "0"
$env:P16_SETS = "B-650-d3,DE-vite-d2"
$env:P16_PERF_ROOT = "C:\dev\p13\p16-data\p16c-safe-expanded-next"
& .\e2e\webgl-compare\perf-batch.ps1

$env:P16_SKIP_EXPAND = "1"
$env:P16_SETS = "DE-vite-d2,C-vite-d1,A-hono-d2"
$env:P16_PERF_ROOT = "C:\dev\p13\p16-data\p16c-safe-default-next"
& .\e2e\webgl-compare\perf-batch.ps1
```

Repeat the large matching benchmark with `MOTION_POLICY=legacy` and a fresh output directory. The two Hono legacy input attempts stopped during Generate at 498 and 467 MiB. The small VS Code fixture passed the live policy checks. For a matched active-motion P16-B result, note that its WebGL intentionally renders the static geometry, and record the cost of enabling animation separately from the safe regression comparison. Repeat focused and safe-marker on additional fixtures with a real highlighted Inspector relation. Inspect comparison images at identical graph, camera and DPR. Place actual captures and exported files in Desktop `Cogic-WebGL-Comparison/P16-C`. The shader/coverage and visual-polish review is pending.

Follow-up prompt for the next checkpoint

> Resume P16-C from this branch and Draft PR #66. Read the P16-C checkpoint first. Preserve the P16-B mesh architecture, existing analysis, test guard and React Flow default. Verify the implemented product features using guarded VS Code sessions, fix failed checks, then run the large safe/active benchmark and regeneration series. Put actual screenshots and exports on the Desktop, record only verified features as PASS, update the handoff and PR, and push without merging.

---

# P16 GPU Renderer Prototype — handoff

Living checkpoint for Claude Code / Codex. **Do not mark unfinished work as done. Do not merge into main.**
Last update: 2026-11-30 (Asia/Seoul).

## P16-B results

The reference renderer is P16-A at 7c45fc83fb18cde41abd49d86a0d26121e713bf7. The historical P16-A report follows this section. P16-B completes the optimized 650-node expanded, Vite D2, and Vite D2 expanded scenarios in three guarded runs each. React Flow stays the default.

### Measured cause and changes

A replay of P16-A's Vite D2 workload recorded **3,854 SVG commands and 2,235,377 explicit dash segments** in the active edge rebuild. The legacy field named edgeVertices counted commands. Two builds created 18 Graphics/owned GraphicsContext pairs. Removing the layer container without recursive destruction left nine detached Graphics undestroyed. PixiJS 8.23.0's Container.destroy defaults to detaching children. Direct destroy on an owned Graphics releases its context, whose unload disposes the GPU-side data. The corrected fallback recorded nine destroyed owned contexts and zero missed destroys. Shared gradients and textures remain independently owned.

The cleanup-only Graphics control still built 2,235,633 dash segments, reached **685 MiB JS heap and 1,540 MiB renderer working set**, and hit the unchanged 500 MiB guard at 490 MiB free. The A replay's WebGL buffer probe accounted for about 5.02 MB of live vertex and index allocations at cold Fit (entire webview, decimal bytes), while its initial card atlas accounted for 4 MiB. These observations isolate CPU-side path splitting, Graphics instruction and tessellation work as the dominant measured allocation pressure. The old teardown was also incorrect. The probe does not attribute every retained JS byte or measure driver VRAM.

P16-B caches tessellated paths by edge ID, path type, lane and handle geometry. An adaptive curve sampler retains the original React Flow routes. Z-ordered indexed chunks use one geometry for solid and dashed rendering. The shader applies the existing dash/gap lengths to cumulative path distance and estimates pixel coverage. Style writes update their own buffers. The rounded arrow uses one fill so alpha does not stack between its fill and outline. Chunks and stroke/curve/arrow bounds filter visible indices with a viewport margin, including crossing edges with both endpoints outside the view. Pan and zoom reuse routes and GPU objects; zoom's low-detail transition updates a uniform and label textures. Deleting edges discards their path records and destroys obsolete chunk buffers. The WebGL 1/Graphics comparison path keeps explicit owned-resource teardown.

A full 650-node example recorded 130 setData calls across the 64 header clicks and settled states, 53,238 route builds and 102,254 cache hits. The first click added two meshes and rebuilt 280 routes as the layout moved. At sampled Fit the scene held 28 meshes, 120,906 vertices and 347,526 index slots, with zero CPU dash segments. Chunk repacking still occurs when membership or geometry changes. The visible edge count comes from submission bounds and their margin, so it can include a curve whose bounding box intersects the view although its stroke does not. Wheel and Pan do not change payload or edge semantics.

Visual renderer switches removed the old scene and took tracked vertex/index allocations back to zero. The first expanded 650 switch accounted for 10,184,308 bytes before teardown and observed 218 buffer deletes. The WebGL probe records bufferData sizes and observed deleteBuffer calls. The per-mesh byte figures use typed buffer capacity, including slots that may be outside the submitted range.

### Performance

Frame rates and percentiles are medians of the recorded runs. Each accepted P16-B input phase moved the viewport, retained its GraphPayload counts and request ID, and preserved the intended path. Static analysis uses the extension's depth timer. React Flow's first-frame estimate is the two-rAF checkpoint. Pixi's first draw is measured separately from that checkpoint and from graph receipt. The shared layout column is nodes / drawn edges / edge objects. The build columns are the latest setData snapshot at cold settle and include label work in the edge pass. All three release D runs had one setData and built 831 routes. In release C, two runs had a second setData with 260 route cache hits each. The 2.8 ms C median includes those cached passes. The single C first-build snapshot was 38.6 ms. A dash indicates unavailable data. B and E first-render columns describe their collapsed preload.

| Case | Renderer | Cold samples | Static analysis (ms) | Receive -> 2 rAF (ms) | First Pixi draw (ms) | Shared layout (ms) | Scene / edge build (ms) |
|---|---|---|---|---|---|---|---|
| B | React Flow | 3 | 1347.2 | 100 | - | 2.2/10.4/0.8 | -/- |
| B | P16-A | 1 | 1986.6 | 135.4 | 380.1 | 2/10.9/0.8 | 87.7/46.8 |
| B | P16-B | 3 | 1370.5 | 124.1 | 478.3 | 2.2/11.4/1 | 52.4/20.1 |
| D | React Flow | 3 | 10498.5 | 285.1 | - | 6.3/37.2/2.2 | -/- |
| D | P16-A | 3 | 10440.6 | 168.2 | 1459.3 | 8.5/35.3/1.7 | 663.3/479.2 |
| D | P16-B | 3 | 10371.3 | 160.1 | 697.8 | 5.2/30.6/1.7 | 141.7/82.9 |
| E | P16-B | 3 | 10930.8 | 172.1 | 733 | 5.5/36.5/2.1 | 145.6/82.2 |
| C | React Flow | 3 | 6341.7 | 189.2 | - | 3/6.6/0.7 | -/- |
| C | P16-A | 3 | 6348.6 | 141.7 | 623.2 | 3.5/9.5/0.8 | 82/81.4 |
| C | P16-B | 3 | 5395.2 | 135.9 | 660.1 | 3.2/5.8/0.7 | 3.2/2.8 |
| A | React Flow | 3 | 3736.5 | 87.4 | - | 2.5/2.4/0.5 | -/- |
| A | P16-A | 3 | 3676.2 | 130.7 | 353.2 | 2.3/2.1/0.5 | 69.2/27.5 |
| A | P16-B | 3 | 2953.4 | 118 | 512.1 | 1.9/2.2/0.5 | 53.1/15.9 |

On Vite D2, edge build was **82.9 ms**, 83% below P16-A, and first Pixi draw was **697.8 ms**, 52% earlier. The Fit renderer working set was **775 MiB**, 43% below the midpoint of the two P16-A Fit snapshots (1,313 and 1,429 MiB). React Flow is measured with the same pane workload. The read-only GPU probe reported WebGL 2 through ANGLE/D3D11 on the GeForce GT 710.

| Case | Renderer | Input runs | Idle FPS | Fit Pan / Wheel / zoomed Pan FPS | Fit nodes / edges |
|---|---|---|---|---|---|
| B | React Flow | 3 | 102.1 | 87.9/25.7/67.7 | 95/886 |
| B | P16-A | 0 | - | -/-/- | -/- |
| B | P16-B | 3 | 101.8 | 104.4/102.3/104.9 | 114/910 |
| D | React Flow | 3 | 102.8 | 93.7/11.8/39.9 | 24/519 |
| D | P16-A | 0 | - | -/-/- | -/- |
| D | P16-B | 3 | 102 | 102.9/102.7/102.8 | 26/514 |
| E | React Flow | 0 | - | -/-/- | -/- |
| E | P16-A | 0 | - | -/-/- | -/- |
| E | P16-B | 3 | 101.7 | 103.4/103/99.7 | 91/1715 |
| C | React Flow | 3 | 120 | 110/21.3/92.4 | 27/260 |
| C | P16-A | 3 | 120 | 118/105/82.1 | 30/260 |
| C | P16-B | 3 | 103 | 102.4/102.7/104.1 | 30/260 |
| A | React Flow | 3 | 120.1 | 117.6/36.7/117.4 | 20/56 |
| A | P16-A | 3 | 120 | 119.8/120/118.5 | 20/56 |
| A | P16-B | 3 | 102.3 | 104.9/102.5/101.9 | 20/56 |

P16-A and archived React Flow Hono/Vite D1 ran near 120 idle rAF/s. The first P16-B Hono/Vite D1 batch ran near 101–102 idle rAF/s, so raw FPS across those cadences does not isolate a renderer regression. The idle column gives the cadence for the selected comparison set. P16-B Wheel stays near its session cadence. Input statistics are rAF samples rather than GPU presentation timing.

| Case | Baseline | Matching cameras for Fit Pan / Wheel / zoomed Pan |
|---|---|---|
| B | React Flow | 3/3/3 |
| D | React Flow | 3/3/3 |
| C | React Flow | 3/3/3 |
| C | P16-A | 3/3/3 |
| A | React Flow | 3/3/3 |
| A | P16-A | 3/3/3 |

| Case | Renderer | Gesture | P50 / P95 / P99 (ms) | Long task count / total ms |
|---|---|---|---|---|
| B | React Flow | pan | 9.3/24.9/37.7 | 0/0 |
| B | React Flow | wheel | 10/266/277.2 | 0/0 |
| B | React Flow | panZoomed | 9.5/19.4/177.2 | 0/0 |
| B | P16-B | pan | 9.3/10.3/10.5 | 0/0 |
| B | P16-B | wheel | 9.6/10.4/10.5 | 0/0 |
| B | P16-B | panZoomed | 9.3/10.3/10.5 | 0/0 |
| D | React Flow | pan | 9.8/19.3/30.4 | 0/0 |
| D | React Flow | wheel | 10.2/493.1/581.2 | 0/0 |
| D | React Flow | panZoomed | 10/83.9/464.2 | 0/0 |
| D | P16-B | pan | 9.5/10.4/10.6 | 0/0 |
| D | P16-B | wheel | 9.7/10.4/10.5 | 0/0 |
| D | P16-B | panZoomed | 9.4/10.5/10.7 | 0/0 |
| E | P16-B | pan | 9.3/10.3/10.5 | 0/0 |
| E | P16-B | wheel | 9.5/10.4/10.4 | 0/0 |
| E | P16-B | panZoomed | 9.3/10.4/10.5 | 0/0 |
| C | React Flow | pan | 8.3/16.6/25 | 0/0 |
| C | React Flow | wheel | 8.4/200/650 | 0/0 |
| C | React Flow | panZoomed | 8.3/24.9/75 | 0/0 |
| C | P16-A | pan | 8.3/8.5/16.7 | 0/0 |
| C | P16-A | wheel | 8.3/8.5/8.6 | 2/283 |
| C | P16-A | panZoomed | 8.4/25.1/33.3 | 0/0 |
| C | P16-B | pan | 9.9/10.4/10.5 | 0/0 |
| C | P16-B | wheel | 9.8/10.4/10.6 | 0/0 |
| C | P16-B | panZoomed | 9.3/10.3/10.4 | 0/0 |
| A | React Flow | pan | 8.3/8.5/16.5 | 0/0 |
| A | React Flow | wheel | 8.4/149.9/150.1 | 0/0 |
| A | React Flow | panZoomed | 8.3/8.5/16.7 | 0/0 |
| A | P16-A | pan | 8.3/8.5/8.6 | 0/0 |
| A | P16-A | wheel | 8.3/8.5/8.5 | 0/0 |
| A | P16-A | panZoomed | 8.3/8.5/16.5 | 0/0 |
| A | P16-B | pan | 9.3/10.3/10.5 | 0/0 |
| A | P16-B | wheel | 9.6/10.4/10.6 | 0/0 |
| A | P16-B | panZoomed | 9.6/10.5/10.6 | 0/0 |

### Expansions, working sets and limits

| Case | Renderer | Clicks per completed expand | Sum click-to-frame (ms) | Harness wall (ms) | Expansion Long Task total (ms) |
|---|---|---|---|---|---|
| B | React Flow | 64 | 10643 | 163259 | 10341 |
| B | P16-B | 64 | 4549 | 43421 | 3980 |
| E | P16-B | 181 | 19347 | 155647 | 16810 |

The expansion wall clock also includes camera navigation and harness waits. The direct 650-node P16-A runs hit the memory guard during expansion, including the instrumented replay at 399 MiB free, so their expanded FPS is unavailable. All three P16-A Vite D2 runs hit the memory guard at 285–494 MiB free around zoomed input and never reached E. The historical React Flow E attempts did not finish. The longest opened at least 100 groups and timed out on a header interaction. That is a harness/UI interaction limit rather than an observed memory-guard abort. The short smoke measurements that accidentally changed the 650 root file were excluded.

| Case | Renderer | Fit heap / renderer / GPU / total (MiB) | Post-input heap / renderer / GPU / total (MiB) | Last regenerate heap / renderer / GPU / total (MiB) | Mesh capacity V/I (bytes) |
|---|---|---|---|---|---|
| B | React Flow | 58/937/318/1906 | 75/929/335/1909 | 85/936/287/1883 | -/- |
| B | P16-B | 68/690/303/1647 | 50/611/219/1494 | 67/648/237/1549 | 6287112/1390104 |
| D | React Flow | 42/777/158/2099 | 28/768/463/2102 | -/-/-/- | -/- |
| D | P16-B | 36/775/183/2138 | 33/590/164/1633 | -/-/-/- | 5104372/1138044 |
| E | P16-B | 278/1046/347/2209 | 161/815/309/1982 | -/-/-/- | 23420904/5195832 |
| C | React Flow | 24/730/162/1997 | 18/713/740/2320 | 18/716.5/257.5/1846 | -/- |
| C | P16-A | 85/795/174/2044 | 343/1009/373/2251 | 524/1222/268/2371 | -/- |
| C | P16-B | 22/676/173/1930 | 24/593/161/1621 | 20/585/176/1653 | 1498848/333408 |
| A | React Flow | 14/788/167/1914 | 12/611/343/1727 | 15/587/238/1614 | -/- |
| A | P16-A | 20/808/170/1965 | 20/570/161/1503 | 22/617/170/1559 | -/- |
| A | P16-B | 15/639/161/1781 | 19/573/152/1491 | 16/595/156/1521 | 283192/62664 |

The 8 GB harness still requires 1,400 MiB free before launch and stops at 500 MiB free. The expanded E scene contained 1,263 display nodes and 4,354 edges from the unchanged 1,305-node / 4,581-edge graph. The optimized E recordings included a minimum of 939 MiB free. One expanded E fit allocated about 24 MiB card atlas and 4 MiB UI atlas. Its mesh capacity was 23,420,904 vertex and 5,195,832 index bytes. The probe accounted for 30,940,664 vertex and 4,834,872 index bytes across the webview at that point. This includes non-edge allocations; CPU backing arrays and driver working set are distinct. Regeneration figures use natural garbage collection. D/E have no repeat Generate series in the batch.

### Visual and interaction evidence

| Canvas | Views | P16-A pixels over threshold | P16-B pixels over threshold |
|---|---|---|---|
| 650 expanded | fit / in4 / in8 | 6.47% / 9.82% / 17.32% | 3.35% / 4.19% / 13.92% |
| Nested class | fit / in4 | 1.45% / 2.17% | 0.92% / 1.70% |
| Hono | fit / in3 / in6 | 1.18% / 2.13% / 2.70% | 0.94% / 1.86% / 2.57% |
| Hono Focus | fit / in3 / in6 | 0.23% / 0.26% / 0.59% | 0.24% / 0.26% / 0.60% |

The screenshots use the same graph, viewport and DPR within each pair and are in Desktop/Cogic-WebGL-Comparison/P16-B. In the 650 view the formerly fragmented vertical strokes are continuous at Fit. Zoomed density, stroke brightness, dash alignment and small arrow silhouettes still differ. Nested card borders and the lower handle align more closely. Badge borders, small text, and selected glows retain minor differences from browser-rendered CSS. The multiply and middle-dot glyphs match the original UI after the encoding correction. Real VS Code checks passed for Hono selection, Inspector, Aggregate Badge, Focus, file/folder toggles, Pan/Zoom/Fit, node drag and source navigation, and for nested member selection/source navigation. Drag is outside the renderer timing comparison.

### Status

Keep P16-B as a substantially improved opt-in experiment. Defer the default switch while dense-view parity remains incomplete and export, keyboard accessibility, Dataflow animations and group transitions are unavailable in WebGL. Hono first Pixi draw rose from 353.2 ms in P16-A to 512.1 ms in the release repeat. Chunk repacks also remain a cost during expansion. The release build passed build:all, lint:all through pretest, and npm test (202 tests). The release webview bundle was 1,156.05 kB minified and 347.51 kB gzip. The renderer changes preserve the existing analysis, relation data, and React Flow default.

Raw data and logs are under C:/dev/p13/p16-data. Major outputs are p16b-baseline, p16b-graphics-control, p16b-final, p16b-b-final, p16b-rf, p16b-d-rf, p16b-d-release, p16b-expanded and p16b-light-release. p16b-final-tables.txt contains a text aggregation. The retained Graphics path can be profiled with EDGE_MODE=graphics, the buffer probe with EDGE_PROFILE=1, and the D-only baseline with P16_SKIP_EXPAND=1.

## Repository state

| | |
|---|---|
| Repository | https://github.com/ppsssj/Cogic (push remote **`github`**; `origin` is a local bundle and rejects pushes) |
| Branch | `proto/p16-webgl-renderer` |
| Base | `main` @ `eab531ca7e3b5577dbbe1151279a47083f0cdbae` (PR #65 merged) |
| Prototype under test | `8cb511a61002093b4f46e140a8ad098c57486fb2` |
| Draft PR | https://github.com/ppsssj/Cogic/pull/66 (Draft, do not merge) |
| Local worktree | `C:\dev\p13\p16-webgl` |
| node_modules | root `node_modules` and `.vscode-test` are junctions to `C:\dev\p13\p12e6-product\...` (untracked). `webview-ui/node_modules` is a real install (`npm ci` + `pixi.js@8.23.0`). |
| Data (not committed) | `C:\dev\p13\p16-data\` (harness outputs); screenshots also in `%USERPROFILE%\Desktop\Cogic-WebGL-Comparison\` |

Scope limits (unchanged): no analyzer change, no C1 / GT v1 / scorer / PR #62 / Workbench change, no new relation
kinds, React Flow stays the default renderer, no removal of existing performance work.

## Status

### Done (implemented and observed in real VS Code)
- `pixi.js@8.23.0` (pinned; latest stable, published 2026-11-11), with `import "pixi.js/unsafe-eval"` for the
  nonce-only CSP. `autoDetectRenderer({preference:"webgl"})`; the backend is checked (`stats.renderer === "webgl"`,
  `stats.webglVersion`, `stats.gpu`).
- WebGL renderer, `webview-ui/src/webgl/`:
  - `css.ts`: Canvas2D painter for CSS boxes (outer and inset shadows, gradients, per-side borders), plus text.
  - `styleProbe.ts`: hidden templates with the real class names give theme colors, fonts, sizes and handle boxes.
  - `model.ts`: node boxes, z order, handle anchors, painters for cards, headers, badges and labels.
  - `atlas.ts`: 1024 px Canvas2D atlas pages (one GPU texture each) and zoom resolution buckets.
  - `edges.ts`: React Flow's own `getBezierPath` / `getSmoothStepPath`, dashes, ArrowClosed markers.
  - `scene.ts`:
    - on-demand rendering (no ticker), camera, culling;
    - edge layers with prebuilt dashed and solid variants (low-detail mode toggles visibility only);
    - badges at screen scale `max(1, 1/zoom)` with declutter;
    - hit testing, hover, drag, pulses;
    - context loss handling, `destroy()`.
  - `PixiGraphCanvas.tsx`: the React host. It sets CanvasPane's `rfRef` to a ReactFlowInstance-compatible
    adapter (`fitView`, `setCenter`, `setViewport`, `getViewport`, `zoomIn`/`zoomOut`, `getNode`/`getNodes`), so the
    existing viewport effects work unchanged.
  - `webgl.css`: probe and canvas styles.
- CanvasPane:
  - when `renderer === "webgl"`, renders `<PixiGraphCanvas nodes={displayNodes} edges={edges}>`, the same arrays
    React Flow gets;
  - overlays (zoom, focus, fit, banners, trace controls) are shared through `canvasOverlays`;
  - export throws "not available in the experimental WebGL renderer yet".
- Hidden setting `cogic.experimental.renderer` ("webgl" or anything else = React Flow), sent as the
  `canvasRenderer` message. It is added to the allowlist in `webview-ui/src/lib/vscode.ts`.
- Webview stays a single bundle (`inlineDynamicImports`). **Note:** `webview-ui/vite.config.js` is a tracked compiled
  copy that Vite loads before `vite.config.ts`; both carry the option. The bundle grows from 883 KB to 1,139 KB (Pixi),
  for both renderers.
- Harness `e2e/webgl-compare/run.mjs`, `diff.py`, `visual-batch.ps1`, `perf-batch.ps1` (copies of `C:\dev\p13\p16-data\*.ps1`).
- Pure parsers moved to `src/shared/cssValues.ts` and `src/shared/pathGeometry.ts`, with tests in
  `src/test/webglGeometry.test.ts`.

### Build and test checkpoint

- `npm run build:all` passed. The JavaScript bundle is 1,139.95 kB minified and 342.24 kB gzip. Vite reports its bundle-size warning.
- `npm test` ran `compile` and `lint:all` through `pretest`, then passed all **202 tests** in VS Code 1.148.0. The diff from the PR #65 base adds seven tests in `webglGeometry.test.ts` to the 195 inherited tests.
- The previous 650-node visual attempt produced pipeline events only. The replacement completed under `vis-650-codex`.
- The initial Hono repetitions exposed a swallowed React Flow Fit click after wheel input. The harness now verifies the fitted viewport before measuring zoomed Pan. Repetitions with mismatched camera states are excluded from matched summaries.

### Visual review

| Graph | Views | Pixels over 24/255 channel difference |
|---|---|---:|
| Hono D1 | fit / in3 / in6 | 1.18% / 2.13% / 2.70% |
| Hono D1, `getCookie()` selected with Focus | fit / in3 / in6 | 0.23% / 0.26% / 0.59% |
| r4 class card and `find()` member | fit / in4 | 1.45% / 2.17% |
| 650 raw graph nodes, all groups expanded | fit / in4 / in8 | 6.47% / 9.82% / 17.32% |

Directly inspected the fitted and enlarged pairs at matching viewports. Card positions, port placement and interface/method pills are close. WebGL text and Aggregate Badge lettering soften at fractional zoom. Badge outlines are darker and several badges differ in vertical placement by a few pixels. The class card is slightly shorter at the bottom in WebGL, which changes the end of the nearby connector and the space beneath the member row. Group backgrounds and outlines are recognizable, with visible differences in the gradient, background dots and shadow softness. Solid Bézier and dashed step routes broadly follow the same paths. At fit scale, React Flow's strokes look thicker and some WebGL dashes, joins and arrows appear sharper or dimmer. Both show the selected outline and muted Focus context. The diffuse shadow around the selected card is stronger in React Flow. Both Hono captures include the workspace's TS6504 notice.

The 650-node fixture needed 64 header clicks. The live WebGL switch displayed 659 scene nodes (groups included), 1,266 edges, zero collapsed groups, and zero aggregate badges. Both renderers agreed on the fitted transform at the 0.1 minimum zoom, which clips the very tall expanded graph. The displayed group and card positions match closely. The densest edge columns differ visibly from fit through in8. React Flow has more continuous bright blue and grey strokes, while WebGL has thinner, broken or jagged strokes and more individually visible curves. These differences materially change contrast and visual density. The fixture dipped to 517 MiB of free system RAM during the visual pass.

The comparison PNGs and difference maps are in the user Desktop's `Cogic-WebGL-Comparison` folder.

### Known gaps (not ported or approximate; must be listed in the final report)
- Export (JPG/SVG) is not ported; it throws a clear error.
- Not ported in WebGL:
  - legacy dataflow dash animation (`edge.animated`);
  - the `focused`-policy moving marker (`FlowMarker`);
  - expand/collapse CSS transitions (`--expanding` and `--collapsing` show at the end state; collapsing nodes alpha 0).
- Keyboard focus and accessibility: badges and headers are not focusable DOM buttons (React Flow's are). No Tab order.
- Diagonal CSS gradients (folder 135deg) are mapped corner to corner in WebGL (an approximation; the gradient is subtle).
- Dashed group borders use a 3×width dash (an approximation of Chrome's dashed border).
- Group outer shadows use a 9-slice shadow texture; inset rings are vector strokes.
- Edge alpha: the arrow fill and stroke overlap at partial opacity (SVG applies opacity per element); slightly darker
  arrows on muted edges.
- Node drag is a WebGL-only addition (React Flow runs with `nodesDraggable={false}`). Groups are not draggable (dragging
  them pans, as in React Flow). Drag positions reset on any layout change.
- `window.__cogicWebglStats` and `window.__cogicWebglDebug.geometry()` are read-only diagnostics for the harness.

## Interaction verification

Playwright drove real clicks, wheel, keys and pointer drags in the VS Code extension development host. The class and Hono runs were separate sessions.

| Check | Evidence |
|---|---|
| Code node selection and Inspector | Clicking `getCookie()` selected the WebGL node and exposed `getCookie` in Inspector. |
| General node source | Double-clicking `getCookie()` focused the Hono source editor and selected through line 48, column 2. |
| Class member selection and source | Clicking the nested `find()` member selected `find` in Inspector. Double-click focused the editor and selected through line 9, column 41. |
| File and folder groups | The Hono `index.ts` file header and `src` folder header each toggled to collapsed and back to expanded. |
| Aggregate Badge | Clicking the Dataflow ×8 badge opened the aggregate Inspector with eight original relations. |
| Focus | The one-hop control became active after node selection. The comparison also shows dimmed context, a selected outline and a strong React Flow shadow. |
| Zoom, Pan and Fit | Zoom increased from 0.1841× to 0.2209×, drag moved the camera by (−90, +55) px, and Fit restored the original camera. |
| WebGL node drag | The card moved 43.9 px. Camera benchmark drags started in free space and kept node drag out of the comparison. |

## Performance measurement

The sequential batch used an Intel Core i5-9400F, nominal 8 GB system RAM, Windows 11 and an NVIDIA GeForce GT 710. The WebGL diagnostic reported WebGL 2 and `ANGLE (NVIDIA, NVIDIA GeForce GT 710 (0x0000128B) Direct3D11 vs_5_0 ps_5_0, D3D11)`. This is the hardware rendering path. Test profiles explicitly used static Dataflow (`safe`) and disabled CSS animations and transitions in both canvases. Each VS Code session owned a separate profile and only one session ran at a time. The harness starts with at least 1,400 MiB free and closes the session below 500 MiB. The workspaces were Hono `cd50668`, Vite `3567471`, and the deterministic 650-node fixture.

The analysis timer covers the extension's `depth.begin` to `depth.end` work. Timings from webview receipt start after analysis and transfer. The shared three layout columns measure node layout/build, drawn-edge construction and edge-object mapping. The two-rAF checkpoint measures the shared commit path. Pixi's first canvas draw is separately timed from receipt and can occur much later than the shared checkpoint. The harness measures Pixi object build directly. React Flow has no isolated renderer-object timer in this harness.

FPS is the webview's rAF rate. Frame delays and long tasks come from that process. The final gesture protocol keeps the pointer path inside the webview and uses identical Fit and wheel origin conventions. Comparisons require actual camera movement, matching starting and ending transforms, and the intended pan displacement. Earlier warm or mismatched submissions remain in the raw logs.

Windows process working sets are sampled in MiB. The GPU figure is the GPU process's working set, and the peak columns sum process-reported lifetime peaks. Repeat Generate uses a separate settle interval of three seconds before the working-set sample. These are snapshots with natural garbage collection. React Flow counts mounted node and SVG edge elements. WebGL reports viewport-culled node sprites (including its culling margin) and the renderer's edge list size. Individual WebGL paths that survive screen clipping are unavailable from the current diagnostics.

### Matched analysis and first frame


| Case | Renderer | Cold pairs | Static analysis (ms) | Receive to commit (ms) | Receive to two rAF (ms) | Shared node / edge stages (ms) | Pixi build / actual first canvas draw (ms) |

|---|---|---:|---:|---:|---:|---:|---:|

| A | reactflow | 3 | 3736.5 | 32.5 | 87.4 | 2.5/2.4/0.5 | —/— |

| A | webgl | 3 | 3676.2 | 33.8 | 130.7 | 2.3/2.1/0.5 | 69.2/353.2 |

| B | reactflow | 0 | — | — | — | —/—/— | —/— |

| B | webgl | 0 | — | — | — | —/—/— | —/— |

| C | reactflow | 3 | 6341.7 | 45.3 | 189.2 | 3/6.6/0.7 | —/— |

| C | webgl | 3 | 6348.6 | 42.8 | 141.7 | 3.5/9.5/0.8 | 82/623.2 |

| D | reactflow | 3 | 13291.4 | 88.7 | 301.6 | 6.4/38.9/2 | —/— |

| D | webgl | 3 | 10440.6 | 85 | 168.2 | 8.5/35.3/1.7 | 663.3/1459.3 |

| E | reactflow | 0 | — | — | — | —/—/— | —/— |

| E | webgl | 0 | — | — | — | —/—/— | —/— |


### Individually matched gestures


| Case | Gesture | Matched pairs | React Flow FPS and P50/P95/P99 (ms) | WebGL FPS and P50/P95/P99 (ms) | Long tasks count/ms RF → GL |

|---|---|---:|---:|---:|---:|

| A | pan | 3 | 117.6 (8.3/8.5/16.5) | 119.8 (8.3/8.5/8.6) | 0/0 → 0/0 |

| A | wheel | 3 | 36.7 (8.4/149.9/150.1) | 120 (8.3/8.5/8.5) | 0/0 → 0/0 |

| A | panZoomed | 3 | 117.4 (8.3/8.5/16.7) | 118.5 (8.3/8.5/16.5) | 0/0 → 0/0 |

| C | pan | 3 | 110 (8.3/16.6/25) | 118 (8.3/8.5/16.7) | 0/0 → 0/0 |

| C | wheel | 3 | 21.3 (8.4/200/650) | 105 (8.3/8.5/8.6) | 0/0 → 2/283 |

| C | panZoomed | 3 | 92.4 (8.3/24.9/75) | 82.1 (8.4/25.1/33.3) | 0/0 → 0/0 |


### Samples and coverage limits

| Case | Graph under test | Fit nodes / edges, React Flow → WebGL | Result |
|---|---|---|---|
| A | Hono depth 2, 107 graph nodes | 20 / 56 → 20 / 56 | See matched gesture counts above. |
| B | 650-node fixture, 64 groups opened | 95 / 886 → 114 / 1,266 in the synchronized visual run | React Flow finished one dedicated full measurement. WebGL direct expansion hit the memory guard, so full-graph timings remain unpaired. |
| C | Vite depth 1, 182 graph nodes | 27 / 260 → 30 / 260 | Three matched input pairs. |
| D | Vite depth 2, 1,305 graph nodes | 24 / 519 → 26 / 831 before the guard | Three paired cold samples. All three WebGL sessions hit the memory guard around zoomed Pan before a complete input sequence. |
| E | Vite depth 2, all groups expanded | — | WebGL sessions stopped during D. The longest React Flow attempt opened at least 100 groups, then timed out three times on the `http.ts` header. Two other baseline attempts were stopped during expansion after preserving the D results. |

B's dedicated React Flow attempt spent 161.16 s in the harness, including fit, searching and navigation. Its 64 click-to-frame times totaled 13.01 s, with 11.08 s of observed long-task duration across those click windows. The standalone expanded samples had 95.8, 25.7 and 78.2 FPS for Fit Pan, Wheel and zoomed Pan. The corresponding P50/P95/P99 gaps were 8.4/24.9/41.6, 8.4/283.2/291.7 and 8.3/16.6/158.4 ms. All three moved the viewport. The three input windows reported zero long tasks. In the same retry, the collapsed preload took 120.1/139.7 ms to the two-rAF checkpoint for React Flow/WebGL. The first Pixi canvas draw arrived at 371.0 ms. The WebGL guard fired after five successful header clicks.

| Memory guard failure | Free system RAM at abort (MiB) |
|---|---|
| B WebGL, initial #2 / initial #3 / retry | 355 / 360 / 390 |
| D WebGL, #1 / #2 / #3 | 285 / 418 / 494 |

### Working sets and regeneration

| Scenario | Renderer | Fit renderer / GPU / all (MiB) | Post-input renderer / GPU / all (MiB) | Renderer / GPU peaks (MiB) | Last regenerate renderer / GPU / all (MiB) | Min free (MiB) |

|---|---|---:|---:|---:|---:|---:|

| A | reactflow | 788/167/1914 | 611/343/1727 | 840/344 | 587/238/1614 | 2039 |

| A | webgl | 808/170/1965 | 570/161/1503 | 825/177 | 617/170/1559 | 2045 |

| C | reactflow | 730/162/1997 | 713/740/2320 | 994/817 | 716.5/257.5/1846 | 1472 |

| C | webgl | 795/174/2044 | 1009/373/2251 | 1321/373 | 1222/268/2371 | 1444 |

The expanded B baseline recorded renderer/GPU/all working sets of 937/315/1,906 MiB at Fit, 916/335/1,906 MiB after input, and 901/278/1,840 MiB after two regenerations. Its renderer and GPU peak sums were 1,173/621 MiB. During D the React Flow fit median was 766/164/2,144 MiB for renderer/GPU/all. Two WebGL fit snapshots before the guard were 1,313/182/2,656 and 1,429/178/2,776 MiB. The D WebGL cold JS heap was 595–707 MiB. Its Pixi object build took 649–780 ms, with 449–553 ms in edge construction. The fitted card atlas was 4 MiB in those samples. The snapshots identify scene creation and transient memory pressure as bottlenecks. The raw cycles show natural working-set changes, including incomplete regeneration data for one C React Flow session whose explicit request was superseded at the frame checkpoint.

### Release decision

Keep the prototype opt-in and defer the production transition. In the 3-pair Vite D1 sample, WebGL narrowed wheel frame gaps, with a median 105 FPS versus 21.3 FPS, and recorded two long tasks totaling 283 ms during Wheel. Zoomed Pan had a median 82.1 FPS in WebGL and 92.4 FPS in React Flow. The dense fixture showed material visual differences, and the 8 GB runs exposed reproducible WebGL memory pressure. The bundle cost and the recorded feature gaps also apply to a full migration.

Raw results are in `C:\dev\p13\p16-data` under `perf-codex`, `perf-retry`, `perf-b-retry`, `perf-a-final` and their logs. `comparison-tables.md` contains the aggregation and excluded attempts. The matched A runs use `perf-retry` #3 and `perf-a-final` #1–2. The matched C runs use `perf-retry` #1–3. D cold uses `perf-codex` #1–3. Logs from earlier harness attempts remain in the same data directory.

## Bundle and switch cost

The prototype still ships one nonce-loaded webview script to both renderers. The React Flow path carries about 257 kB more minified JavaScript (roughly 29% over the 883 kB baseline). A separate renderer entry could remove this cost from the default path. Selecting an entry when constructing the webview would require an asset manifest, a renderer-switch reload policy, and a production webview CSP check. Keeping the current live switch would require a permitted loader and state transfer on the switch. Both options remain investigation items.

## Design decisions (and why)
- **Shared computation:** both renderers take CanvasPane's final `displayNodes` / `edges`, so layout, file/folder
  groups, aggregation, focus classes, selection and diagnostics are identical by construction.
- **Style probe instead of hard-coded colors:** VS Code theme variables plus `color-mix` resolve in the browser; the
  probe reads computed values from hidden elements with the real classes. Hover rules are copied under
  `.cgProbeHover` in `webgl.css` (the webview stylesheets are cross-origin, so their rules cannot be read). **Keep in
  sync with CanvasPane.css.**
- **Cards as Canvas2D textures in atlas pages:** exact CSS-like painting (gradients, shadows, ellipsis) with few draw
  calls. Resolution buckets (`resolutionBucket(zoom * dpr)`, 0.25–4) are re-rasterized after the zoom settles (180 ms),
  only for visible items, so memory stays near the screen size.
- **Edges as vectors:** React Flow's path functions give identical curves; geometry is rebuilt only on data or state
  change (or low-detail toggle), never on pan or zoom.
- **Z order:** all nodes (style zIndex, then array order), then all edges (edge zIndex), then labels and badges.
  This matches React Flow v11: each edge z-level is its own `<svg class="react-flow__edges" style="z-index:N">`,
  above the `.react-flow__nodes` stacking context.
- **React state separated from the render loop:** zoom and pan touch only the camera; React effects call
  `scene.setData` when the arrays change.
- **Future (section 6), extension points:**
  - badge zoom scale: `placeLabels` / `labelScreenRect`;
  - semantic LOD: per-item paint functions and the resolution buckets; a LOD policy can choose painters per zoom
    band, separate from geometric zoom;
  - "expand all by default": CanvasPane collapse state;
  - variable and return-value flows: new edge styles in `rebuildEdges`.

## Failed approaches / pitfalls found
- `new TextureSource({resource: canvas})` uploads nothing in Pixi v8; use `CanvasSource`.
- `autoDetectRenderer` lazy-loads with `import()`; the resulting chunks don't load under the webview base href and
  nonce CSP. Fixed with `inlineDynamicImports`.
- The `canvasRenderer` message was dropped by the webview allowlist `isExtToWebviewMessage`.
- Background dot tile: four `arc()` calls in one path made a filled checkerboard; each dot needs its own path.
  The tile is POT (128 px) for repeat plus mipmaps.
- First z-order guess (edges under nodes) was wrong; see Design decisions.
- Harness: debug geometry is in iframe coordinates; add the frame offset for page mouse events. The pipeline log nests
  webview fields under `webview`.

## Commands
```
cd C:\dev\p13\p16-webgl
npm run build:all          # extension + webview (single bundle)
npm run lint:all
npm test                   # pretest compiles/lints, then runs the VS Code suite
# visual comparison (one session, live renderer switch):
$env:VSCODE_EXE="$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe"
$env:PLAYWRIGHT_CORE="C:\dev\p13\review-workbench\node_modules\playwright-core"
$env:MODE="visual"; $env:WORKSPACE="C:\dev\p11\projects\hono"; $env:FILE="src/helper/cookie/index.ts"; $env:DEPTH="1"; $env:VIEWS="fit,in3,in6"
node e2e\webgl-compare\run.mjs C:\dev\p13\p16-data\<new folder>
python e2e\webgl-compare\diff.py C:\dev\p13\p16-data\<folder> "$env:USERPROFILE\Desktop\Cogic-WebGL-Comparison"
# perf batch:
powershell -ExecutionPolicy Bypass -File e2e\webgl-compare\perf-batch.ps1 *> C:\dev\p13\p16-data\perf-batch.log
```
Projects: Hono `C:\dev\p11\projects\hono`, Vite `C:\dev\p11\projects\vite` (file
`packages/vite/src/node/server/index.ts`), 650 fixture `FIXTURE=650` (from `e2e/dataflow-motion/make-fixture.mjs`).
