# P17-RELEASE — Cogic 0.1.0 final release candidate (handoff)

Branch `release/p17-0.1.0` from #86 (`de40a2b`); draft PR onto `docs/p17-r2`. **Not done:** merge, GitHub Release,
Marketplace publish. RELEASE_READY asks for your merge and publish approval; it is not that approval.

## Verdict: **RELEASE_READY**

## 1. Changes

| file | change |
|---|---|
| `src/shared/semanticZoom.ts`, `src/shared/edgeFocus.ts` | `DEFAULT_SEMANTIC_ZOOM_ENABLED` / `DEFAULT_EDGE_FOCUS_ENABLED = true`. The parsers are on unless the value is exactly `false`. |
| `webview-ui/src/App.tsx` | initial state uses the same constants, so there is no "off" frame before the host sends the setting |
| `package.json` | declares `cogic.experimental.semanticZoom` and `cogic.experimental.edgeFocus` (boolean, default `true`), and `cogic.experimental.renderer` (`webgl` \| `reactflow`, default `webgl`) in the Settings UI |
| `src/panel/CodeGraphPanel.ts`, `protocol.ts`, `CanvasPane.tsx` / `.css` | comments only |
| `src/test/semanticZoom.test.ts`, `src/test/edgeFocus.test.ts` | the default, explicit true / false, the 3 × 3 combinations, and the renderer default |
| `e2e/webgl-compare/run.mjs` | the two flags are tri-state, because "off" now has to be written explicitly: env `1` / `0` / `default` (no key). Check 44 adds the unset combinations. |
| `package.json`, `package-lock.json` | version **0.1.0** |
| `CHANGELOG.md` | `[0.1.0] - Unreleased`; set the date at publish |
| `README.md` | new defaults and how to turn each one off |

**Unchanged:**
- Dataflow motion (`safe` default; `legacy` / `focused` / `safe-marker`);
- renderer behaviour, recovery and Retry WebGL;
- GIFs and media, edge code, P14 material.

## 2. Final defaults

| setting | default | off / alternative |
|---|---|---|
| renderer | WebGL (PixiJS) | `"reactflow"`; automatic React Flow fallback on WebGL failure, with Retry WebGL |
| Semantic Zoom | **on** | `false` |
| Edge Focus / Multi-Focus | **on** | `false` (independent of Semantic Zoom) |
| dataflow motion | `safe` | unchanged |

The setting keys keep the `experimental.` prefix so that existing settings keep working.

## 3. Package

| | |
|---|---|
| File | `Desktop\Cogic-Semantic-Zoom\P17-RELEASE\cogic-0.1.0-54715fb.vsix` |
| Version | 0.1.0 (manifest checked) |
| Commit | `54715fb` (later commits on this branch touch only the harness and this file; neither is packaged) |
| SHA-256 | `39c90423f6ebc3ed5385b0b0fec879b7e97b92a0dc2c4f67007636c300f0e735` |
| Size / files | 5,055,542 bytes (4.82 MB) / 196 — the same as P17-DOCS (4.82 MB, 196); no increase |
| Build | `out/` and `media/webview/` deleted, then `npm run package:vsix` (vsce 4.1.1, verifier passed: runtime dependencies and the TypeScript 5.9.3 library) |
| Contents | no `docs/`, GIFs, videos, demo workspace, scripts, e2e, sources, maps or handoffs (packaging stages only `package.json`, README, CHANGELOG, LICENSE, `assets`, `media`, `out`) |

## 4. Tests

| test | result |
|---|---|
| build:all, lint:all | pass |
| hosted test suite | **310 passing, 0 failing**, including the 3 new default tests |

**Installed VSIX** (harness `VSIX=` mode; fresh user-data and extensions; no Cogic keys unless stated):

| run | result | covers |
|---|---|---|
| `p17rel-small` (flags unset) | **8 / 8** | View levels (1); single and multi focus (4); context loss → React Flow (20) → Retry WebGL (21); Inspector (31); JSON / SVG / JPG export in both renderers (42); flag combinations, switched live (44) |
| `p17rel-hono` (flags unset) | **5 / 5** | wheel level change and cursor anchor (2); dark and light in both renderers (25); header (28); Trace (30) |
| `p17rel-runtime-default` | **PASS** | breakpoint and frame mapping; variables; Step Into `scale()` / Out / Continue; Semantic Zoom suspended and restored; focus kept |
| `p17rel-runtime-off` (both `false`, fresh session) | **PASS** | the same runtime path with both features off: settings changed and restarted |

**Check 44 detail** (7 combinations, all with the expected result):
- unset / unset → both on;
- `false` / `false` → no View control and no focus;
- each feature on its own;
- unset with the other one explicitly off.

No fallbacks. 0 webview page errors. The lowest free memory was 1,593 MiB, so the 500 MiB guard was never reached.

**Review window** (left open): installed 0.1.0, fresh profile, `docs/demo-workspace`. Checked by hand:
- WebGL is drawing, and the View control is there (Auto · File);
- a click on `priceCart()` shows "Focus 1 node";
- Param Flow shows `cart <- cart` and `couponCode <- couponCode`;
- a double-click selects lines 30–35 in the editor.

## 5. README and GIFs

- The GIFs from #86 are kept as approved: 1280 px, 24 fps, about 44 MB.
- **Lossless optimisation:** not tested. Installing gifsicle was blocked in this environment, and no other lossless GIF
  optimiser was available. The files are unchanged; ffmpeg already writes only the changed rectangle of each frame.
- **Paths:** all 13 README images exist.
- **GitHub** renders all of them; checked in headless Edge with `naturalWidth` above 0.
- **Marketplace links** (vsce rewrites them to `github.com/ppsssj/Cogic/raw/HEAD/docs/media/...`) decode in Edge.
  - `raw.githubusercontent` serves `cogic-demo.gif` (14 MB) and `trace.gif` (10.8 MB) as `application/octet-stream`
    with `nosniff`, but Chromium still decodes them as images.
  - **`HEAD` = `main`, which does not contain `docs/media` yet: publish only after the merge to `main`.**
- **Wording:** Trace is described as static analysis; the recovery GIF and README say the context loss is forced and
  the waiting time is cut; there is no Scaffold Lab text.

## 6. Merge plan (not done)

- **Chain:** `main` (`f231457`) ← #67 … #84 ← #85 (`docs/p17`) ← #86 (`docs/p17-r2`) ← this PR.
- **State of #67–#86:** all open drafts. Each base branch is an ancestor of its head. The head is 43 commits ahead of
  `main` and merges cleanly (`git merge-tree`).
- **CI:** the only check is GitGuardian, which passes. There is no build CI on GitHub, so the local build, tests and
  VSIX smoke above are the gate.

**Steps:**
1. Mark #67 ready and merge it into `main` with a **merge commit** (no squash or rebase, so the stacked branches stay
   ancestors).
2. Retarget the next PR to `main`, or let GitHub retarget it when the base branch is deleted. Repeat through #86, then
   this PR.
   - Alternative: one PR from `release/p17-0.1.0` to `main`, closing #67–#86 as superseded.
3. On `main`: a clean `npm ci`, then `npm run package:vsix`, the hosted tests, and the same VSIX smoke. Its SHA will
   differ from this RC because of timestamps.
4. Set the CHANGELOG date; tag `v0.1.0`; create the GitHub Release with the VSIX attached.
5. Run `npm run publish:marketplace` (publisher token). Check the Marketplace page images after publishing.

**Not in this chain:** #62 (P14-E research) and the older drafts.

**Nothing is lost by merging the chain.** Each step's code and handoff are kept in its merge commit.

## 7. Known limitations (unchanged, plus one new observation)

**From README / RC:**
- Large fully expanded graphs can stutter during level changes.
- Edges can cross cards.
- Badge size differs between WebGL and React Flow.
- The editor panel reloads when its tab is hidden.
- Repeated WebGL load failures need *Reload Window*.
- Large exports need memory.
- A fresh profile opens folders in Restricted Mode (Cogic needs a trusted folder).

## 8. Edge follow-ups (recorded only; nothing implemented)

**New: edge anchor semantics (your observation, cause not confirmed).** A relation from a method inside a class can look
as if it starts at the class node instead of the method row.

To investigate layer by layer:
1. the analyzer's actual source / target IDs;
2. the representative-node substitution in the Semantic Projection;
3. anchor resolution between the class header and the method rows;
4. edge routing and the renderer's final path.

**Principle:** when a method is drawn, its relations start or end at that method. Keep separate:
- relations of the class itself;
- collapsed classes;
- aggregated relations at the Semantic Zoom levels.

**Existing follow-ups:**
- edges passing through nodes and groups;
- edges crossing other method rows of a class;
- spreading anchors when many edges share a node;
- bidirectional and parallel edges;
- edge labels overlapping aggregate badges;
- WebGL vs React Flow badge size;
- edge Inspector and panel improvements;
- edge geometry recompute cost on large graphs;
- edge geometry caching and partial updates.

Report and raw results: `Desktop\Cogic-Semantic-Zoom\P17-RELEASE\`.

---


# P17-DOCS — Documentation & Marketplace asset renewal (handoff)

Branch `docs/p17` from #84 (`81f627a`). Documentation and assets only.
- **Not changed:** product code, flag defaults (off), version (0.0.6).
- **Not done:** merge, publish.

## Verdict: **DOCS_READY**

## Changes
- **README.md:** rewritten in English, from the current product.
  - **Sections:**
    - overview, hero GIF, quick start;
    - graph exploration, Semantic Zoom, Multi-Focus;
    - relationships & Inspector, Runtime Debug & Diagnostics, Trace, Export;
    - rendering & recovery, known limitations, technical architecture;
    - research, commands / settings, development.
  - **Trace** is described as a visualization of the static analysis, not of execution.
  - **Semantic Zoom / Edge Focus** are stated as experimental settings, with how to enable them (to reconcile with the
    defaults at release).
  - **Numbers:** only measured ones, with their conditions.
- **CHANGELOG.md:** `[Unreleased]` with Added / Changed / Removed / Fixed for P17. No version; 0.1.0 noted as the
  candidate.
- **package.json:** Marketplace description and keywords only.
- **docs/demo-workspace/:** a small checkout example for the media.
  - **Why not `cogic_example`:** reviewed, but it is flat, with no debug entry and no type errors.
  - **Contents:** folder hierarchy; a runnable debug file; two deliberate type errors.
- **docs/media/:** 4 GIFs and 9 PNGs, recorded from the installed P17 RC VSIX in an isolated profile with real input.
  - **GIFs:** `cogic-demo`, `semantic-zoom`, `multi-focus`, `renderer-recovery`.
  - `renderer-recovery`: a real `WEBGL_lose_context`; phase captions; 4 s of waiting cut, and the caption says so.
  - Media are not packaged (`docs/**`); vsce rewrites the links to GitHub raw `HEAD`, so publishing must follow the merge.
  - **Re-recorded after review (choppy frames):** Chromium screencast (40–60 fps captured) plus a separate pointer
    track, a fixed 25 fps timeline and small wheel deltas. The GIFs now have 116–360 frames (before: 38–140) and are
    1.1–5.0 MB. Product code and animation speed unchanged.
- **assets/:**
  - **removed:** old README images and unused files (11 files, 15.8 MB);
  - **kept:** `icon.png`, `logo.svg`, `logo2.svg` (used by the extension).
  - **VSIX:** 19.77 MB → 4.82 MB (the official `package:vsix` script; verifier passed).
- **Not changed:**
  - `media/webview/vite.svg`: referenced by the webview `index.html`, so removing it is a product change;
  - research and history files.

## Verification
- **Paths:** every README image and link exists.
- **GIFs:** they loop.
- **Marketplace:** vsce accepted the README, with links rewritten.
- **Facts:** checked against the code and the RC.
- **Leftovers:** no Scaffold Lab description remains.
- **Scope:** the diff is limited to the files above.

Details: `Desktop\Cogic-Semantic-Zoom\P17-DOCS\00-DOCS-REPORT.md`.

**RC checklist correction** (`P17-RC\02`): Inspector Settings has no section-visibility toggles. Sections collapse from
their headers.

---


# P17-RC — Release candidate packaging & manual acceptance (handoff)

Branch `rc/p17` from #83 (`a0f75a2`). Documentation only. **No merge, no flag-default change, no version change, no
Marketplace upload.** RC_READY is not release approval: release follows the user's hands-on review.

## Verdict: **RC_READY**

The RC VSIX was built with the official script from a clean build, and passed the VSIX verifier. Smoke tests on the
**installed** VSIX (not the Extension Development Host) pass. A review window with the RC is left open for the user.

## 1. Package

| | |
|---|---|
| File | `Desktop\Cogic-Semantic-Zoom\P17-RC\cogic-0.0.6-p17-rc1-a0f75a2.vsix` |
| Size / files | 20,725,844 bytes / 207 |
| SHA-256 | `1313897b54cfa67a5697331a4c9175ccecb22f1ff2d57c2415421e8ad1aca8c7` |
| Source commit | `a0f75a2` |
| Manifest version | 0.0.6 (unchanged; the Marketplace also has 0.0.6, published 2026-11-22) |
| Build | `out/` and `media/webview/` deleted; `npm run package:vsix` (prepublish lint + builds, `npm ci --omit=dev` staging, vsce 4.1.1, `verify-vsix.mjs` passed); `npm ls --all` clean |
| Environment | Windows 11 Pro, Node 24.12.0, npm 11.6.2; smoke on VS Code 1.147.0 |

**Contents audit:**
- **Present:** entry `out/extension.js`; webview index, entry bundles, CSS, WebGL lazy chunk and Pixi chunks; assets;
  README, CHANGELOG, LICENSE; runtime `typescript`.
- **Absent:**
  - Scaffold Lab code and GIF;
  - test data, raw performance data, harness, sources, maps, handoffs.
- **Dormant test hooks** (fault / synthetic) are compiled in, but are active only with the `COGIC_WEBGL_FAULT` process
  environment variable.
- **Pre-existing unused extras:** `assets/debug_demo.gif` (4 MB), `logo1.svg`, `logo3.svg`, `media/webview/vite.svg`.

## 2. Smoke tests on the installed VSIX

Harness `VSIX=` mode: the VSIX is installed into per-run extensions and user-data folders, with no development path. No
test hooks; flags on.

| run | result | covers |
|---|---|---|
| `p17rc-smoke-small` | **7 / 7** | activation, Generate, WebGL render, every View level (1), single and multi focus (4), context loss → React Flow → Retry (20, 21), Inspector (31), JSON / SVG / JPG both renderers dark and light (42) |
| `p17rc-smoke-hono` (`context.ts` open) | **6 / 6** | Auto wheel and cursor anchor (2), design dark / light both renderers (25), header (28), Trace (30), WebGL SVG 8.9 MB (49 nodes / 183 relations) and React Flow JPG 7,952 × 9,598 (42) |
| `p17rc-smoke-runtime` | **PASS** | breakpoint, mapping, Step Over / Into / Out, variables, Continue, Semantic Zoom and Edge Focus restore |

**Errors:**
- 0 webview page errors.
- Extension Host log: only `Canceled` after "Extension host terminating" (shutdown).

**Confirmed RC build:** the installed folder has `out/shared/exportStyles.js` (G.2b) and the RC's bundle hashes.

**Budget:** about 7 minutes of real VS Code time; no retries; no user processes stopped.

## 3. Review window (left open)

- **Process:** 14892.
- **Profile:** user data `C:\dev\p13\p17-rc-review\user-data`, extensions `C:\dev\p13\p17-rc-review\extensions`.
- **Project:** Hono, with `src/context.ts` and the Cogic panel generated at Depth 2.
- **Settings:** Semantic Zoom and Edge Focus on, renderer WebGL; auto-update off.
- **Changes made in that profile:** the workspace trusted; both side bars hidden.
- **Debug port:** started with `--remote-debugging-port=9333` (localhost) to prepare the panel. A restart removes it.

**Found while preparing:**
- a fresh profile opens folders in **Restricted Mode**, where Cogic is not activated (the extension declares no
  untrusted-workspace support);
- users need to trust the folder. Noted in the install guide and the release notes.

## 4. Release (not done; see `P17-RC\05-RELEASE-PLAN.md`)

- **Flags:** `parseSemanticZoomEnabled` / `parseEdgeFocusEnabled` → `value !== false`; update
  `semanticZoom.test.ts:118` and add an Edge Focus default test; optionally declare the settings in `package.json`.
- **Version:** proposed **0.0.7** (patch policy so far); 0.1.0 as the alternative.
- **Merge:** bottom-up merge commits #67 → #83 (each retargets to `main`), then the RC documentation commit. `main` is
  unchanged since `f231457`, and the RC merges without conflicts (38 commits ahead).

## 5. Deliverables

`Desktop\Cogic-Semantic-Zoom\P17-RC\`:
- `00-INDEX.md` … `05-RELEASE-PLAN.md`;
- the VSIX and `SHA256.txt`;
- `screenshots\`;
- `raw\` (smoke results, logs, package log, Extension Host logs).

Known Limitations (`04-KNOWN-LIMITATIONS.md`): unchanged from G.2a / G.2b. Edge items go to the Edge Routing stage.

---


# P17-G.2b — Export memory stabilization & final gate (handoff)

Branch `fix/p17g2b-export-memory` from #82 (`72f9bc4`). Draft; do not merge. The feature freeze was lifted for
export code only. Flags stay off by default. No edge routing, label, badge, lane, anchor or edge-panel changes. No RC,
P18, P19, merge or Marketplace work.

## Verdict: **PASS**

- **Both required large exports pass** under the 500 MiB guard:
  - Hono WebGL SVG with `context.ts` open;
  - Hono React Flow JPG with `context.ts` open.
- **Export fidelity holds:** element-by-element SVG comparison; JPG resolution unchanged.
- **Regressions in the affected area pass:** build, lint, unit tests, hosted tests, CSP and export.
- **No release-blocking defect.**
- **Known Limitations** from G.2a are kept and listed in the matrix below.

## 1. Cause (html-to-image 1.11.13, read from the installed source)

**How styles are copied:**
- `cloneCSSStyle` copies, for every cloned element, each property in `getStyleProperties()`. Chromium's computed
  `cssText` is empty, so the per-property path is the one taken.
- That list is `getComputedStyle(document.documentElement)`. In a VS Code webview it includes about 1,000
  `--vscode-*` theme variables defined on the root.
- Pseudo-elements (`clone-pseudos.js`) use the same list, emitted as `<style>` text.

**Library facts the fix depends on:**
- `includeStyleProperties` replaces the list.
- The library caches the list module-wide on its first call.

**Where the rest of the cost goes:**
- **SVG:** a `data:` URL of the clone, then converted to text and sent to the extension host.
- **JPG:** the same SVG, decoded into an `<img>`, drawn on a canvas at pixel ratio 2, then `toDataURL`.
  `renderJpeg` already releases the image and canvas (G.2 / P16 code).

## 2. Change (export path only: `CanvasPane.tsx`, new `src/shared/exportStyles.ts`)

**Style filter, `includeStyleProperties`:**
- **Kept:** every standard property of the root's computed style, in its order, plus every custom property that
  something copied verbatim refers to. "Verbatim" means attribute values, inline `style` attributes and `<style>`
  text anywhere in the document (`var(--name)` scan).
- **Left out:** all other custom properties.
- **Why this is safe:** standard computed values are already resolved, so they never need the variables.
- **Computed once per page,** matching the library's own cache. Every export records its selection in the export trace.
- **Measured:**
  - 499 properties kept, 21 of them custom (referenced in VS Code's injected default stylesheet);
  - about 1,000 dropped;
  - G.2a found 0 `var()` references in any exported file.

**Background:**
- The snapshot background is the canvas's own resolved background: the theme's `--canvasBg`, which is the editor
  background, in both renderers and for SVG and JPG.
- `#081226` stays only as the fallback for a transparent canvas.

**Not changed:**
- the normal graph view's CSS and the VS Code theme variables;
- nodes, relations, layout and edge routing;
- resolution (pixel ratio 2, the 16,384 px canvas limit), JPG quality 0.94;
- formats (JSON / SVG / JPG);
- CSP.

**Unit tests:** 4 new (`src/test/exportStyles.test.ts`).

## 3. Before / after (same build except this change; same payload, group state, theme, renderer, conditions)

| export | size before → after | properties per element (custom) | time | lowest free memory | peak renderer WS |
|---|---|---|---|---|---|
| diag SVG, WebGL, dark | 9.91 MB → **1.45 MB** (−85 %) | 1,249 (953) → 313 (21) | 2.6 → 1.7 s | 1,340 → 1,735 MiB | 744 → 571 MB |
| diag SVG, React Flow, dark | 9.91 → **1.45 MB** | same | 2.0 → 0.8 s | 1,062 → 1,718 MiB | 1,071 → 618 MB |
| diag SVG, WebGL, light | 9.86 → **1.47 MB** | same | 3.6 → 1.7 s | 1,232 → 1,693 MiB | 1,070 → 627 MB |
| diag JPG, React Flow, dark | 192 → 190 KB, 1,992 × 2,758 both | — | 2.2 → 0.9 s | 926 → 1,679 MiB | 1,135 → 650 MB |
| Hono default SVG, WebGL | 19.34 → **2.88 MB** (−85 %) | 1,118 (854) → 280 (19) | 5.7 → 2.0 s | 885 → 1,551 MiB | 1,272 → 666 MB |
| Hono default JPG, React Flow | 877 → 861 KB, 5,260 × 5,324 both | — | 6.6 → 2.3 s | **496** → 1,241 MiB | 1,449 → 935 MB |

**File size vs memory:**
- **File size:** the SVG falls about 85 %. Inline style was 9.6 MB of 9.9 MB, and is 1.36 MB after.
- **Memory:** the peak renderer working set falls by 170–610 MB per export, and the lowest free memory rises by 400–750 MiB.
- **JPG:** file size is essentially unchanged; it is pixels. JPG memory and time fall because the intermediate SVG is
  smaller.

**Memory release afterwards** (renderer WS before → right after → 3 s later):
- **Before:** an SVG export held about +190 to +610 MB (Hono +610).
- **After:**
  - small fixture: +3 to +35 MB;
  - Hono SVG: +53 MB.

**Before Hono default React Flow JPG:** free memory reached 496 MiB, below the 500 MiB guard; the guard's own sampling missed it.

Raw data: `P17-G2B\raw\p17g2b-{before,after}-*-result.json` (per export: duration, 250 ms memory samples, the product's
export trace, file composition).

## 4. Required large exports (§6 of the request)

| scenario | file | content | lowest free | peak renderer WS | state after |
|---|---|---|---|---|---|
| **A** Hono WebGL SVG, `context.ts` open | 8.94 MB, well-formed XML | 49 nodes and 183 edge paths = what the export canvas mounted (49 / 183); 1,675 elements | **1,421 MiB** | 760 MB | unchanged |
| **B** Hono React Flow JPG, `context.ts` open | 2.18 MB, complete JPEG, decodes | 7,952 × 9,598 | **614 MiB** | 1,559 MB | unchanged |

- **Resolution kept:** pixel ratio 2, the same code path, under the 16,384 px limit.
- **Other formats:** JSON from the same state = 107 nodes / 277 edges, the analysed graph.
- **State after each export** (all identical): camera, selection, collapse / groups, focus, layout signature, layout
  revision, and no new analysis.
- **Before this change:** the same two exports stopped at the guard in G.2 (482 and 400 MiB free).
- **Thumbnail:** `P17G2B-thumb-hono-contextts-open-reactflow-jpg.png`.

## 5. Visual fidelity

**SVG, diagnostics fixture** (same layout in both runs; WebGL dark and React Flow light; `raw/svgdiff-*.json`):
- **Compared:** all 224 / 221 elements and 4 pseudo-element rules.
- **Identical:** tag, attributes, text and every standard style property.
- **Only differences:**
  - html-to-image's random pseudo-element class names;
  - the root background (the intended change).
- **Covered by that comparison:** nodes, class members, groups, edges, arrows, dataflow, aggregate and diagnostics
  badges, icons, fonts, borders.

**SVG, Hono default:**
- The two sessions' layouts differed slightly (the session layout profile), so geometric properties differ: `transform`,
  `width`, `inset`, edge `d`, and DOM order.
- **No colour, font, border, fill or stroke property differs.**

**JPG, raster** (pixels that are background in both excluded; side by side in `P17G2B-compare-*.png`):
- **Dark:** 8–11 % of foreground pixels differ, mean difference 4–5 of 765. This is anti-aliasing and translucent
  edges over a different background, since navy became `rgb(31,31,31)`.
- **Light:** larger differences (mean 81–96), because the background behind translucent group fills changed from
  navy to white. That is the intended readability change.
- **Content:** no content is missing in any pair.

## 6. Background contract: changed

| | before (0.0.3–G.2a) | now |
|---|---|---|
| SVG / JPG background | fixed navy `#081226` in every theme | the canvas's resolved background (theme `--canvasBg` = editor background), e.g. `rgb(31,31,31)` in Dark Modern, `rgb(255,255,255)` in Light Modern |
| light-theme group titles | dark on navy, barely legible | dark on white, legible |
| fallback | — | `#081226` if the canvas reports a transparent background |

- No export design or setting was added.
- The WebGL JPG takes the same background through its existing parameter. Its transparency parameter is unchanged.

## 7. Failure safety (investigated; no new limits)

| concern | finding |
|---|---|
| Size known before encoding | Yes. The export trace logs mounted nodes, edges and DOM elements, and the bitmap size in MiB. Kept as diagnostics. No threshold was added: there is no evidence-based limit, and after this change the measured large cases pass. |
| Duplicate requests | Blocked. `exportStatus === "exporting"` returns early in all three handlers; the Download menu is disabled while exporting. |
| User feedback on failure | A thrown error ends with an error toast ("JPG export failed" / "SVG export failed") and the status reset. |
| Clean-up | `withTemporaryStyles` restores every inline style on every exit path. The export canvas is unmounted in `finally`. `renderJpeg` releases the image and canvas. Semantic Zoom suspension is lifted in `finally`. |
| Graph usable afterwards | Yes. The state was unchanged after every export in every run. |
| Residual risk | A renderer running out of memory is not catchable from script. The margin for the largest case measured is now 614 MiB (B) on this 8 GB machine; much larger graphs are untested. |

## 8. Final integrated verification matrix (G.2 + G.2a + G.2b)

| area | class | step |
|---|---|---|
| Compile, webview build, lint | **PASS** | G.2b |
| Node unit tests 303 / 303 (299 + 4 new) | **PASS** | G.2b |
| VS Code-hosted tests 307 / 307 | **PASS** | G.2b |
| CSP 7 / 7, incl. JPG / SVG export from both renderers | **PASS** | G.2b |
| Renderer recovery 9 / 9, real chunk retry | **PASS** | G.2 |
| Export: small fixture, JSON / SVG / JPG × both renderers × dark / light | **PASS** | G.2b |
| Export: Hono default (WebGL SVG, React Flow JPG) | **PASS** | G.2b |
| Export: **Hono WebGL SVG, `context.ts` open** | **PASS** (was NOT_VERIFIED_ENV) | G.2b |
| Export: **Hono React Flow JPG, `context.ts` open** | **PASS** (was NOT_VERIFIED_ENV) | G.2b |
| Export fidelity (SVG structure, raster) | **PASS** | G.2b |
| Export light-theme readability | **PASS** (was KNOWN_LIMITATION) | G.2b |
| Export state preservation (camera, selection, collapse, focus, revision) | **PASS** | G.2b |
| Flags 44 | **PASS** | G.2a |
| Diagnostics 45 | **PASS** | G.2a |
| Icon alignment 47 | **PASS** | G.2a |
| Editor maximised 49 | **PASS** | G.2a |
| Diagnostics icon parity 50 | **PASS** | G.2a |
| Runtime debug: Step Into / Out | **PASS** | G.2a |
| Runtime debug: Semantic Zoom and Edge Focus restore | **PASS** | G.2a |
| Trace, Hono clicks | **PASS** | G.2 |
| 650 nodes: integrity, determinism | **PASS** | G.2 / G.2a |
| 650 nodes: multi-focus, Auto, hysteresis, search, retarget | **PASS** | G.2a |
| 650 nodes: memory 20 rounds | **PASS** (no trend; not proof of no leak) | G.2a |
| 650 nodes: transition performance | **KNOWN_LIMITATION** (edge work on hold) | G.2a |
| Aggregate label over member rows | **KNOWN_LIMITATION** (edge work on hold) | G.2a |
| React Flow badge scaling parity | **KNOWN_LIMITATION** (edge work on hold) | G.2a |
| Webview state when the Cogic tab is hidden | **KNOWN_LIMITATION** (pre-existing) | G.2a |
| Chunk failure cached by the module map; no reload hint | **KNOWN_LIMITATION** | G.2 / G.2a |

## 9. Changes in this branch

- **Product (export only):**
  - `src/shared/exportStyles.ts` (pure selection);
  - `CanvasPane.tsx`: `exportStyleProperties()` and `includeStyleProperties` on both `toSvg` calls; `exportBackground()`.
- **Tests:** `src/test/exportStyles.test.ts`.
- **Harness check 42:**
  - per export: duration, 250 ms memory sampler, file composition, the product's export trace;
  - `G2_EXPORT_PLAN` (formats per renderer).
- **Budget:** real VS Code time about 8.6 of 30 minutes (7 E2E runs, one of which exited before launch because of a
  wrong argument; hosted tests 1.3 min). No environment retries; no user processes stopped.
- **Evidence:** `Desktop\Cogic-Semantic-Zoom\P17-G2B\`:
  - `before/`, `after/`;
  - `P17G2B-compare-*`;
  - `raw/` (results, logs, `svgdiff.py`, `jpgdiff.py`).

## 10. For you

- **Background contract:** exports now follow the theme background (§6). If you want the fixed navy back, it is the
  fallback constant.
- **Very large graphs:** exports beyond Hono with `context.ts` open are untested. The memory margin at B was 614 MiB on
  8 GB.
- **G.2a Known Limitations:** unchanged (edge stage, hidden-tab state, chunk reload hint).
- **Flags default:** unchanged (off).

---


# P17-G.2a — Release gate supplement & targeted stabilization (handoff)

Branch `verify/p17g2a-supplement` from #81 (`8a9dc34`). Draft; do not merge. Flags stay off by default (enabled
only in tests). No RC, P18, P19, merge or Marketplace work. Mid-step instructions followed:
- **Icon alignment audit:** every icon-only button.
- **Edge work on hold:**
  - no changes to edge routing, label or badge placement, crossings, lanes or anchors;
  - overlaps are recorded as Known Limitations and handed to the Edge Routing stage.

## Verdict: **BLOCKED_ENV** (narrowed to one item)

Every G.2a item that this machine can verify is verified, and no release-blocking product defect was found. One required
item is still open for an environment reason:
- **Large exports** could not be completed under the 500 MiB guard on this 8 GB machine:
  - Hono SVG with `context.ts` open;
  - Hono React Flow JPG.
- The root cause of their memory cost is now identified (§7). Running them needs a machine with more memory, or your
  decision to accept the risk.

Not PASS: per the rules, a required item is not lowered to optional.

## 1. Environment and budget

Same machine as G.2 (8 GB, GT 710, VS Code 1.147.0 for E2E, 1.148.0 for hosted tests). 500 MiB guard and launch
gates unchanged.
- **Real VS Code time:** about 22 of 30 minutes (10 E2E runs: 20.7 min; hosted tests: 1.3 min).
- **Environment retries:** none. **User processes stopped:** none.
- **Raw data:** `C:\dev\p13\p17-data\p17g2a-*`, with copies in `Desktop\Cogic-Semantic-Zoom\P17-G2A\raw\`.

## 2. Final verification matrix (G.2 + G.2a)

Classes: PASS · FAIL_PRODUCT · FAIL_HARNESS · NOT_VERIFIED_ENV · KNOWN_LIMITATION.

| area | class | evidence |
|---|---|---|
| Compile, webview build, lint (after the G.2a CSS change) | **PASS** | G.2a |
| Node-runnable unit tests | **PASS** 299 / 299 | G.2a |
| VS Code-hosted unit tests (real Extension Host) | **PASS** 303 / 303 | G.2a, `raw/p17g2a-hosted-tests.log` |
| CSP 7 / 7 | **PASS** | G.2; G.2a changed CSS rules only (no new resources or inline code) |
| Renderer recovery 9 / 9, real chunk retry | **PASS** | G.2 |
| Chunk failure cached by the browser's module map | **KNOWN_LIMITATION** | §9 |
| Check 44 flag combinations (650 nodes, live) | **PASS** (was FAIL_HARNESS) | §3 |
| Check 45 diagnostics | **PASS** (was FAIL_HARNESS) | §4 |
| Synthetic warnings, node and class member, error / warning counts | **PASS** | §4 |
| Ring precedence (selection, search over severity) | **PASS** | §4 |
| "+N more" | **PASS** | §4 |
| Chip → Inspector Analysis → source navigation | **PASS** | §4 |
| Folder Root banner | **PASS** | §4 |
| Dark / light, WebGL / React Flow (diagnostics) | **PASS** | §4 |
| Diagnostics icon vertical position, React Flow vs WebGL | **PASS**, 0 px | §5 |
| React Flow aggregate-badge scaling 100 / 75 / 50 / 25 % | **KNOWN_LIMITATION** (parity) | §5 |
| Editor-maximised header (Ctrl+K Ctrl+M) | **PASS** | §5 |
| Webview state after the Cogic tab is hidden | **KNOWN_LIMITATION** (pre-existing) | §5 |
| Icon-only button alignment (header, Inspector, canvas, trace) | **PASS**, 0 px (was 5.6–6.4 px) | §6 |
| Runtime debug: breakpoint, Step Over, variables, pin | **PASS** | G.2 |
| Step Into (new) | **PASS** | §8 |
| Step Out, Continue (new) | **PASS** | §8 |
| Semantic Zoom and Edge Focus restored after debugging (new) | **PASS** | §8 |
| Trace restore; Hono real clicks | **PASS** | G.2 |
| 650 nodes: integrity per level, determinism | **PASS** | G.2 and G.2a |
| 650 nodes: multi-focus (check 4) | **PASS** | §10 |
| 650 nodes: Auto levels, hysteresis | **PASS** | §10 |
| 650 nodes: search and result selection | **PASS** | §10 |
| 650 nodes: rapid retarget (check 6) | **PASS** | §10 |
| 650 nodes: memory, 20 round trips | **PASS** (no trend; not proof of no leak) | §11 |
| 650 nodes: performance | **KNOWN_LIMITATION** (measured; edge work on hold) | §12 |
| Aggregate label over class member rows | **KNOWN_LIMITATION** (edge work on hold) | §13 |
| Export, small fixture (12 files) | **PASS** | §7 |
| Export, light theme | **KNOWN_LIMITATION** (pre-existing fixed dark background) | §7 |
| Export, Hono default state | **PASS** | G.2 |
| Export, Hono with `context.ts` open (SVG); Hono React Flow JPG | **NOT_VERIFIED_ENV** | §7 |

Small-fixture export detail: dark and light themes, both renderers, JSON / SVG / JPG. Files are valid, the
diagnostics and aggregate badges are in the SVG, and the exploration state is untouched.

## 3. Check 44 — harness fix

**Cause:** the check counted every `canvas.webgl.fallback` in the session. That included check 43's deliberate
context loss, so the count was a constant 1 in every combination.

**Fix:** a baseline per combination, by debug-log **sequence number** (the log is a ring buffer, so a count could
shrink). The assertion is unchanged: a combination must start no fallback.

**Result** (650 nodes, after check 43's fallback): `fallbacksBefore` was 1 in each combination, and new fallbacks 0 in all
four.

| combination | View control | Semantic Zoom applied | focus applied |
|---|---|---|---|
| OFF / OFF | no | — | no |
| ON / OFF | yes | yes | no |
| OFF / ON | no | — | yes |
| ON / ON | yes | yes | yes |

Selection, WebGL and 659 drawn boxes were correct in all four.

## 4. Check 45 — harness fix and diagnostics (diagnostics fixture)

**Causes and fixes:**
1. **Wrong input path for the renderer (G.2):** WebGL keyboard controls were used while React Flow was active.
   - Every step now confirms the drawing renderer first.
   - React Flow is driven by real clicks at a point whose top element belongs to the node, after Fit Graph if needed.
2. **Card under VS Code's editor (G.2a run 1):** the errored card sat outside the webview's visible area, and the editor
   intercepted the click. Fixed by (1).
3. **Card already selected (G.2a run 2):** the errored card was selected by setup while its "idle" ring was measured. A
   plain card is now selected first, and the check fails as a harness error if the precondition does not hold.

No assertion was removed or relaxed. The summary check became exact: "2 warnings" and the analyser's error count.

**Result (run `p17g2a-diag3`, PASS).**
- **Synthetic data, not analyser output:**
  - injected through the test-only hook, which exists only with `COGIC_WEBGL_FAULT=armable`;
  - TypeScript reported 0 warnings for this fixture.
- **Counts:** 5 errors from the analyser and 2 synthetic warnings. The summary label read "TypeScript reported 5 errors and
  2 warnings": the product's wording, with synthetic warnings included.
- **Warning badges:** `computeTotal()` (a node) and the member `add()` of `class Cart`, in both renderers.
- **Ring precedence** (React Flow computed styles; WebGL card states):
  - an idle errored card shows the error ring;
  - a search hit replaces it with the search style;
  - a selected errored card shows exactly the plain selection ring.
- **"+N more":** 12 rows, "+7 more", where 7 = 5 analyser + 14 synthetic − 12.
- **Navigation:** the chip opens Inspector Analysis; a row opens `main.ts` at Ln 5 (status bar).
- **Folder Root banner:** the `src` folder was selected by a real canvas click (scene hit test = the folder), then
  "Use selected folder as root". The banner reads "Root folder: src", with its icon and Clear root.
- **Screenshots:** `P17G2-g2a-diag3-*` (synthetic warning in both renderers and themes, Inspector "+N more", folder
  Root banner).

## 5. React Flow parity and editor-maximised header

**Diagnostics icon:**
- Measured from screen pixels with the same badge and camera in both renderers (the renderer switch keeps the camera).
- The foreground's vertical centre is identical: **0 px difference**. In React Flow's DOM the icon's centre equals the badge's (0 px).

**Aggregate badges in React Flow: KNOWN_LIMITATION (renderer parity).**

| zoom | badge on screen | badge in world units |
|---|---|---|
| 98 % | about 62 px | 63 |
| 75 % | about 62 px | 83 |
| 51 % | about 62 px | 123 |
| 25 % | about 62 px | (keeps growing) |

- React Flow badges keep a constant on-screen size; WebGL badges scale with the world (check 11 on Hono: ratio
  0.4318 at every zoom).
- Badge sizing is edge-badge design, so it is **not changed** (edge work on hold); handed to the Edge Routing stage.
- Screenshots: `P17G2-g2a-diag-rf-badge-zoom-*`.

**Editor-maximised header:**
- Driven through VS Code's default keybinding for "View: Toggle Maximize Editor Group" (Ctrl+K Ctrl+M), with the
  Cogic tab focused. No command palette, no Enter.
- On 650 nodes, all seven header controls stay in order and unclipped, and the graph state is unchanged after toggling back.
- Screenshot: `P17G2-g2a-650-editor-maximised.png`.
- Harness note: the first version focused `main.ts`'s tab, which maximised the source group and hid Cogic. Playwright
  then lost the hidden webview's frame (runs 1, 5, 6).

**Webview state after the tab is hidden: KNOWN_LIMITATION, pre-existing, your decision.**
- Hiding the Cogic tab (here: maximising the source editor's group) and showing it again left the webview with an empty
  canvas: 0 nodes, no selection, no level, 2.3 s after re-show.
- Cause: the editor panel (`createWebviewPanel`) has no `retainContextWhenHidden` (only the sidebar view does), and the
  app does not save its state. The same holds on `main` and in P16.
- **Not changed:** retaining a hidden webview keeps its WebGL context and memory alive, which is a product trade-off.
- **Not observed:** whether the panel re-analyses by itself later.

## 6. Icon-only button alignment (your request)

**Audit (check 47):**
- **Scope:** every visible button whose only content is one SVG.
- **Measured:** the icon box centre vs the button centre, and the drawn glyph's centre (`getBBox`).
- **States:** dark / light, WebGL / React Flow, Trace on, a 900 px narrow window.

| button | before | cause |
|---|---|---|
| Header Download | **5.59 px** right | index.css `button { padding: 0.6em 1.2em }` (15.6 px) + the old `translateX(-1px)` |
| Header Trace (off) | **5.59 px** | same |
| Header Trace (on) | **6.38 px** | same, at the 1.14 hover scale |
| Inspector Hide Inspector | **5.59 px** | same |
| Inspector Settings | **5.59 px** | same |
| Inspector Refresh | **3.19 px** | same (13.2 px padding at 11 px font) |
| Canvas toolbar (6) | 0 px | fixed in G.2 |
| Inspector section toggles, relation focus buttons, focus-bar remove | 0 px | not changed |

The trace dock's Previous / Next / Finish buttons are text buttons (`<-`, `->`, `끝`; no SVG), so they are outside the
icon-only rule and were not changed.

**Mechanism:** the buttons are `border-box`, 32–34 px wide. 15.6 px of padding on each side leaves a ~3 px content box,
so the 16 px icon overflowed to the right. The old −1 px offset only hid 1 px of it.

**Fix** (`styles/common.css`, the shared `.iconBtn`):
- `padding: 0`;
- a block SVG, centred by the existing grid;
- the two global `translateX(-1px)` rules removed (`common.css`, `CanvasPane.css`).
- No pixel offsets were added.
- **Unchanged:** button size and click area (border-box), background, hover, focus, the Trace active colour, tooltips, and
  the header's order.
- **One common rule fixed every case.** No `.iconBtn` contains text, so text-and-icon buttons are unaffected.

**After:** 0 px, box and glyph, for every icon-only button (20 on the diagnostics fixture, 25 on Hono), in every
state above.

Screenshots: `P17G2A-icons-BEFORE-*` / `P17G2A-icons-AFTER-*` (header, Trace on). The narrow and Hono views are in
`P17G2-g2a-*-icons-header-*`.

## 7. Export

**Small fixture** (dark and light, WebGL and React Flow, 12 files: `P17G2-export-*`):
- **JSON:** 17 nodes / 10 edges = the analysed graph, from every renderer and theme.
- **SVG:** 7 nodes, 8 edge paths, 2 diagnostics badges, 6 aggregate badges.
- **JPG:** complete JPEGs, 1,992 × 2,758.
- **Exploration state:** camera, selection, collapse and focus untouched after every export.

**Background contract: KNOWN_LIMITATION, pre-existing since 0.0.3, your decision.**
- Exports always use the fixed dark `#081226` (`EXPORT_BACKGROUND`); G.1c deliberately kept it.
- In the light theme the cards follow the theme, but the background does not: the group titles ("src", "main.ts") are
  dark text on dark navy and barely legible (`P17G2-export-webgl-light.jpg`).
- Not changed: export design is frozen, and the contract was kept on purpose.

**Memory: root cause identified.**
- **Where the size comes from:**
  - a 7-node SVG is **9.9 MB**, and 97 % of it is inline `style` attributes: 171 elements × about 56 KB, about 1,300
    properties each;
  - **1,000 of those properties are CSS custom properties** (VS Code's `--vscode-*` theme variables), 86 % of the style
    bytes;
  - `html-to-image` copies every computed property of every element into the clone, so size and memory grow with
    element count × the number of host theme variables.
- **What that explains:**
  - Hono default: 19.3 MB, about 1.9 GB free memory used (G.2);
  - Hono with a large class open: guard tripped;
  - a JPG goes through the same SVG before it is rasterised.
- **Measured here:** a small SVG export raised the renderer working set by about 540 MB, still held 3 s later. It was
  released after later exports.
- **P16 vs P17:**
  - the pipeline is unchanged since P16 (`toSvg`, `renderJpeg`, pixel ratio, background);
  - P17 changed only what is exported (the full representation, with Semantic Zoom suspended) and the card markup;
  - like-for-like P16 vs P17 sizes were not measured, so a P17 regression is **not determined**;
  - React Flow JPG on Hono was already a P16 item.
- **Safety:**
  - there is no size pre-check (the bitmap size is only logged);
  - a thrown error ends in an "Export failed" toast;
  - running out of memory in the renderer would not be caught.
- **Candidate limited fix (not made: export output is frozen, and it needs a fidelity re-check):**
  - leave custom properties out of the cloned styles; the inlined values are already resolved;
  - or add an element-count pre-check with a clear message.
- **Large exports:** not repeated here (same guard expected) → **NOT_VERIFIED_ENV**. Needed: a machine with more free
  memory, or your acceptance of the risk.

## 8. Runtime debug: Step Into

- **Cause of G.2's "no frame change":** G.2 continued from `return r2Local;` (the frame after `debugger;` and Step
  Over), and that line has no call to step into.
- **Test-only fixture** `C:\dev\p13\p17-data\g2a-runtime-fixture` (the same program and launch configuration as
  before). The stop is moved so that Step Over lands on `const r2Local = scale(sum, 2);`.
- **Result** (`p17g2a-runtime4`, PASS; ON / ON):
  - **Step Over:** to the call line.
  - **Step Into (F11):** frame `scale` at line 3; the graph highlights `scale()`; Inspector variables change from
    `input, sum` to `value, factor`.
  - **Step Out (Shift+F11):** back to `compute`. **Continue:** the session ends.
  - **Semantic Zoom:** suspended while paused and restored to Folder afterwards.
  - **Edge Focus:** applied to `add()` before debugging (through its keyboard control), paused during the session, and
    restored identically.
- No Cogic debugger controls or range debugging were added. Screenshots: `P17G2A-webgl-runtime-*`.

## 9. Chunk retry limit: KNOWN_LIMITATION

**Verified (G.2):** with the test fault lifted, Retry performs a new `import()`. `loadWebglRenderer` clears its promise
on failure.

**Not reproducible here:** a *real* failed fetch of the chunk URL may be cached by the browser's module map for the
document's lifetime, so every Retry would fail until the webview reloads. The chunk is a local file.

**User experience in that case:**
- the notice says "Retry failed · compatibility mode", the failure message, and offers Retry again;
- there is **no reload guidance**;
- React Flow keeps working, with no data loss.

**Recommendation:** after a repeated chunk-stage failure, add a short hint to reload the webview. That is a UI change,
so it was not made while design is frozen. No CSP or URL workaround was tried.

## 10. 650 nodes: remaining checks (same fixture and payload: 650 nodes / 1,266 relations; 659 drawn at Symbol)

- **Multi-focus (check 4, PASS):**
  - single focus 2 edges, multi-focus 14;
  - hit targets equal the visible edges;
  - two clickable cards were found through the real camera path (no internal state set).
  - (A wheel-step fallback was added to the check; it was not needed in this run.)
- **Rapid retarget (check 6, PASS):** 8 transitions started, 6 interrupted; final state exact (0 px), no ghosts.
- **Auto levels by wheel only (check 48, PASS):**

  | step | level | zoom | drawn | aggregated | internal | time |
  |---|---|---|---|---|---|---|
  | 1 | Folder | 0.10 | 128 | 112 | 98 | 1.4 s |
  | 2 | File | 0.27 | 1,264 | 0 | 2 | 5.0 s |
  | 3 | Symbol | 0.53 | 1,266 | 0 | 0 | 5.9 s |
  | 4 | Detail | 1.69 | 1,266 | 0 | 0 | 6.3 s |
  | 5 | Symbol | 1.21 | 1,266 | 0 | 0 | 4.3 s |
  | 6 | Folder | 0.20 | 128 | 112 | 98 | 6.5 s |

  Partition and kind problems 0 at every step; drawn = layout (0 px). "Time" is the time to reach the level by wheel
  steps.
- **Hysteresis:** Folder/File 24 steps with 2 level changes; File/Symbol 22 steps with 2. Every step agrees with the
  shared policy.
- **Search:** "f4_l0_5" typed into the header search marked 2 hits, including the target card. A real click selected it,
  and clearing the search left 0 hits.
- **Flags (check 44):** §3.

## 11. Memory over 20 round trips (650 nodes, all open; no forced GC)

| sample | JS heap (MiB) | renderer WS (MB) | GPU (MB) | atlas pages / entries | renderers alive |
|---|---|---|---|---|---|
| start | 164 | 772 | 143 | 8 / 84 | 1 |
| rounds 1–20 | 149–207, oscillating (r10 165, r20 207, r18 167) | 687–839 | 142–148 | 9 / 87–88 | 1 |
| toggles, focus, switch, fallback and retry | 46–118 | 721–813 | 148–191 | 1–10 | 1 |
| idle 6 s | 85 | 803 | 163 | 1 / 10 | 1 |

- **No sustained growth** over twice G.2's window.
- **Layout:** identical after every round (0 overlaps, 0 containment problems).
- Not proof that there is no leak.
- No product rendering code changed in G.2a (CSS only), so G.2's 10-round evidence stands as well.

## 12. 650 nodes: performance breakdown (measured; no optimisation, edge work on hold)

New per-frame statistics from the same run: p99, frames over 33.3 / 100 ms, long-task attribution, the per-frame
transition rebuild split into edges and labels, and GC frames.

| sample | p50 / p95 / p99 / max | > 33.3 ms | > 100 ms | long tasks |
|---|---|---|---|---|
| pan / zoom ×3 | 9.7 / 10.4 / 10.8–11.0 / **644–655 ms** | 1 each | 1 each | 0 |
| level changes (10) | 9.8 / 10.7 / **94.7 / 146 ms** | 40 | 11 | 40 (3.4 s); 21 inside a transition, 3 with a GC |
| group toggles | 9.7 / 10.9 / 20.1 / 29 ms | 0 | 0 | 0 |

**The long pan frame recurs in every pan** (3 of 3, 644–655 ms), at the same point about 670 ms into the gesture.
- In that frame: no long task, no transition rebuild, no label work, no GC.
- So it is not main-thread JS. The evidence points to a GPU or compositor stall (a GT 710 here), possibly an upload when
  the pan reveals new content. Not confirmed further.
- **Reproducible, not a one-off.**

**Level changes:** each has about 4 slow frames.
1. **The first** (100–146 ms) has almost no rebuild work (5–7 ms). The cost is level start-up: projection, layout and the
   React pass.
2. **The next ~3** spend **60–87 ms re-routing edge geometry** (median 69 ms per rebuilding frame). Label placement costs
   0.1 ms; the animation step 0.9 ms per frame. GC appears in 3 of 40 long tasks.

**Bottleneck: re-routing all 1,266 edges' geometry on transition frames.**
- That is edge-routing work, held for the Edge Routing redesign; no structural optimisation was made.
- No relation is lost: drawn = 1,266 at Symbol and Detail, and aggregation is exact at Folder.

## 13. Aggregate label overlap (check 46, measurement only)

Diagnostics fixture, Symbol level:
- **What is covered:** two badges, `calls ×2` and `dataflow ×2`, lie entirely over the `label()` member row of
  `class Cart` (each badge 100 % over the row).
- **Overlap area:**

  | camera | area | share of the row |
  |---|---|---|
  | fit (zoom 0.59) | 977 px² | 11 % / 14 % |
  | zoom 0.97 | 2,651 px² | 11 % / 14 % |

- **During a Detail → Symbol transition** the overlap is the same in every sampled frame. These samples did not
  confirm that the transition was animating.
- **Hit test:** a click at the overlap's centre hits the badge, not the member row.
- **Placement rule:** it avoids group headers and other badges only; card bodies and member rows are not obstacles.
- **Handling:** recorded as a Known Limitation for the Edge Routing stage. No labels hidden, no placement changed.
- Screenshots: `P17G2-g2a-diag-labels-*`.

## 14. Changes in this branch

**Product, CSS only:**
- `.iconBtn`: zero padding, block SVG;
- the two `translateX(-1px)` rules removed;
- G.2's comment corrected (index.css's padding, not the browser default).

**Harness (`e2e/webgl-compare/run.mjs`):**
- **Fixes:**
  - check 44: baseline per combination;
  - check 45: renderer-aware input, precondition fixes, exact counts;
  - check 4: a wheel-step camera fallback.
- **New and extended checks:**
  - check 46: overlap area, names, hit test, mid-transition;
  - check 47: icon audit;
  - check 48: Auto, hysteresis, search;
  - check 49: editor maximised, hide and show;
  - check 50: React Flow parity;
  - check 42: themes and per-export memory;
  - the frame recorder (p99, 33 / 100 ms counts, per-frame rebuild split, long-task attribution, GC);
  - check 16: repeated pans;
  - `verifyRuntime`: Step Into / Out and focus restore.
- **Integrity:** no assertion relaxed, skipped or removed.
- **A file-encoding slip, fixed before any run used it:** a scripted edit had turned the harness's line endings into
  CRLF and two regex escapes into control characters.

**Test data:** `C:\dev\p13\p17-data\g2a-runtime-fixture` (outside the repository).

## 15. For you

1. **Large exports.** Hono SVG with a large class open, and React Flow JPG: on a machine with more memory, or accept the
   risk. A limited fix is identified (§7).
2. **Webview state when the Cogic tab is hidden** (pre-existing). Retain the context, with its memory cost, or keep
   today's reload.
3. **Light-theme export background** (pre-existing fixed dark).
4. **Chunk-failure reload hint** (§9).
5. **Edge Routing stage:**
   - per-frame edge re-routing cost on large expanded graphs;
   - label-over-member-row overlap;
   - React Flow badge scaling parity.
6. **Flags default:** unchanged (off); the decision stays with you.

---


# P17-G.2 — Final integration, performance & release gate (handoff)

Branch `verify/p17g2-release-gate` from #80 (`8f68808`). Draft; do not merge. Features and design frozen; flags stay
off by default. No RC, P18, P19 or Marketplace work.

## Verdict: **BLOCKED_ENV**

The release-safety core passes on the final code:
- build, lint, all unit tests (including the real Extension Host);
- CSP;
- renderer recovery, including a real chunk-load retry;
- a real debug session with suspend and restore;
- Trace restore;
- 650-node projection integrity, layout determinism and 10-round-trip memory;
- JSON / JPG / SVG export in the default Hono state.

**No release-blocking product defect was found.**

Several required items could not be completed within the 30-minute real-VS-Code budget and the 500 MiB memory guard
on this 8 GB machine (§10). Per the rules they are not marked PASS. Three are measured product **risks** for the RC
(§9).

## 1. Environment

| | |
|---|---|
| Machine | Windows 11 Pro, 8 GB RAM, NVIDIA GeForce GT 710 (ANGLE / D3D11) |
| E2E VS Code | 1.147.0 (installed) |
| Hosted unit tests | VS Code 1.148.0 (`.vscode-test` cache) |
| Node | v24.12.0 |
| Memory guard | 500 MiB abort (kept); launch gate 2,000 MiB (2,100 MiB for the 650-node fixture) |
| E2E time | about 28.5 of 30 minutes; no environment retries; no user processes stopped |

Raw data: `C:\dev\p13\p17-data\p17g2-*`, and copies in `Desktop\Cogic-Semantic-Zoom\P17-G2\raw\`.

## 2. Verification matrix

| area | result | evidence |
|---|---|---|
| TypeScript compile, webview build, lint | **PASS** | clean build of `out/` |
| Node-runnable unit tests | **PASS** 299 / 299 | 31 files; same count as G.1d |
| VS Code-hosted unit tests (real Extension Host) | **PASS** 303 / 303 | the 299 above plus 4 in `extension.test.js` and `webviewBundle.test.js`; `raw/p17g2-hosted-tests.log` |
| Scaffold leftovers | **PASS** | sources, `out/`, `media/webview`, README: only an explanatory comment (and its source map, excluded from the VSIX) |
| CSP (`MODE=csp`, eval probe, small) | **PASS** 7 / 7 | details below the table |
| Renderer recovery (small) | **PASS** 9 / 9 | checks 19–24 and 41; details below the table |
| Real debug session (ON / ON) | **PASS**, Step Into not verified | details below the table |
| Trace (Hono, check 30) | **PASS** | on, Load (26), steps, Current Depth reload (384), Finish, restore **49 → 49**, collapse state identical (G.1d regression stays fixed) |
| Hono real clicks (check 13) | **PASS** | the 3 cases G.1a skipped (after a semantic zoom, after a pan, Inspector open) now deliver real events (canvas on top, 4 events) and select the card |
| Export | **partial** | §5 |
| 650-node integrity, determinism, memory (check 43, all groups expanded) | **PASS** | §6 |
| 650-node performance | **measured: risk** | §6 |
| Flag combinations (check 44, live, 650 nodes) | behaviour correct; the check failed on its own accounting | §7 |
| Canvas toolbar alignment (check 40) | **PASS, 0 px** | §8 |
| Synthetic warnings, "+N more", ring precedence, folder Root banner (check 45) | **NOT VERIFIED** | harness defect; partial visual evidence |
| Label overlap measurement (check 46) | **NOT VERIFIED** (did not run); overlap **reproduced visually** | §9 |

Details for the rows above:
- **CSP:**
  - the nonce policy is served;
  - React Flow and WebGL load (chunk, workers, shaders);
  - JPG / SVG export from both renderers;
  - 0 product violations, 0 console CSP errors;
  - inline, remote and nonce-less scripts, remote fetch, `eval` and `new Function` are all blocked.
- **Renderer recovery:**
  - context loss restored and not restored;
  - a failure during a transition (empty-view safeguard 0 times, so normal restore, not a forced fit);
  - render error; retry failing in a frame and at start-up; a double-click gives 1 attempt;
  - explicit React Flow vs failure; 3 cycles with flat memory; renderer ledger alive = 1;
  - the **chunk load failure at start → Retry really fetches and loads the chunk** (§4).
- **Real debug session:**
  - breakpoint `server.js:5`; the frame is received and mapped, and `compute()` highlighted;
  - Semantic Zoom suspended ("runtime"), so 4 code cards are drawn at Folder;
  - Step Over;
  - Inspector key variables (5); a pin;
  - Continue → the session ends;
  - Semantic Zoom restored exactly (Folder, 0 code cards).

## 3. Test changes and why

No assertion was relaxed and no test skipped or removed.

- **Runtime check precondition:** written for P17-A, where twelve wheel-outs reached "Overview" (today's File). Since
  P17-D they can reach Folder. The intent, starting at a level that hides code cards, is unchanged; it now accepts
  File or Folder with 0 code cards.
- **Check 43** toggled groups an odd number of times, so its determinism comparison compared different states. It
  now toggles an even number.
- **Check 13** now also requires the canvas to be on top at the click point, and moves the camera with real wheel
  steps when no card is large enough.
- **New G.2 checks:** 40–46.
- **Selectable options:** export formats and renderers, and expand-all.

## 4. Recovery: chunk-load failure policy

The session starts with the WebGL chunk fault armed (`FAULT=armable,chunk`):
1. React Flow draws, with the notice stage "chunk".
2. A Retry with the fault still armed stays on React Flow ("retry failed").
3. Once the fault is lifted, Retry runs a **new** `import()`. The chunk is fetched (it was not before) and loads in
   35 ms; Retry completes in 346 ms.

`loadWebglRenderer` clears its shared promise on failure, so a retry is a fresh import, not a cached rejection.

**Limit:** the injected fault fires before `import()`. A *real* fetch failure of the same module URL may be cached by
the browser's module map, and a Retry would then fail again until the webview reloads. Not reproducible here (the
chunk is a local file); recorded as a limitation.

## 5. Export (real files)

Formats supported in code: JSON, SVG, JPG. No new format was added.

| graph | format | result |
|---|---|---|
| small, CSP | JPG / SVG, both renderers | **PASS** |
| Hono, `context.ts` open | JSON, both renderers | 107 nodes / 277 edges = the analysed graph; identical from both renderers |
| Hono, `context.ts` open | WebGL JPG | valid 2,574 × 3,107 |
| Hono, default state | WebGL SVG | **PASS**; details below |
| Hono, `context.ts` open | WebGL SVG | **memory guard** (482 MiB free; started at 3,439) |
| Hono, `context.ts` open | React Flow JPG | **memory guard** (400 MiB free; min 130) |

- **Hono SVG (default state):**
  - 19.3 MB, 20 nodes, 56 edge paths, 9 Lucide icons, 48 aggregate badges;
  - the exploration state is untouched (camera, selection, collapse, focus, search);
  - the export still took about 1.9 GB of free memory.
- **React Flow JPG on Hono:** P16 recorded the same guard ("NOT VERIFIED, host pressure vs product requirement
  unresolved"). Pre-existing and still open.
- **Large SVG:** P16 passed it only without an expanded large class. Whether P17's card markup (icons and caption
  parts in the SVG) increased the cost is **not determined**; there is no like-for-like baseline.
- **Not exported:** the light theme, and diagnostics badges in an exported file.

## 6. 650-node fixture (P15 generator, depth 3, every group opened through the keyboard controls)

**GraphPayload:** 650 nodes, 1,266 relations (1,266 distinct). Drawn at Symbol: 659 boxes (593 code cards).

**Integrity per level:**

| level | drawn | aggregated | internal | partition / kind problems | drawn = layout |
|---|---|---|---|---|---|
| Folder | 128 | 112 | 98 | 0 / 0 | 0 px |
| File | 1,264 | 0 | 2 | 0 / 0 | 0 px |
| Symbol | 1,266 | 0 | 0 | 0 / 0 | 0 px |
| Detail | 1,266 | 0 | 0 | 0 / 0 | 0 px |

Layout: 0 overlaps, 0 containment problems, 2.9 ms, **identical** after every round trip.

**Memory:** 10 Folder → File → Symbol → Detail → Folder round trips, 6 × 3 group toggles, 6 × 4 selection changes, a
renderer switch, a real fallback and retry, then 6 s idle. No forced GC.

| sample | JS heap (MiB) | renderer WS (MB) | GPU (MB) | atlas pages / entries | renderers alive |
|---|---|---|---|---|---|
| start | 94 | 718 | 146 | 2 / 82 | 1 |
| rounds 1–10 | 128–183, no trend (r7 128, r10 183) | 680–801, oscillating | 142–153 | 2 / 91–92, stable | 1 |
| after toggles / focus / switch / retry | 80–136 | 697–789 | 145–183 | 1–3 | 1 |
| idle 6 s | 123 | 781 | 152 | 1 / 10 | 1 |

- **No sustained growth** over the window: atlas entries and the ledger are constant; heap and working set move
  without a trend.
- This is not proof that there is no leak (short window, no GC control).
- P17-B's 103 → 138 MiB was measured under a different pipeline; the trend has not reappeared here.

**Performance** (one run each; rAF gaps, not display FPS; p99 and the 33 / 100 ms counts were not computed):

| | collapsed (11 drawn) | expanded (659 drawn) |
|---|---|---|
| pan / zoom p50 / p95 / max | 9.5 / 10.3 / 38 ms | 9.6 / 10.4 / **643 ms** (one frame) |
| level changes p50 / p95 / max | 9.7 / 10.4 / 20 ms | 9.8 / 10.6 / **155 ms**; 2.6 % over 16.7 ms; **40 long tasks, 3.4 s** |
| group toggles | 9.7 / 10.3 / 11 ms | 9.6 / 10.4 / 30 ms |
| edge + label rebuild per transition frame | 4.75 ms (max 19) | **14.96 ms (max 77)** |

The expanded-graph transitions are the main performance risk (§9). No optimisation was made in G.2: no evidence for
a specific fix, and a fix must keep relation and animation contracts.

## 7. Flag combinations (live settings, 650 nodes)

| Semantic Zoom / Edge Focus | View control | Semantic Zoom applied | focus applied | selection, WebGL, nodes |
|---|---|---|---|---|
| OFF / OFF | none | — | no | ok, 659 |
| ON / OFF | shown | Symbol | no | ok, 659 |
| OFF / ON | none | — | yes (1 node) | ok, 659 |
| ON / ON | shown | Symbol | yes (1 node) | ok, 659 |

The check reported failure only because it counted the session's one *deliberate* fallback from check 43 (constant
1 in every combination): a harness accounting defect, not a product failure. Defaults unchanged.

## 8. Canvas toolbar alignment (your request)

- **Investigated:**
  - the canvas tool buttons set no padding of their own, so the browser's default button padding applied (6 px
    either side, symmetric in Chromium);
  - the Lucide SVG was an inline element;
  - two old `translateX(-1px)` rules on `.iconBtn > svg` exist (`common.css`, `CanvasPane.css`); G.1c cancels them
    for this toolbar.
- **Fix:** the box is normalised (`padding: 0`, block-level SVG). No pixel offsets were added.
- **Measured after the fix:**
  - icon box centre vs button centre: **0 px** for all 6 buttons, in WebGL and React Flow, dark and light;
  - the drawn glyph's centre (from `getBBox`) is also 0 px;
  - hover tint, keyboard focus ring, Zoom in and tooltips all work.
- **Design:** the current design is **kept**; no switch to icon-only was needed by this measurement.
- **Honest limit:** the offset was not measured before the fix, so its original cause is **not confirmed**. If the
  right shift is still seen at a particular display scale, the icon-only fallback is the pre-G.1c `.canvasControls`
  CSS in git.

## 9. Product risks for the RC (not blockers by the evidence here)

1. **Large export memory:** SVG export of Hono with a large class open, and React Flow JPG export of Hono, drive free
   memory below 500 MiB on this 8 GB machine. Even the default-state SVG used about 1.9 GB. React Flow JPG is
   pre-existing (P16); large SVG is undetermined.
2. **650-node expanded transitions:** 40 long tasks (155 ms max) during level changes; the transition-frame rebuild
   averages 15 ms and peaks at 77 ms; one 643 ms pan frame.
3. **Aggregate label over class member rows:** reproduced (diagnostics fixture, Symbol level, static):
   `dataflow ×2` / `calls ×2` cover the `label()` row's caption. Placement avoids group headers and other badges
   only. Fixing it under the same rule would hide counts, which is not allowed. Needs a placement change; follow-up.
   Screenshot: `P17G2-diag-synthetic-warning-and-label-overlap.png`.

## 10. Not verified (G.2 supplement plan)

- **Check 45:** synthetic warning badges, "+N more", the precedence of the selection ring over the severity ring, and
  the folder Root banner. It failed in the harness: the keyboard controls were used while React Flow was active.
  - **Partial visual evidence**, synthetic and not analyser data: summary `⊗5 ⚠2`, warning badges on
    `computeTotal()` and the member `add()`.
- **Check 46:** label overlap numbers (did not run after 45).
- **Step Into:** no frame change within 12 s at line 6.
- **650 nodes:**
  - not run: multi-focus (check 4 found no two clickable cards), Auto zoom / hysteresis, search, rapid retarget;
  - not computed: p99 and the 33 / 100 ms frame counts.
- **React Flow parity, not run:** aggregate-badge world-space scaling at 100 / 75 / 50 / 25 %, and the icon's
  vertical position against WebGL.
- **Editor-maximised header:** not run (no exact-command palette path verified).
- **Export:** the light theme, and diagnostics badges inside an exported file.
- **Long-run memory** beyond 10 round trips.

**Plan:**
1. Fix check 45: use WebGL-only steps before switching, and count fallbacks per combination.
2. Then one run each: diagnostics fixture (45, 46); 650 nodes (4, 6, Auto); Hono (badge scaling).
3. A larger-memory machine for the large exports.

## 11. Changes in this branch

- **Product (small):**
  - toolbar box normalisation (§8);
  - a test-only synthetic-diagnostics hook in App, present only with `COGIC_WEBGL_FAULT=armable`, the same guard as
    the fault hook.
- **Harness:** checks 40–46, plus the test changes in §3.

## 12. Analysis and research contracts

- The analyser, diagnostics scope (root file only) and the 12-row list limit are unchanged.
- P14 accuracy contracts and research stimuli are untouched.
- Scaffold's removal (G.1d, last present at `cd0f619`) is as recorded.

## 13. For you at the RC

- **Exports:** large exports on your own machine — Hono SVG with a large class open, React Flow JPG.
- **650 nodes:** how level changes feel on the fully expanded graph.
- **Toolbar:** at your display scale.
- **Labels:** the label-over-member-row placement.
- **Flags:** whether to enable them by default; that decision stays with you.

---

# P17-G.1d — Final product cleanup & UI refinement (handoff)

Branch `feat/p17g1d-cleanup-ui` from #79 (Draft). Draft; do not merge. Flags stay off by default (enabled only in
tests). No new analysis features; no P18 / P19 work. Raw data: `C:\dev\p13\p17-data\p17g1d-*`.

## Verdict: **PASS**

Everything required was implemented and verified in real VS Code on Hono and on a diagnostics fixture, except the
items under "Not verified". One regression introduced in this step was found by the checks and fixed:
- **Defect:** leaving Trace lost a manual group expansion.
- **Evidence:** compared against #79's build.
- **Status:** fixed and verified (§4).

## 1. Header (G.1c's Root panel move reverted)

The header holds exactly **Logo → File → Depth → Search → Download → Trace → Generate**.

- **Removed from the header:** the "Cogic" text, Auto Layout (a duplicate of Fit), the separate Refresh button, the
  Trace text and the Trace pill.
- **Trace:** icon-only, with `aria-label="Trace mode"`, `aria-pressed` and the tooltip. When on, it is tinted
  (background and icon colour).
- **File dropdown:** shows the selected file, with its full path in the tooltip and an ellipsis for long names. The
  same list, selection and analysis request as before.
- **Depth:** the same values and handler. Still disabled for a single-file trace.
- **Responsive behaviour:**
  - the search box shrinks first, then the file dropdown;
  - below about 560 px the row wraps; nothing moves to the canvas and nothing is clipped.

  A pre-existing `responsive.css` rule hid the search box entirely below 720 / 760 px; it is removed. The
  `@container app` rules in that file never applied, because the container is commented out in `AppLayout.css`.
- **Refresh:** the header button's handler (re-request the active file, workspace files and selection) is removed
  with the button. The Inspector's Refresh Active is unchanged.

**Decisions I made, open to review:**
- **Trace Scope:** it may not be an extra header control, so it moved into the existing canvas trace controls (same
  handler and options). That area is now shown whenever Trace mode is on; before a trace is loaded it shows the scope
  and "Load Trace to start". The stepper (Previous / count / Next / Finish) is unchanged.
- **Depth caption:** the select has no visible "Depth" caption; it keeps `aria-label="Graph depth"` and the tooltip.

## 2. Root banner (G.1b composition restored)

"Root file / folder: **name** · Clear root", shown only while a root is set, top left: a minimal surface, a hairline
ring and a Lucide icon. The G.1c Root panel and its picker, Depth and Refresh are gone from the canvas (checked: 0 of
each).

## 3. Scaffold Lab removed

The last commit with it is **`cd0f619`** (#79 head).

- **Deleted files:**
  - `webview-ui/src/components/ScaffoldLab.tsx` (589 lines) and `ScaffoldLab.css` (159);
  - `src/codegen/index.ts` (615, Scaffold-only);
  - `src/test/codegen.test.ts` (121, 3 tests);
  - `assets/Cogic_ScaffoldLab.gif` (2.0 MB, packaged in the VSIX).
- **Removed code:**
  - **App:** the floating panel, its drag, resize and clamp logic, Scaffold state, the preview and apply requests,
    the result handlers, and the scaffold-only app-height tracking.
  - **Protocol:** `requestPatchPreview`, `applyPatchPreview`, `patchPreviewResult`, `patchApplyResult`,
    `DesignGraph`, `DesignNode`, `DesignEdge`, `PatchPreview`.
  - **Extension:** the panel's handlers, request summaries, error replies and `applyEditedContent`.
  - **Webview:** the message guard entries, the `.scaffold*` styles, and the README feature, screenshot and section.
- **Totals:**
  - code diff vs `cd0f619`, excluding the harness and handoff: 25 files, +737 / −2,867;
  - 299 node-runnable unit tests pass (302 − 3 codegen).
- **Kept:**
  - every shared analyser, type, utility and file-handling path;
  - JSON / SVG / JPG export and `saveExportFile`;
  - `openLocation`.
- **Context menu:** right-clicking the canvas still suppresses the browser menu (as before). Right-clicking a code
  node still selects it; it only opened Scaffold Lab before.
- **Docs:** `docs/graph-to-code-mvp.md` and `docs/codegraph-product-notes.md` got a one-line status note.
- **Research material is unchanged:**
  - `docs/thesis-experiments/baseline-audit.md` (row "Scaffold Lab") and `evidence-matrix.md` (A12) describe it;
  - the exp-02 workload files list `ScaffoldLab.tsx` as a file.
  - Those records stay valid against `cd0f619`. Re-running them on this branch would lose the codegen tests and that
    file.
- **Sizes**, same `npm run package:vsix` both times:

  | | before (#79) | after |
  |---|---|---|
  | VSIX | 22,678,382 B | **20,723,887 B** |
  | webview assets | 6,688,551 B | 6,629,687 B |
  | main `index.js` | 557,377 B | 545,200 B |
  | extension `out` (non-test) | 370,670 B | 347,350 B |

  The stale compiled `out/codegen` was removed so it cannot ship.

## 4. Trace and Runtime Debug kept

**Trace:** mode, scope, Previous / Next, Finish, Load Trace, trace graph and exit are all kept, and the existing
handlers are unchanged. Verified on Hono and the fixture:
- on, then Load Trace (26 events on Hono);
- stepping (2 / 26);
- Current Depth reload (384 events), then back;
- Finish ends Trace mode;
- the graph and view mode are restored.

**Regression found and fixed — Trace exit lost a manual expansion:**
- **Symptom:** on Hono, `context.ts` (expanded by hand) came back collapsed, 49 → 20 nodes, although the exit took
  the *restore* path.
- **Proof it came from G.1d:** #79's build, the same steps in a temporary worktree, kept 49 → 49 with the same
  collapse state. G.1d alone, the same check, gave 49 → 20.
- **Fix:** collapse state is now kept **per layout key** (up to 8 recent keys) instead of one slot, so a trace's
  automatic expansions can no longer overwrite the explored graph's manual state.
- **Verified:** 49 → 49 with identical groups. Group expand / collapse is unaffected (check 3: group 0 px).
- **Not identified:** the exact G.1d change that altered the timing so the old single slot got overwritten. The fix
  makes the contract hold regardless.

**Runtime Debug:** no Runtime Debug code was changed. There was no debug session in E2E, so it was not
runtime-verified (Runtime Frame section present).

## 5. Inspector design

A scoped layer in `Inspector.css` (`.inspector`):
- neutral solid surfaces from the theme (the old `rgba(255,255,255,…)` overlays were wrong on light themes);
- one hairline per level, with inner rows flat instead of boxed;
- radii of 4–8 px and weights of 500–600;
- no hover translate, no gradient or decorative shadow;
- monospace kept for code, paths and variables.

Layout and behaviour are unchanged. Verified:
- right and bottom placement; the bottom Inspector keeps its horizontal scrolling;
- resize, close and reopen, with layout, profile and zoom unchanged;
- Settings: enter and back;
- section visibility (7 → 6 → 7) and order (moved and restored);
- Selected Node evidence (4 cards) and the evidence focus buttons;
- the Analysis cache toggle (unchanged).

Before / after shots: `P17G1D-before-inspector-*` / `P17G1D-hono-inspector-*`, the same graph and state.

## 6. Node diagnostics

Existing data and attribution are reused (`pickDiagnosticOwner`, `buildDiagnosticSummaryByNode`, unchanged).

- **Badges, both renderers:** a Lucide `circle-x` / `triangle-alert` icon and the count, instead of "ERROR 2". WebGL
  reads the badge style from the same CSS through the style probe and paints the same icon (`diagIcons.ts`).
- **Severity ring:** a quiet error / warning ring on the card. Selected and search states take precedence.
- **Class member rows:** the same badge.
- **Canvas summary:**
  - the large "TypeScript reported…" overlay became a compact chip: severity icons and counts, the first message in
    its tooltip;
  - a click opens the Inspector's **Analysis** section, which lists every diagnostic, attributed to a node or not;
  - it sits under the Root banner and is separate from the WebGL compatibility notice (bottom right).
- **Inspector list:**
  - each row has a severity icon, the code and severity, the message (wrapping) and the location with line:column;
  - a click opens the source and selects the node;
  - the list showed only the first 12 diagnostics without saying so; it now says "+N more (not listed)".

Verified (fixture `p17-data\g1d-diag-fixture`: errors in two functions and one class member; Hono: one unattributed
TS6504):
- badges show an icon and count in both renderers, plus the class member `label()` badge;
- **card heights are unchanged by a badge** (37.74 px with and without);
- React Flow vs WebGL bounds are 0 / 0 / 0 / 0.29 px;
- the summary shows 5;
- the Inspector list has 5 rows, each with an icon and no overflow; a 205-character Hono message wraps;
- a row opened `main.ts`;
- dark and light shots for both renderers.

## 7. G.1b / G.1c contracts (re-run on Hono)

All pass:
- levels (1);
- group toggle (3);
- focus fade (4);
- stable exploration, including Re-layout (17);
- context loss restored, fallback, Retry (19–21);
- the dark / light design comparison (25);
- Filters / View (covered in G.1c; the FiltersBar code is unchanged here).

0 page errors in every run.

## 8. Harness notes

- **Command palette:** the old "maximize editor group" helper pressed Enter on whatever palette row was focused. On a
  fresh workspace that closed the VS Code window twice. The helper now runs only on the exact command and is not used
  in the new checks (window sizes instead).
- **Check 30:** it now waits for the trace controls, and it records the exit action and collapse state even when it
  fails.

## 9. Not verified / open

- **Warning badges with real data:** the analyser takes only TypeScript program diagnostics, and TypeScript emits no
  Warning-category diagnostics for source code. The warning style exists in both renderers but was not seen with
  real data.
- **Diagnostics scope:** diagnostics are collected for the analysed root file only (existing contract). A
  class-member error in another file shows no badge.
- **Runtime Debug:** not exercised (no debug session).
- **Not observed:** the root banner for a *folder* root.
- **Header wide-check limit:** the widest measured header was 1,131 px (window 2,400); the editor-maximised width was
  not measured (palette helper retired).
- **Observed, not changed:** an aggregated edge label can sit over a class member row (edge-label placement). Carried
  with "edges crossing cards".
- **Carried to P17-G.2, with G.1c's unverified items:**
  - 650-node fixture;
  - full CSP;
  - VS Code-hosted tests;
  - long-run memory;
  - full integration.

## 10. Visual results — `Desktop\Cogic-Semantic-Zoom\P17-G1D\`

- **Full UI and header:** `*-full-ui`, `*-header`, `*-header-wide`, `*-header-narrow`.
- **Dropdowns, Root banner, Trace:** `*-file-dropdown`, `*-root-banner`, `*-trace-on-header`, `*-trace-controls`,
  `*-trace-active`.
- **Inspector:** `before-inspector-{right,settings,bottom}` vs `hono-inspector-*` and `diag-inspector-*`.
- **Diagnostics:**
  - `diag-diag-{webgl,reactflow}-{dark,light}`;
  - `diag-inspector-diagnostics`, `hono-inspector-diagnostics-long`, `hono-diag-summary`;
  - `diag-diag-selected`.

E2E: about 28 of 30 minutes. Memory guard 500 MiB kept, no waits, no environment retries. VS Code closed twice
through the palette helper (harness, fixed). No user processes stopped.

---

# P17-G.1c — Renderer recovery, compatibility renderer & final UI (handoff)

Branch `feat/p17g1c-recovery-ui` from #78 (Draft). Draft; do not merge. Flags stay off by default (enabled only in
tests). No new analysis or exploration features. Raw data: `C:\dev\p13\p17-data\p17g1c-*`.

## Verdict: **PASS**

Every required item was implemented and verified in real VS Code on Hono and the small fixture, except the items
listed under "Not verified". The long-open **React Flow 0-node fallback** was reproduced, its cause found, fixed, and
verified.

## 1. Renderer recovery

The policy is unchanged:
- a context loss waits up to 5 s for a restore, then falls back;
- a fatal render error falls back at once.

**Fallback notice** (`CompatibilityNotice`, CanvasPane):
- small, non-modal, bottom right, `role="status"`;
- text: "Compatibility mode" plus one plain sentence per cause (context lost, rendering error, could not start,
  could not load);
- the error and its stack stay in the diagnostics log (`canvas.webgl.fallback`, `canvas.webgl.retry`);
- not shown when React Flow is chosen in settings (choosing a renderer clears any failure).

**Retry WebGL:**
- reinitialises WebGL with the same GraphPayload: no analysis request (counted), no fit, and the profile is kept;
- the camera is the one React Flow showed;
- success requires the new scene to have drawn frames with the graph; a failure before that returns to React Flow;
- one attempt at a time: a ref guard plus a disabled button, so a double-click starts one attempt;
- never automatic.

**State:** selection, Inspector, collapse, level and mode, layout profile, focus set, search and filters all live in
CanvasPane / App state, so they are untouched by the renderer change. React Flow keeps what it does not draw (Edge
Focus, View) and WebGL applies it again on return.

**0-node fallback, root cause:** on failure, the fallback read the WebGL camera *mid-animation*. A level change
animates its anchor camera; React Flow draws the final layout at once, so that camera looked at an empty part of it.
- **Reproduced** in run `p17g1c-hono-1`: a failure during a level change gave React Flow 0 nodes at
  `y −2339 @ 0.73`. This matches the old record, `y −4664`.
- **Fixed:**
  - the fallback uses the scene's camera **destination** (`getTargetViewport`);
  - a failed retry uses the camera saved when the retry started;
  - only the first failure report of a scene counts (a failing scene reported again from later frames and replaced
    the saved camera).
- **Safeguard:** a restored camera that shows no layout box at all is not kept. The graph is framed instead and
  `canvas.reactflow.emptyView` is logged. It fired **0 times** in the verification runs: the root-cause fix alone
  kept the graph in view.

**Test hook:** `COGIC_WEBGL_FAULT=armable` (the same test-only meta guard, so no hook without the env) arms faults at
run time. The new `frame` point throws inside the real frame-render catch path. A lost context uses
`WEBGL_lose_context`; a failed start uses the existing `scene` point.

**Also fixed:** the `package` (external) icon's third stroke was an invalid path (`M3.29L7L12…`, P17-C.1's generator
joined every number with L). WebGL silently dropped it, and in SVG it was a console error. The generator now pairs
the points.

## 2. React Flow as the compatibility renderer

- The main React Flow canvas is `.cgDesign.cgCompat`: the WebGL design (`webgl.css`), now loaded with the main
  bundle; it used to come only with the WebGL chunk.
- Cards show the same Lucide icon (inline SVG from `symbolIconSets`, same kind mapping) and the kind · location
  caption parts.
- Hover follows the probe's hover states, with no lift, glow or CSS transitions.
- No transition engine, Edge Focus rendering, View UI or separate layout was added.
- **Width fix:** the hidden kind badge kept its width (and the title-row gap) in React Flow but not in WebGL; now it
  keeps only its height.
- **Measured bounds** — React Flow card vs WebGL card at the same camera and state:

  | | cards | dx / dy / dw / dh (px) |
  |---|---|---|
  | Hono, dark | 7 | 0 / 0 / 0 / 0 |
  | Hono, light | 38 | 0 / 0 / 0 / 0 |
  | small | 3 | 0 / 0 / 0 / 0 |

  Icons: 18 px, at the card's left padding.
- So **G.1b's adaptive layout is what React Flow draws** (same positions, 0 px).

## 3. Background

- The WebGL dot tile (TilingSprite, its texture and mipmaps) and React Flow's `<Background>` are removed. Both show
  the theme's solid `--canvasBg` (editor background), in dark and light.
- The SVG export canvas keeps its own `<Background>`.
- The WebGL JPG export used to draw the dots from the scene; it no longer does. Its background colour and transparency
  parameters are unchanged.
- **Frame time:** no change is claimed. Hono p50 / p95 8.3 / 8.4–8.5 ms, the same as G.1a. Frames over 16.7 ms: 0.1 %
  pan, 1.6 % level changes (G.1a: 0.7 %), 0.4 % group toggles. One run each; within noise.

## 4. Overlays and header

**Overlays** share one neutral surface, a hairline ring and a minimal shadow:
- the control column (28 px buttons, no scale-on-hover, accent only when active);
- the Root panel;
- the analyzer notice: compact, under the Root panel, 2 lines;
- the trace stepper (no inline blue styles);
- the selection banner;
- the compatibility notice.

The Root panel covers 3 % of the canvas.

**Header:** logo (no "Cogic" text; existing logo files) → search (takes the free width; 49 % of the header) →
Download (icon) → Trace (icon and label, tinted when on) → Generate (the only filled button).
- **Auto Layout removed:** it only called Fit Graph (500 ms vs 400 ms), a duplicate. Fit stays, and Re-layout
  (different: it changes the layout profile) stays.
- **File picker, Depth and Refresh:** the required order has no slot for them, and the spec lists the Root File panel
  and the Depth control as canvas overlays. So they moved into the canvas **Root panel**, with the current root and
  Clear root. Same elements and handlers, drawn by the Topbar through a portal; no function was dropped.

## 5. FiltersBar

- Filters and View share a line when both fit. Otherwise the whole View group moves to the next line and its divider
  is hidden. Very narrow widths also wrap buttons inside a group.
- The decision uses the groups' own content widths, so it cannot oscillate.
- Kinds, labels, the radiogroup and the Auto level label are unchanged.

Measured, zoomed in (1.2) on a selected node:

| width | View | divider | overflow / clipped | layout, profile, zoom, selection |
|---|---|---|---|---|
| 1,502 px (editor maximised) | same line | shown | none | unchanged |
| 902 px | same line | shown | none | unchanged |
| 731 px | next line | hidden | none | unchanged |
| 542 px | next line | hidden | none | unchanged |

## 6. Verification (real VS Code; Hono with `context.ts` open, and the small fixture)

| check | Hono | small |
|---|---|---|
| 19 context loss restored: stays WebGL, no notice, camera 0 px, drawn = layout | pass | pass |
| 20 lost context → React Flow: state identical, camera 0 px, 12 nodes / 43 edges (small 5 / 12), notice, renderers released | pass | pass |
| 21 Retry WebGL: **~140 ms**, camera 0 px vs before the fallback, no analysis, notice gone | pass | pass |
| 22 render error → fallback; retry fails in a frame, then at init (renderers released each time); double-click = 1 attempt; then success | pass | pass |
| 23 failure during a level animation: React Flow shows the chosen level (not empty), WebGL resumes it after Retry | pass | pass |
| 24 explicit React Flow: no notice; 3 more fail / retry cycles (124–171 ms); renderers 1 alive; memory flat | pass | pass |
| 25 dark / light, WebGL vs React Flow bounds 0 px | pass | pass |
| 26 header order, Download menu, Trace on / off, Root panel, FiltersBar widths, stable exploration | pass | pass |
| 27 Generate: a new analysis, profile kept | pass | not run |

- 0 page errors after the icon fix.
- Memory over 3 cycles (Hono): heap 25 → 26 MiB, renderers 609 → 562 MB, GPU 169 → 140 MB.
- Renderer ledger: created − destroyed = 1 throughout.

**Layout profile across a webview reload (policy, recorded):**
- the Cogic panel has `retainContextWhenHidden: true`, so hiding or switching tabs keeps the profile;
- a real reload (Reload Webviews, moving Cogic, a restart) builds a new webview, which takes a new profile from its
  first canvas;
- nothing is persisted, and no persistence was added.

## 7. Visual results — `Desktop\Cogic-Semantic-Zoom\P17-G1C\`

- WebGL and React Flow, dark and light: `webgl-dark`, `reactflow-dark`, `webgl-light`, `reactflow-light`;
- the final header, also with Trace on: `header`, `header-trace-on`;
- the FiltersBar at three widths: `filters-wide`, `filters-narrow`, `filters-very-narrow`;
- the Root panel: `root-panel`;
- the fallback notice: `fallback-notice`;
- Retry WebGL: `retry-success`, `retry-failed`.

`fallback-notice` and `retry-success` are the same camera and selection before and after the switch.

## 8. Not verified / carried over to P17-G.2

- **Not verified:**
  - a Retry after a *chunk* load failure (that fault is fixed at load);
  - a real export file after the background change (only the Download menu was opened);
  - aggregate badge world-space scaling on React Flow (existing `AggregateBadgeScale`, not measured here);
  - the icon's vertical position against WebGL's painted icon (left and size match; the top was checked visually);
  - G.1b's Inspector resize and move check was not re-run here. Canvas resizes from the window and the editor were
    re-verified in check 26.
- **Carried to P17-G.2:**
  - 650-node fixture;
  - CSP full regression;
  - VS Code-hosted unit tests;
  - long-run memory;
  - full integration;
  - Hono's unverified click scenarios;
  - edge and label rebuild cost (a transition frame now costs 5.7 ms, at most 21 ms).

E2E: about 17 of 30 minutes. Memory guard 500 MiB kept, no waits, no retries; no user processes stopped.

---

# P17-G.1b — Adaptive initial layout & stable exploration (handoff)

Branch `feat/p17g1b-adaptive-layout` from #77 (Draft). Draft; do not merge. Flags stay off by default (enabled only in
tests). No new analysis, no new renderer, no new edge router. Raw data: `C:\dev\p13\p17-data\p17g1b-*`.

## Verdict: **PASS**

Everything required was implemented and verified in real VS Code on the small fixture and Hono, except the items in
"Not verified" below. The G.1a intermittent check-4 failure was diagnosed with evidence: a test-script defect.

## 1. What changed

**Layout profile** (`src/shared/canvasLayout.ts`): `LayoutProfile = { aspect, revision }`.
- It fixes the layout's rules, not node positions. The same graph state and profile always give the same
  coordinates (unit-tested, also with reversed input order).
- **Taken once:** before paint, from the canvas's own width / height (not the Inspector's position), as soon as the
  canvas has a usable size. While the size is 0 or invalid, no profile is fixed (`layoutProfileFor` returns null).
- **Kept for the exploration session:** a new analysis of the same session doesn't reset it. Inspector open / close /
  resize / move, window resize, pan, zoom, selection and focus are viewport changes only.
- **Replaced only by Re-layout:** a new revision from the current canvas.
- Without a profile, the earlier fixed-width layout is used. That is the comparison baseline; the harness can switch
  to it.

**Inside a file** (`layoutChildrenAdaptive`):
- **No internal relations:** a grid whose column count (1–12) brings the file closest to its target aspect,
  instead of at most 3 columns. Each row is as tall as **its own** tallest card, not the file's tallest class card.
- **Internal relations:** the same depth levels and direction as before (callers left of callees, unit-tested). Each
  level column stacks its cards by their **real heights**. A crowded level is split into adjacent sub-columns at a
  common height cap (6 deterministic candidates), keeping the source order. Relations are never re-gridded.
- **Sizes unchanged:** card sizes (class, plain, member rows) come from the existing size spec. Every slot is at
  least the card height plus the existing slack, so there is no overlap (checked: 0 overlaps, 0 containment problems).

**Folders and top level** (`chooseRowWidth`):
- Replaces the fixed 1,800 / 2,500 px rows with order-preserving row packing at a width chosen from 16 deterministic
  candidates, from the widest child to a single row.
- Score: miss from the target aspect (log scale), with area as a tie-breaker.
- Folder targets are milder than the canvas (0.8–2.2), so sub-folders are not forced into strips. The top level uses
  the canvas aspect (clamped 0.45–3). Files aim for a balanced shape slightly towards the canvas.
- Cost: no iteration beyond the candidates; layout takes **0.3–0.5 ms** on Hono.

**Re-layout:** a small button in the canvas tool column (WebGL only, Lucide `LayoutGrid`, "Re-layout for this canvas
shape"), separate from Fit Graph.
- Fit moves the camera only; Re-layout replaces the profile.
- Selection, Inspector, focus set and manual collapse are untouched (React state). It goes through the same layout-change
  path as other layout changes (P17-E / F). It was verified to end exactly on the new layout (0 px); its animation
  was not measured separately.

**React Flow:** no new UX there. The shared layout change applies to it too, because both renderers use the same
canonical layout. It was not E2E-verified on React Flow in this step.

## 2. Unit tests (`src/test/adaptiveLayout.test.ts`, 9 new; 302 node-runnable tests pass)

- tall / balanced / wide canvases, each closer to its target than the fixed widths;
- per-row heights with a large class card and plain functions;
- a file with internal calls (direction kept, less elongated);
- many folders and files, and nested folders (contained when collapsed);
- determinism;
- a fixed profile keeps world coordinates whatever the canvas does later;
- 4 rounds of level changes and group toggles: no drift, no overlap, containment;
- opening the large file moves less;
- candidate widths are deterministic and never narrower than the widest item.

## 3. Real VS Code — stable exploration (check 17; Hono and small, both pass)

Setup: zoomed in to 1.2 on a node, with that node selected and the Inspector open, then the real UI was used:
1. drag the Inspector width (canvas 365 → 125 px);
2. move it to the bottom, then drag its height;
3. move it back to the right;
4. close it;
5. resize the window 1600×1000 → 1200×820 and back (canvas 703×784 → 503×604 → 703×784);
6. reopen the Inspector.

| after each of the 8 steps | Hono | small |
|---|---|---|
| world coordinates (all layout positions) | identical | identical |
| profile revision | 1 (unchanged) | 1 |
| selection | kept | kept |
| camera zoom | 1.2 (unchanged; no Fit, no reset) | 1.2 |
| transitions started / WebGL fallbacks | 0 / 0 | 0 / 0 |

**Re-layout** with the Inspector at the bottom (canvas 731×338):
- revision 1 → 2 and aspect 0.90 → 2.16;
- the Hono layout changed; selection and zoom were kept;
- drawn = layout within 0 px.

(The window step was first run with the Inspector open, which absorbed the resize, so the canvas did not change. It
is now run with the Inspector closed, so the resize reaches the canvas.)

## 4. Quantitative comparison (Hono, `context.ts` open, Symbol level, same state, 49 boxes)

| | old (fixed widths) | adaptive, tall canvas 465×784 | balanced 731×522 | wide 731×305 |
|---|---|---|---|---|
| bounding box (px) | 2,438 × 15,329 | 3,294 × 4,607 | 4,254 × 2,693 | 5,724 × 2,693 |
| aspect (target) | 0.16 | 0.72 (0.59) | 1.58 (1.40) | 2.13 (2.40) |
| area | 37.4 M | 15.2 M (−59 %) | 11.5 M (−69 %) | 15.4 M (−59 %) |
| real Fit zoom | **0.100 (minimum: the graph does not fit)** | 0.126 | 0.153 | 0.101 |
| median card on screen at Fit | 19 px | 24 px | **29 px (+54 %)** | 19 px |
| max node move, `context.ts` open ↔ closed | **13,222 px** | 2,097 px | 3,399 px | 2,796 px |
| overlaps / containment problems | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| layout time | 0.3–1.3 ms | 0.4 ms | 0.5 ms | 0.5 ms |

- Fit zoom is measured from the camera after the real Fit Graph button.
- **Wide canvas:** the height floor is `context.ts` itself (one tall file, with the large class and 2,693 px of
  members). So Fit stays at the minimum zoom on a 305 px-tall canvas. Further gains need a shorter class card or
  splitting a file, both out of scope here.
- **Small fixture** (one file, 4 cards): identical layout either way. Nothing to measure there.

## 5. Regression checks with the adaptive layout (Hono; small for 1, 3, 4)

All pass, with 0 page errors and 0 fallbacks:
- 1: levels, anchor 0 px, final exact;
- 3: group toggle, group 0 px;
- 4: single / multi focus fade;
- 10: file-header anchors;
- 11: badges at 100 / 75 / 50 / 25 %, ratio constant;
- 12: containment, 49 boxes;
- 14: Reduce Motion, including theme and media changes during animations.

## 6. G.1a open observation — check 4 "focus not applied": diagnosed, test-script defect

- **Reproduced:** in a run of checks 1, 3, 4, … (`p17g1b-hono-6`).
- **Evidence (`p17g1b-hono-7`):**
  - `elementsFromPoint` at the first click point was `div.canvasNoticeDetail` → `div.canvasNotice.canvasOverlay` →
    canvas;
  - the canvas received 0 events, and the scene's pointer-down hit was null.
- The analyzer notice ("TypeScript reported 1 error") covers the top of the canvas. Whether a card lies under it
  depends on the camera left by the previous check, hence the intermittent failure. The click was correctly
  delivered to the notice.
- **Fix (harness):** check 4 picks only cards whose click point has the canvas on top.
- **Verified:** the same sequence (checks 3 then 4, `p17g1b-hono-8`) passes. 4 events reached the canvas, the hit
  matched the card, and focus went 3 → 6 edges. No product change.

## 7. Harness defects found and fixed here

- "Right" matched the host option **"Sidebar Right"**: Cogic moved to the sidebar and its webview reloaded. Placement
  options are now matched by exact label.
- The Inspector's Settings is a mode, not a menu. The harness now returns with "Back to Inspector".
- Diagnostics: step and frame lifecycle logging in check 17, and the click probe in check 4.

## 8. Visual results — `Desktop\Cogic-Semantic-Zoom\P17-G1B\`

- **Same graph and canvas, adaptive vs old:**
  - `tall-canvas-*`, `balanced-canvas-*`, `wide-canvas-*`;
  - `context-open-*` / `context-closed-*`.
- **Zoomed in (1.2) on a selected node:** `zoomed-inspector-before`, `zoomed-after-inspector-width`,
  `zoomed-after-inspector-to-bottom`. The graph stays put; only the viewport changes.

## 9. Not verified / carried over to P17-G.2

- **Not verified:**
  - the adaptive layout on the React Flow renderer (shared layout; no E2E here);
  - a profile surviving a webview reload (the profile is webview state, so a reload takes a new one);
  - the 650-node fixture.
- **Carried over:**
  - Hono click scenarios not yet verified (G.1a check 13: 3 skipped);
  - the 650-node fixture;
  - CSP;
  - the React Flow fallback after a forced context loss;
  - the 2 VS Code-hosted unit files;
  - full regression;
  - edge and label rebuild cost on large graphs.
- The analyzer notice covering the top of the canvas (and cards under it) is existing UI. It is recorded here, not
  changed.

E2E: about 17 of 30 minutes. Memory guard 500 MiB kept, no waits, no retries used; no user processes stopped.

---

# P17-G.1a — Input handling & Hono verification (handoff)

Branch `verify/p17g1a-input-hono` from #76 (Draft PR #77). Draft; do not merge. No new features; flags stay off by
default and were enabled only in the tests. Raw data: `C:\dev\p13\p17-data\p17g1a-*`.

## Verdict: **PASS** — with one open observation (below)

Both P0s are resolved with real VS Code evidence, real mouse clicks reach the cards, and the core motion and
visual checks pass on the small fixture and on Hono (`context.ts` open).

## 1. Click failure (G.1 check 8): a test-script defect

- **Evidence:** at check 8's click point `elementsFromPoint` was **empty** and the canvas received **no events**.
  The picked card lay outside the canvas (x 854–1082, canvas right edge 723), so the scene's arithmetic hit test
  found it, but a real click there never reaches the canvas. The pick had no right bound.
- **Real-input check 13** (`pointerdown → pointerup → lostpointercapture → click` logged on the canvas; the
  scene's hit at pointerdown; the resulting selection):
  - **small fixture, 8 of 8 delivered:** no animation; right after a semantic zoom; after a keyboard group toggle;
    after a pan; during a level animation (selects what is drawn under the pointer at pointerdown); after keyboard
    focus; Inspector open; the original rule;
  - **Hono, 4 delivered** (no animation; after a keyboard group toggle; during an animation; after keyboard focus),
    3 skipped (no card at a clickable size even after the camera helper);
  - the original rule is kept as a demonstration: with the card outside the canvas the click lands on the
    Inspector (or nothing) and the canvas gets no events.
- **Harness fixes:**
  - picks require the whole card inside the canvas;
  - controls are focused directly (focusing the first control could start the keyboard layer's reveal pan);
  - measurements wait for that pan;
  - groups are picked in view only;
  - a very tall graph gets a clickable camera through real UI (a keyboard-selected node, Focus Selection, wheel);
  - the launcher's environment leak (`MOTION_ONLY`) is fixed.

  No product input path was bypassed or changed for this.

## 2. P0 — WebGL fallback on a theme or media change: fixed and verified

- **Found in G.1a:** `TypeError: Cannot read properties of null (reading 'addressModeU')` in Pixi
  `_initSource` (stack recorded). `onThemeChange` retires both atlases, but P17-F.1's **reused label
  sprites** (and transition ghosts) kept their old textures, which were destroyed a frame later.
- **Texture lifecycle audit** — every atlas replacement now resets every holder:

  | path | live nodes | ghosts | labels / badges |
  |---|---|---|---|
  | `syncAtlasResolution` (zoom) | yes | yes (F.1) | yes |
  | `onThemeChange` | yes | **fixed** | **fixed** |
  | `onContextRestored` | yes | **fixed (G.1a)** | yes |
  | export | yes | yes | yes |

  Culled and covered sprites are not drawn until they refetch.
- **Verified:**
  - small fixture, check 14: Reduce Motion gives 0 transitions and exact targets; the media setting and the VS
    Code theme switched **during** running animations caused **no fallback**, WebGL stayed, 0 page errors, final
    exact;
  - Hono, same check: also passes.
- **All G.1a runs after the fix:** 0 fallback events, 0 page errors.
- Reduced motion is now read at every data change, so an OS change applies at once.

## 3. Dataflow lanes along the border (found and fixed)

Parallel dataflow lanes were shifted vertically even at top/bottom handles, so one lane of a file's module dataflow
started inside the file header. Lanes now spread along the border the end sits on (`edges.ts`). Verified on Hono
(check 10, with `context.ts` open).

## 4. Hono, real VS Code, WebGL (`context.ts` open)

| check | result |
|---|---|
| View-button levels (1) | pass: final drawn = layout, selection anchor 0 px, start 41–49 ms |
| Auto wheel, cursor anchor (2) | pass: cursor error 0.94 px |
| group expand / collapse of `context.ts` (3) | pass: group **0 px** on screen, final within 0.05 px |
| single / multi focus fade (4) | pass in a focused run (3 → 6 visible edges); **failed once** after check 3 ("focus not applied"; see open observation) |
| Inspector relation focus (5) | pass |
| rapid input (6) | pass: 9 started, 6 interrupted, final 0.05 px |
| pan and select during a transition (7) | pass |
| hit testing after a transition (8) | pass |
| export and trace during a transition (9) | pass: JPG 0.9 MB, final 0.6 px |
| file-header anchors (10), badges at 100/75/50/25 % (11), containment with the tall class (12) | pass (G.1a recording run, after the lane fix) |
| click delivery (13) | pass (above) |
| Reduce Motion incl. changes during animations (14) | pass |

## 5. Performance (Hono, `context.ts` open, one run; recording separate)

| sample | frames | p50 / p95 / max (ms) | > 16.7 ms | long tasks |
|---|---|---|---|---|
| plain pan and zoom | 852 | 8.3 / 8.5 / 83.3 | 0.1 % | 0 |
| 10 level changes | 2175 | 8.3 / 8.4 / 33.3 | 0.7 % | 0 |
| 6 group toggles | 270 | 8.3 / 8.5 / 16.8 | 0.4 % | 0 |

- **Per transition frame** (409 frames, 17 transitions, up to 148 edges entering): edge re-route plus label
  placement **5.35 ms on average, 22.6 ms at most**; the step 0.44 ms. This is the main motion cost and the likely
  source of the rare long frames; it is not optimised here.
- Labels: **5,571 sprite reuses** instead of recreations (the P17-F.1 change measured for the first time). The atlas
  grew from 2 to 3 pages (8 → 12 MiB); 13 atlas paints.
- Memory over the sample: heap 73 → 55 MiB, renderers 690 → 660 MB, GPU 136 → 132 MB (no forced GC).
- ~118 fps on this machine; not a claim for other hardware.

## 6. Visual results

`Desktop\Cogic-Semantic-Zoom\P17-G1A\hono`:
- earlier: file-header anchor, badges at 4 zooms, containment;
- new, slowed ×6 for recording only: frame sequences of Semantic Zoom (Symbol → Folder → Symbol), group expand and
  collapse, the cursor-anchored wheel, and rapid View clicks.

No edge-focus sequence (no card in view during that step).

## 7. Open

- **Observation (resolved in P17-G.1b: the analyzer notice took the click; test-script defect):** check 4 (multi-focus fade) failed once on Hono when run right after check 3 ("focus not
  applied" after a card click). It passed in the focused run. The failing run predates the diagnostics now in the
  check, so the cause is not known; it was not reproduced.
- **Performance risk:** a transition frame costs 5–23 ms on Hono for edge and label rebuilding.
- **Carried over** (P17-G.2 and later):
  - long moves (13,000 px);
  - edges crossing unrelated cards;
  - the React Flow 0-node fallback after a forced context loss;
  - CSP;
  - the 650-node fixture;
  - the 2 VS Code-hosted unit files;
  - cumulative regressions.
- Existing keyboard behaviour seen in the harness: focusing an off-screen keyboard control pans the camera to it
  (reveal). This is intended P16 accessibility behaviour, recorded here; unchanged.

---
# P17-G.1 — Motion & visual release-blocker verification (handoff)

Branch `verify/p17g1-motion-release-blockers` from P17-F.1 `cf51da3` (stacked on PR #75 → … → #67). Draft; do not
merge. No new features; Semantic Zoom and Edge Focus stay off by default and were turned on only in the tests. Raw
data: `C:\dev\p13\p17-data\p17g1-small*`.

## Verdict: **BLOCKED_DEFECT**

- **P0 WebGL fallback: resolved on the small fixture, with evidence.** The 5 real VS Code `MODE=motion` runs below
  recorded **0** `canvas.webgl.fallback` events and **0** page errors. In each run, the failing scenario from P17-F
  (check 2, Auto wheel level change across levels while zooming) passed on WebGL. Across all runs:
  - about 70 animated transitions;
  - 4–6 interruptions mid-flight per run;
  - repeated atlas resolution changes from the zoom.

  The cause found in P17-F.1 (transition ghosts drawing a retired atlas texture) and its fix are therefore supported
  by the result. **Not yet confirmed on Hono** (not reached in the budget), so the release blocker is narrowed, not
  lifted.
- **Open defect (blocking): a mouse click on a card after the motion checks does not reach the card** (check 8).
  - The scene's own hit test at the click point returns the card (`hitAt` = node `<card>`).
  - The card's click handler never runs: no `canvas.node.click` is logged, and the selection stays where it was.
  - So the click is lost between the browser and the scene's click handler: an element above the canvas at that
    point, or the scene's click suppression after a drag.

  Not yet determined: the next step is `document.elementFromPoint` at the click and the scene's `suppressClick` state.
  It may be pre-existing (P16 input handling); this was not separated, so it is reported as a defect, not passed.
- **Hono, badge scaling, Reduce Motion and frame sequences: not verified** (budget).

## Small fixture, real VS Code, WebGL (`p17g1-small5`, the final run; runs 1–4 were the harness fixes below)

| check | result |
|---|---|
| 1. View buttons, all levels | pass: animated, final drawn = layout (0 px), selection anchor 0 px, start 38–42 ms after the click |
| 2. Auto wheel, cursor anchor | pass: symbol→file (selection anchor), file→symbol (cursor anchor, `via` same, error **0.94 px**) |
| 3. group expand / collapse | pass: group 0 px, final = target |
| 4. single / multi focus fade, hidden edges out of hit testing | pass (6 → 9 visible edges) |
| 5. Inspector relation focus | pass (explicit edge drawn) |
| 6. rapid input (6 View clicks + 2 toggles + Esc) | pass: 7 started, 6 interrupted, final exact (0 px) |
| 7. pan and select during a transition | final layout exact; **the selection part hit the check 8 defect** |
| 8. hit testing after a transition | **FAIL**: the open defect above |
| 9. export and trace during a transition | pass: JPG written (324 KB), level kept, nothing left running, final exact |
| 10. file-level relations start at the file header | pass (1 module edge, 0 through the header) |
| 11. badge / node ratio at 100 / 75 / 50 / 25 % | **not verified**: the small fixture has no aggregate badge (Hono needed) |
| 12. drawn cards inside their file group (render bounds) | pass (small fixture only; the tall-class case needs Hono) |

**Performance** (small fixture; scene-side figures are the engine's own counters):

| sample | frames | p50 / p95 / max (ms) | > 16.7 ms | long tasks |
|---|---|---|---|---|
| plain pan and zoom | 736 | 9.3 / 10.2 / 10.8 | 0 % | 0 |
| 10 level changes | 1957 | 9.3 / 10.1 / 10.9 | 0 % | 0 |
| 6 group toggles | 241 | 9.3 / 10.2 / 10.5 | 0 % | 0 |

- **Per transition frame:** edge re-route and label placement averaged **0.13 ms** (max 0.30 ms); the transition step
  averaged 0.15 ms. Over 394 transition frames in 17 transitions: 22 `setData`, 22 node rebuilds, 10 atlas paints.
- **Label reuse:** 0 labels reused, because this fixture has no labels or badges. The effect of P17-F.1's label sprite
  reuse is **not measured**.
- These are one small graph on this machine (~105 fps), not a claim about Hono or other hardware.

## Fixed during this verification

- **Scene diagnostics bug:** `stats.transitions.active` stayed set when a new data change replaced a running
  transition without starting one, which made the harness wait forever. It is now cleared on every replacement
  (`scene.ts`). No visual effect.
- **Harness:**
  - blur after keyboard-layer activation;
  - `stats()` tolerates the WebGL canvas being unmounted during a trace's empty first step (existing behaviour);
  - leave trace mode if a check stopped inside it;
  - report the actual mode when check 6 times out;
  - diagnostics for check 8: card alpha and state, the boxes under the point, the click and select events, and the
    scene's own `hitAt`.
- **Diagnostics added to the scene:** `debugHitAt`, and alpha, P16 transition state and shown alpha per node in
  `debugGeometry`.

## Not run (budget or limits), and carried over

- **Hono:** all of §3 of the brief, frame sequences and screenshots (`Desktop\Cogic-Semantic-Zoom\P17-G1\` empty),
  badge scaling at four zooms, render containment with tall class cards, Reduce Motion, and the label-reuse
  measurement.
- Still open: Hono's long moves; edges crossing unrelated cards; the React Flow fallback showing 0 nodes after a forced
  context loss (P17-G.2); the CSP check; the 650-node fixture; the 2 VS Code-hosted unit files; cumulative
  regressions.

---

# P17-F.1 — Motion stabilization & visual geometry (handoff)

Branch `feat/p17f1-motion-stabilization` from P17-F `9addbce` (stacked on PR #74 → … → #67). Draft; do not merge.
Earlier PRs were not modified. No new features; Semantic Zoom and Edge Focus stay off by default, and transitions
still run only when one of them is on. Raw data: `C:\dev\p13\p17-data\p17f1-*`.

## 1. P0 — the WebGL fallback during an Auto wheel level change

- **Cause found by code analysis:** after a zoom change settles, `syncAtlasResolution` may move node textures to a new
  atlas and destroy the old one one frame later (`retireAtlas`).
  - Live displays are re-pointed: their `texKey` is cleared, and they are repainted when visible.
  - The ghosts of a running transition (fading-out elements) are not in `this.displays`. Their sprites kept the old
    atlas texture, so the next frame drew a destroyed texture. That threw inside `drawFrame`, the scene reported it
    through `onError`, and CanvasPane fell back to React Flow.
  - The View-button check (zoom unchanged, so no atlas change) passed in P17-F; the wheel check (zoom changes) failed.
    This fits that history.
- **Fix:**
  - ghosts take part in atlas swaps and texture invalidation;
  - they are culled and textured from the current atlas, like live displays (`scene.ts`).

  The fallback itself is unchanged, and no exception is swallowed.
- **Diagnostics added:** the fallback event now records the error stack, the scene's context-loss count and the
  transition state. `MODE=motion` saves it with page errors, and `MOTION_ONLY=<n>` runs a focused reproduction.
- **Not memory as a conclusion:** the fix addresses a definite stale-resource path. Whether it was the only one is
  settled by the VS Code result in §6.

## 2. P1 — semantic edge anchors (WebGL; `src/shared/edgeAnchors.ts`)

- **Found:** the module-code handles (`out-module`, for relations of a file's top-level code) were still placed for
  the old centred header: top centre, 28 px down. Since P17-C's left-aligned file headers, such relations started at
  the top centre of the file group, near or through the title.
- **Now:**
  - module code starts at the **file header** as drawn: control relations at the header box's right edge (vertical
    middle), dataflow just below the header;
  - a file or folder group's own relations (collapsed groups, i.e. the drawn representative) meet its **side border at
    the header row**;
  - a **class card's own relations** meet its header area. The card's control points are drawn there too, so the
    visible dot and the edge end agree;
  - **member rows and function cards are unchanged.**

  Source and target follow the same rules. Relation kind, direction and owner are unchanged. Edges follow the anchors
  during transitions, because they are computed from the displayed boxes every frame.
- React Flow (legacy) keeps its own handles.

## 3. P1 — edge badges in world space

- **Found:** aggregate badges used `screenScale`. Their world scale was `max(1, 1/zoom)`, so on screen they never got
  smaller than at 100 %; at 25 % a badge was 4× larger relative to the nodes.
- **Now:** badges are world-space like nodes and edge labels (`labelWorldScale`). Text, padding, border and radius
  scale together, with no screen-size floor. The same rect drives placement, hit testing, declutter and the keyboard
  control. Export draws at zoom 1, where nothing changes. The meaning of counts and "N in focus" is unchanged.

## 4. P0 — group containment

- **Reproduced in the layout, not a visual effect:** when a file's symbols call each other, the flow layout
  (`layoutChildrenByFlow`) centred cards with a fixed 210 × 72 box. A taller class card was pushed down by about half
  its height minus 20 px; from about 104 px tall it overflowed the bottom of its file group. P17-C's geometry contract
  had only met files without internal calls, so it never saw this case.
- **Fix:** the layout centres with each card's real size: class height from the size spec, card width cap, plain-card
  height (`PLAIN_CARD_HEIGHT`). Content then fits the group by construction. A unit test keeps the old overflow as a
  regression guard. The parent groups grow with it (unchanged packing).
- **In-between frames:**
  - entering elements fade in late and exiting ones early (the edge phases);
  - in any frame where an entering or exiting element is not inside its remaining ancestor's displayed box, it is not
    shown (`frameAlpha`);
  - so a growing group is never overtaken by its new children, and a shrinking one never leaves children outside.

  This is a per-frame box check, not a layout pass.

## 5. Animation cost

- Label sprites are now reused per edge and texture key (`rebuildLabels`). Before, a transition frame destroyed and
  recreated every label sprite. Textures were already cached by key, so no text is repainted for a move.
- The scene now measures each transition frame's work: edge re-route plus label placement (`transitions.rebuildMs`,
  `rebuildMaxMs`) and the step itself (`stepMs`). The results are in §6.
- **Long moves** (Hono `context.ts`, up to 13,000 px):
  - The anchor keeps the toggled group in place.
  - Far elements cross the whole view within 220 ms or never enter it: fast, not smooth.
  - Off-screen elements cost only box math (culled when drawn); their edges are re-routed every frame while their ends
    move.
  - No change was made here, and none is claimed.
- **No router was added:** the semantic anchors change where edges start and end; card crossings were not re-counted
  in this step.

## 6. Verification

| item | result |
|---|---|
| build (`build:all`) / lint (`lint:all`) | exit 0 / 0 |
| unit, the 31 node-runnable files | **293 passing**; 10 new, listed below |
| **real VS Code (`MODE=motion` on the small fixture, then Hono with frame sequences)** | **not run.** Each was skipped by the memory gate: free memory stayed at 1,426–1,795 MiB through the 3-minute wait, with one retry each, inside the 30-minute final budget (20:42–20:54). The investigation run before the fixes was stopped by the 500 MiB guard at launch. |
| P0 fix confirmed in WebGL | **no** |
| anchors, badge scaling and render containment in WebGL (`MODE=motion` checks 10–12) | written, **not run** |
| frame times, long tasks, rebuild cost per transition frame, atlas paints | **not measured** |
| screenshots and frame sequences (`Desktop\Cogic-Semantic-Zoom\P17-F1\`) | **not taken** |

The 10 new unit tests cover:
- file-header module anchors that never cross the title;
- group header-row anchors;
- the class header span;
- badge/node ratio unchanged at 25–100 % (and the old 4× at 25 %);
- flow-layout cards inside their group, with the old overflow kept as a regression guard;
- nested folder and file containment in four states;
- growing and shrinking groups never showing a child outside them in any in-between frame;
- rapid retargets ending exactly on the newest target.

## 7. Status

- **Release blocker (P0) kept.** The WebGL fallback has an identified cause and a fix, but neither is confirmed in VS
  Code. Run first in P17-G:
  - `MODE=motion` on the small fixture (checks 1–12); on a failure it records the fallback stack and context-loss
    count;
  - then Hono with `MOTION_DEST`, for the frame sequences and the performance figures.
- P0 containment: fixed in the layout and unit-tested; not yet checked on the drawn WebGL scene (check 12).
- Not done and not claimed: smoothing very long moves; a card-avoiding router; counting card crossings after the
  anchor change.
- Carried over to P17-G as before: P17-F's other checks, P17-E/D/D.1 items, P17-C.1's React Flow fallback defect, the
  CSP check, the 650-node fixture and full regressions.

---

# P17-F — Unified transition engine (handoff)

Branch `feat/p17f-transition-engine` from P17-E `9c9f7e8` (stacked on PR #73 → … → #67). Draft; do not merge.
Earlier PRs were not modified. WebGL only. Raw data: `C:\dev\p13\p17-data\p17f-*`.

> **Open defect, not resolved:** in the only real VS Code run that got far, WebGL fell back to React Flow during the
> Auto wheel check (check 2). The reason was not captured, and the instrumented rerun was stopped by the memory
> guard. Until this is understood, **transitions run only when Semantic Zoom or Edge Focus is enabled** (both hidden
> flags, off by default). Default WebGL users see no change from P17-E.

## 1. Design

- **One engine, one clock, inside the WebGL scene's existing frame loop** (`scene.ts`: `trans`, `stepTransition`); no
  second animation loop. The scene keeps the **target** (the laid-out vnodes it was given) and writes the
  **displayed** values into the vnodes every frame. Culling, hit testing, keyboard controls, edge endpoints, labels
  and badges therefore always use what is on screen. The last frame writes the target exactly.
- **Interpolated:** node position, size and opacity; group bounds; edge endpoints (routes follow the displayed
  nodes); edge opacity; the camera correction; Focus dimming.
  - A group body is redrawn at its displayed size; its header is a separate texture, so text never stretches.
  - Code cards move as textures; no texture is repainted for motion.
- **Plan of a change** (`src/shared/transitionMath.ts`, pure, unit-tested), keyed by stable node and group IDs, so
  unrelated elements are never morphed:
  - persisting elements move from where they are displayed to the target;
  - entering elements appear in place, carried by their nearest ancestor already on screen, fading in;
  - exiting elements become ghosts that leave with their nearest remaining ancestor, fading out. Ghosts have no hit
    target, label or keyboard control.
- **Edges:** leaving edges fade out in the first 45 % of the transition and arriving ones fade in over the last 55 %.
  An analyzed relation and the aggregate that takes it over are therefore never drawn at the same time. Persisting
  edges stay and follow their ends. A leaving edge loses its label, badge, hit target and keyboard control at once.
- **Interruptible:** a new target mid-transition starts from the displayed state (ghosts included); nothing snaps to
  the old start or end.
  - There are no completion callbacks; each frame derives from the current clock, so a stale transition cannot
    overwrite a newer one. P17-E's layout revisions still guard the anchor.
  - Input is never blocked. A wheel or pan cancels only the camera part; nodes finish moving.
- **Camera:** a layout's camera correction runs on the transition's own clock and curve (`setViewport(..., {
  withTransition })`). Node and camera are linear in the same eased parameter, so the anchor stays exactly in place in
  every frame (unit-tested).
- **Anchor policy (P17-E adjusted):**
  - a group the user toggled keeps its place;
  - an Auto level change caused by the wheel keeps **the point under the cursor**. The point is mapped through the
    same element (exact), its representative (approximate), or an enclosing group (approximate); the kind is
    recorded as `cursorVia`, and without a match it falls back to the viewport anchor;
  - a View-button level change keeps the selection's representative;
  - Focus Selection is an explicit camera move, so no correction applies;
  - otherwise the selection, then the viewport centre.
- **Timing** (`TRANSITION_MS`), initial values within the proposed ranges, with no distance boost:
  - Edge Focus fade: 160 ms;
  - group expand / collapse: 220 ms;
  - level change: 240 ms;
  - curve: ease-out cubic (no overshoot or bounce).

  Reasoning: a fade below ~200 ms does not read as a delay after a click; movement needs enough time to follow a
  neighbour; a level change touches the most elements. Not yet tuned by eye on real hardware.
- **Exceptions:**
  - Reduced motion (`prefers-reduced-motion`): duration 0.
  - A new graph, a trace, export and React Flow change at once.
  - Export first settles any running transition and camera move, so it never captures an in-between frame.
  - Destroying the scene (fallback, context loss) drops ghosts and the clock.
- **Not done** (recorded): the very long moves of P17-E (up to 13,000 px when Hono's `context.ts` opens) use the same
  short duration, which is fast rather than smooth. Off-screen elements are still interpolated, which is cheap: math
  per box, culled when drawn. Edges are re-routed every frame while their ends move.
- `__cogicMotionScale` is a recording aid for harness frame sequences (slower clock). It is not a product setting.

## 2. Verification

| item | result |
|---|---|
| build / lint | exit 0 / 0 |
| unit, the 30 node-runnable files | **283 passing**; 11 new for transitions, listed below |
| real VS Code `MODE=motion`, small fixture (`p17f-motion-small2`) | setup and **check 1 pass**, then **WebGL fell back during check 2** (see the defect above); checks 2–9 and performance did not run on WebGL |
| real VS Code, small fixture rerun with diagnostics (`p17f-motion-small3`) | stopped by the 500 MiB memory guard at launch; not retried (one environment retry allowed) |
| real VS Code, Hono; frame sequences; performance | **not run**: memory stayed at 1.6–1.8 GB, and the 30-min budget plus the retry limit were reached |
| 650-node fixture, full regressions | P17-G |

The 11 new transition tests cover:
- exact start and end, with no overshoot;
- durations and reduced motion;
- entering, persisting and exiting, with children riding their group;
- retargeting from the displayed state;
- fading back from the current opacity;
- edge fade phases never overlapping;
- the camera keeping the anchor fixed in every frame;
- stale revisions;
- cursor mapping: same element, representative, ancestor, none.

What check 1 established on the small fixture (real WebGL, View buttons Folder → File → Symbol → Detail → Symbol):
- every level change animated;
- the final drawn boxes equal the layout target (**0 px**);
- the selection anchor's screen error was **0 px**;
- the transition started 37–45 ms after the click (React commit plus scene).

Plans ranged from 1 to 6 nodes, with 6 edges leaving at Folder and 6 arriving back at Symbol.

## 3. Open items (P17-G)

- **The WebGL fallback during an Auto wheel level change with transitions.** Reproduce with `MODE=motion` (the
  harness now records the `canvas.webgl.fallback` reason and page errors), find the cause, fix it, then remove the
  flag restriction above. Candidates:
  - a code fault in the transition step during rapid wheel input;
  - GPU memory pressure: the host had about 1.7 GB free, and edge meshes and labels are rebuilt every transition
    frame.
- Not yet run in VS Code:
  - the cursor anchor (and its approximate cases), group transitions, the focus fades, rapid input, pan and select
    during a transition, hit testing afterwards, export and trace during a transition;
  - Hono and its frame sequences (`Desktop\Cogic-Semantic-Zoom\P17-F\` is empty);
  - frame-time and memory measurements;
  - the `MODE=motion` checks after check 1, written but not run past it.
- Per-frame edge and label rebuilding during a transition is a performance risk to measure (frame times and long
  tasks with and without transitions).

---

# P17-E — Focus-preserving layout (handoff)

Branch `feat/p17e-incremental-layout` from P17-D.1 `46e33bc` (stacked on PR #72 → … → #67). Draft; do not merge.
Earlier PRs were not modified. WebGL-first; no new React Flow features. Raw data: `C:\dev\p13\p17-data\p17e-*`.

## 0. P17-D.1 decisions applied

- Edge Focus is behind its own hidden flag `cogic.experimental.edgeFocus`, off by default and independent of Semantic
  Zoom. It is plumbed like the Semantic Zoom flag; while off, clicks, Esc and the Inspector toggles do nothing to the
  focus. The harness turns it on for `MODE=focus` and `MODE=layout` (or `EDGE_FOCUS=1`).
- Kept: Ctrl/Cmd-click (multi-selection and focus), the 1-hop Focus button.
- **Fixed:** the webview's message filter (`lib/vscode.ts`) did not accept the new `edgeFocus` message.
- **P17-D.1 smoke test** (small fixture, real VS Code, flag on), first run of `MODE=focus`:
  - The harness itself needed fixes:
    - edge members were read wrongly;
    - the Inspector was hidden;
    - card positions were stale after the camera moved;
    - keyboard edge controls are only listed once the layer is focused.
  - Run 4 passed 11 of 13. Passing were:
    - node click, replace and Ctrl union;
    - Inspector node and relation focus, with selection, Inspector and camera kept;
    - pan;
    - all four levels;
    - search;
    - trace pause and restore;
    - Clear, empty-canvas click and Esc;
    - the performance sample.
  - Open after run 4:
    - Focus-bar removal of a chip hidden behind `+N`: a harness fix, re-run in §5.
    - A second Ctrl-click on the same card did not remove it. Not reproduced or explained yet; re-run in §5.

## 1. Layout model

- **Analysis of the existing system:** CanvasPane already built positions from the graph state alone:
  - code cards by a flow layout inside each file;
  - files and sub-folders packed row by row inside each folder, sorted by path;
  - folders packed row by row on the canvas.

  It does not depend on history, so it cannot drift. P17-B then pinned the File level (Overview) to the Symbol
  positions (`anchorToLayout`), which left the empty space.
- **Moved, unchanged:** this geometry now lives in `src/shared/canvasLayout.ts` (`computeCanvasLayout`,
  `layoutChildrenByFlow`, `canvasLayoutBoxes`), so it can be tested and reused. CanvasPane only adds node data and
  states. The arithmetic and constants are the same (`CANVAS_LAYOUT`).
- **Canonical layout per state:** every combination of user group state, level collapse and groups opened within a
  level has one layout.
  - The File and Folder levels now use their own layout: their collapsed groups are packed, and hidden symbols keep
    no space. `anchorToLayout` stays in the shared module but the canvas no longer uses it.
  - Symbol and Detail use the user's state, unchanged.
  - Auto and Manual use the same layout.
- **Incremental by construction:** the packing preserves order.
  - A group that grows or shrinks moves only what follows it in its row and the rows below it, inside its own
    ancestors. Everything placed before it keeps its exact position, and sibling order never changes (unit-tested).
  - Recomputing the canonical layout of the new state (one pass, ~0.1–0.3 ms node pass on Hono in P17-D) was chosen
    over mutating the previous positions. Mutating would accumulate moves (drift); a pure function returns exactly
    the same positions for the same state.
- **Focus anchor:** the camera, never the nodes, keeps the user's place (`src/shared/layoutTransition.ts`). After a
  layout change, the camera is shifted so the anchor's world point stays at the same screen point (zoom unchanged).
  Priority:
  1. the group the user just toggled (header corner);
  2. the primary selection's drawn representative, which may be a different box before and after a level change;
  3. the persisting box nearest the viewport centre.

  No Fit View is used.
  - Skipped while a programmatic camera move runs (Focus Selection, the Auto drill-down follow), on a graph change
    (the existing fit applies), during a trace, and on React Flow.
  - On WebGL a normal group toggle now keeps the group in place instead of following it with the camera. The Auto
    drill-down still follows, because that move is what leaves the level.
- **Geometry:**
  - The P17-C size spec and the geometry contract are unchanged (same builder).
  - Overlap checks use the laid-out boxes: class cards at their spec height; plain cards 260 × 96, an upper bound of
    the drawn card inside its 340 × 190 cell.
  - A box never collides with its own ancestors.
- **Edges:** routing is unchanged (no new router).
  - New measurements: endpoints within 14 px of their nodes, and edges crossing an unrelated card (sampled WebGL
    routes; group areas are not counted).
  - Explicit-edge emphasis (P17-D.1) now keeps each relation kind's colour, dash and arrow, and differs by width only.
    Blue had made explicit control edges look like dataflow.
- **Focus independence:** the layout has no focus input. Focus changes never change positions (unit-tested and
  checked in VS Code), and hidden edges stay in the relation data.
- **P17-F transition contract:** recorded per layout change (`lastLayoutTransitionRef`; diagnostics `layout.last`):
  - revision;
  - previous and target boxes (position and size) per stable ID;
  - entering, persisting and exiting IDs, moved IDs and shift statistics;
  - the anchor;
  - camera before and after;
  - previous and next visible edges with their endpoint IDs.

  Layout is computed once per state, not per frame. `createLayoutRevisions` lets only the newest result apply, and a
  newer toggle replaces a pending anchor.

## 2. Verification

| item | result |
|---|---|
| build (`build:all`) / lint (`lint:all`) | exit 0 / 0 |
| unit, the 29 node-runnable files | **272 passing**. See the list below. |
| unit, the 2 VS Code-hosted files | not run (they need a VS Code test instance; deferred, as in P17-D) |
| real VS Code, `MODE=focus`, small fixture (`p17e-final2-focus-small`) | **13/13**: P17-D.1 is now verified on the small fixture |
| real VS Code, `MODE=layout`, Hono depth 2 (`p17e-final3-layout-hono`) | **8/8**, no check skipped |
| real VS Code, `MODE=layout`, small fixture (`p17e-final3-layout-small`) | **8/8**, no check skipped |
| Edge Focus on Hono, 650-node fixture, full regressions | not run (P17-G) |

The 13 new unit tests cover:
- deterministic and input-order independent layout;
- Folder and File reclaiming space;
- expand and collapse with nested boundaries and no overlap;
- what comes before a change not moving;
- sibling order;
- no drift over toggle and level sequences;
- manual collapse with relations unchanged;
- no focus input;
- anchor priority;
- the camera keeping the anchor's screen point;
- the transition sets;
- stale revisions;
- card crossings.

The final E2E stayed within its limits: about 13 of the 30 minutes, no memory stop, one rerun after harness fixes.

`MODE=layout` checks on the real WebGL scene:
1. **Levels** Folder → File → Symbol → Detail → Symbol: own layout; the selection anchor's screen error is **0 px** at
   every change; edges end on their nodes; no layout overlap or containment problem.
2. **Expand / collapse:** Hono's `context.ts` and the small fixture's `server.js`. Toggled group screen error
   **0 px**; room is made and reclaimed (Hono bounding box 6.0 M → 37.4 M → 6.0 M px²).
3. **Nested folder** collapse and expand: boundaries hold, and the layout is restored exactly.
4. **Manual collapse** is kept at every level.
5. **Drift:** 10 Folder↔Symbol round trips plus 10 toggles give identical positions and **0 px** selection drift.
   Every change in the history is anchored and corrected.
6. **No layout change** from pan, in-level zoom or Edge Focus (layout revision unchanged).
7. **Edge paths:** every endpoint on its node; card crossings are measured below.

Harness fixes made during the final verification:
- The anchor error first compared a group header with a card corner.
- The toggle check treated the intended user-state change as a regression.
- Checks 2 and 3 first passed by skipping. They were made to run, and the rerun is the one recorded here.
- The P17-D.1 smoke failure "a second Ctrl-click does not remove the node" was the harness's own keyboard-layer
  read. The focused invisible control sat over the card and took the click: no click event reached the canvas.
  Without that read it passes (13/13).

## 3. Measurements (one run each; records, not claims)

| graph | level | layout boxes | bounding box (P17-E) | P17-D (pinned to Symbol) |
|---|---|---|---|---|
| Hono, default state | Folder | 10 | 2438 × 842 = **2.05 M px²** | 6.02 M (Symbol's box) |
| Hono, default state | File | 11 | 2438 × 1000 = **2.44 M px²** | 6.02 M |
| Hono, default state | Symbol / Detail | 20 | 2438 × 2470 = 6.02 M px² | 6.02 M |
| small | Folder / File / Symbol | 1 / 2 / 6 | 0.06 / 0.14 / 0.79 M px² | 0.79 M |

- **Layout computation per change** (transition, anchor, camera): 0.1–0.4 ms. The node pass itself is the existing
  builder.
- **Request to stable:** about 1.2 s measured by the harness, which includes its own 450 ms wait and settle loop, so
  it is an upper bound and not the product latency.
- **Affected boxes:**
  - A level change moves 4–5 persisting boxes on Hono.
  - Expanding `context.ts` moves 19 of 20 persisting boxes (maxShift 13,222 px; its class card is very tall), adds
    29 boxes and removes 0. Collapsing reverses it.
  - In a nested collapse, what lies before the change does not move (unit-tested).
- **Overlaps and containment problems:** 0 in every state checked.
- **Edges crossing an unrelated card** (sampled routes, group areas excluded):
  - Hono at Symbol, Fit: 20–21 of 56 drawn edges cross a card, 29–31 crossings.
  - With `context.ts` open: 33 crossings.
  - Folder and File levels: 0.
  - Small fixture: 3 of 12.

  Routing was not changed: no router was built. A route that avoids cards (around the card rows, or orthogonal
  routing with obstacle checks) is a separate candidate. Crossing a group's area is normal and is not counted.
- **Edge Focus click:** one `setData` per focus change (2 for focus on and off), no layout revision.

## 4. Screenshots

`C:\Users\SCH\Desktop\Cogic-Semantic-Zoom\P17-E\hono\` (Hono, dark):
- `P17E-folder-level`, `P17E-file-level`: own layout, camera on the selection;
- `P17E-group-before`, `P17E-group-after`: expanding `context.ts`, which keeps its place;
- `P17E-nested-collapsed`: `src/helper` collapsed;
- `P17E-edge-paths-symbol`: Symbol at Fit, the crossings above.

The "before" pictures of the levels are P17-D's (`...\P17-D\hono\P17D-dark-1-folder`, `-2-file`: the groups as a
small cluster in the Symbol layout's space). There is no side-by-side with the same camera and no light theme set.

## 5. Open items

- **Edges cross unrelated cards** (about 21 of 56 at Symbol on Hono). Not addressed; router candidate recorded above.
- **Large shifts on very tall groups:** expanding `context.ts` pushes everything below it by up to 13,000 px. The
  anchor keeps the user's place, but the rest of the graph moves far. A shorter class card (member paging) or packing
  tall files into their own column would help. Not done.
- **Camera correction:**
  - Not applied on React Flow (no new React Flow features), on a graph change (Fit applies), during a trace, or during
    a programmatic camera move.
  - In Auto mode the selection anchor wins over the point under the cursor at a wheel-driven level change, as
    specified. Whether the cursor point should win for wheel zoom is a UX question.
- **Keyboard layer:** after a keyboard-layer control has been focused, its invisible button can take a later mouse
  click on the card under it (seen in the harness). This is existing P16 behaviour, recorded here; not changed.
- The P17-B `hsz` check "group anchors do not move between Structure and Overview" no longer applies: File and Folder
  have their own layout now. `hsz` was not re-run.
- Not run: Edge Focus on Hono, the VS Code-hosted unit files, the 650-node fixture and full regressions (P17-G). Also
  still open for P17-G: P17-C.1's React Flow fallback defect and the CSP check, and P17-D's open items.

---

# P17-D.1 — Edge Focus & Inspector multi-focus (handoff)

Branch `feat/p17d1-edge-focus` from P17-D `64d73dd` (stacked on PR #71 → #70 → … → #67). Draft; do not merge.
Earlier PRs were not modified. WebGL only; the P17-C.1 design, the P17-D levels and the Folder-level policy are
unchanged. Semantic Zoom stays off by default. Raw data: `C:\dev\p13\p17-data\p17d1-*`.

## 1. Behaviour

- **No focus:** every relation that passes the Filters is drawn (as before).
- **Click a node:** only its direct incoming and outgoing relations are drawn. Unrelated nodes stay, dimmed to 50 %
  (Focus mode's context is 25 %), so their names stay readable. Nothing moves or resizes.
- **Click another node:** replaces the focus. **Click empty canvas** (not a pan; WebGL suppresses the click after a
  drag) or **Esc** clears it. Hover never changes it.
- **Ctrl/Cmd-click:** adds the node to the focus, or removes it; the union of the focused nodes' relations is drawn,
  each once.
  - *Existing contract:* Ctrl/Cmd-click already toggled the multi-selection (`selectedNodeIds`). That is kept: it
    still toggles the selection and now also toggles the focus. A plain click replaces both. The focus is still
    separate state: the Inspector and the Focus bar change only the focus.
- **Group header click:** selects and toggles the group as before. The group becomes the focus (relations with an
  end inside it).
- **Inspector → "How This Node Is Connected":** each relation card keeps its name button (navigation: select and
  move, unchanged) and gains two toggles:
  - **Crosshair** adds or removes the other node from the focus;
  - **Spline** focuses the relation itself.

  Both show their state (`aria-pressed`, accent ring). Neither changes the selection, the Inspector content or the
  camera.
- **Explicitly focused relations:** drawn stronger (2.6 px in `#38bdf8`, the colour of an explicitly highlighted
  flow; dataflow 3.4 px), and both ends get the connected ring. Removing one only drops the explicit mark: the
  relation stays drawn while a focused node holds it.
- **Focus bar** (bottom left, only on WebGL while a focus exists):
  - `Focus 2 nodes · 1 relation`, then up to 3 removable chips (relations with a Lucide Spline icon);
  - `+N` opens the rest in a bounded, scrollable list;
  - **Clear** (Esc as well), keyboard-accessible with labels and tooltips;
  - while paused it says so.

## 2. State and data

| state | where |
|---|---|
| primary selection / multi-selection | App (unchanged) |
| focused node / group IDs, focused relation IDs | App `edgeFocus` (`src/shared/edgeFocus.ts`) |
| focus scope (relations to draw, nodes kept bright, explicit ends) | `computeFocusScope` over the **filtered** graph |
| projected focus representatives | `resolveVisibleNodeId` of each focused ID (the level's own mapping) |
| effective visible edges | `visibleDrawnEdges(projection.drawn, scope)` |

- The analyzed graph, the relation data, the Filters and the Semantic Projection are not changed. A relation the
  Filters removed is never brought back.
- IDs missing after a new analysis are pruned (not during a trace, whose graph is temporary).
- At every level the **original IDs** are kept.
  - A hidden focused symbol is drawn through its representative.
  - Only drawn edges with at least one **focused member** relation are kept. A group's other relations are not
    shown just because it holds a focused symbol.
  - An aggregate's badge keeps its total (`×31`) and adds `· N in focus`, so focused / total is explicit. The
    partition contract is unchanged.
- **P17-F:** the previous and next visible edge sets of the last change are kept (`diffVisibleEdges`); focus sets
  and per-node states are explicit inputs. Nothing animates.

## 3. Rendering

A focus change is presentation only:
- no analysis, no layout pass and no Semantic Projection pass (the projection's memo does not depend on the focus);
- the scope is one pass over the filtered relations.

The hidden edges are left out of the edge list the scene receives. They therefore have no geometry, arrowhead,
label, aggregate badge, hit target, hover, tooltip or keyboard control.

The WebGL scene gets one `setData`:
- Node displays are rebuilt only where their texture key changed. Dimming is alpha only; an explicit end's ring and a
  class card's dimmed rows repaint those cards.
- Edges reuse their tessellated routes; the mesh is updated.

The paths shared with React Flow (node classes, edge list) apply Edge Focus only when WebGL draws. On React Flow
(setting or fallback) the focus is kept but not applied, and the Inspector toggles are hidden. Trace, runtime debug,
an explicit flow highlight and export pause it, as they pause Focus mode, and it returns afterwards. The JPG/SVG
export contract (the full graph) is therefore unchanged.

## 4. Verification

| item | result |
|---|---|
| build (`build:all`) / lint (`lint:all`) | exit 0 / 0 |
| unit, the 28 node-runnable files | **259 passing**, of which 14 are new for edge focus. See below. |
| unit, the 2 VS Code-hosted files | not run (memory, as in P17-D) |
| **real VS Code, WebGL: small fixture and Hono (`MODE=focus`)** | **not verified.** One attempt was stopped by the 500 MiB guard at launch (free fell to 498 MiB). A bounded retry waited 10 minutes per fixture for 2,100 MiB free; free memory stayed at 917–1,301 MiB (the user's other applications), so both runs were skipped. |
| 650-node fixture | not run (memory) |
| screenshots (`Desktop\Cogic-Semantic-Zoom\P17-D1\`) | **not taken**: they come from the same runs |
| performance (scope time, request to stable frame, rebuilds, atlas, memory over 20 changes) | **not measured**: same runs |

The 14 new unit tests cover:
- single focus;
- replace, add and remove;
- the multi-focus union with no duplicates;
- explicit relations, their ends, and removal without hiding;
- incoming and outgoing directions;
- Filters, never restoring a filtered relation;
- separation from the selection;
- clearing;
- file and folder group focus;
- the File and Folder levels: only aggregates with a focused member, focused ≤ total, partition unchanged;
- focus IDs surviving level changes, so Symbol is restored exactly;
- a focused class member showing only its own relations;
- pruning missing IDs;
- the visible-edge diff.

`MODE=focus` (in `e2e/webgl-compare/run.mjs`) **has been written but never executed**, so it may need fixes on its
first run. It covers the ten required scenarios against an independent relation list from the snapshot:
1. node click;
2. replace;
3. Ctrl-click union plus multi-selection;
4. Inspector node: selection, Inspector and camera kept;
5. Inspector relation: explicit, ends emphasised;
6. removal from the Focus bar;
7. pan keeps the focus with no rebuild;
8. Folder, File, Detail and Symbol with focus, Symbol exact after the round trip;
9. search independent of focus;
10. trace pauses and restores.

It also covers clearing (Clear, empty canvas and Esc) and performance over 20 focus changes. For each state it checks
that WebGL holds exactly the visible edges and that its edge hit targets match them. It records `focusChanges` and
`edgeFocus` diagnostics and writes the seven screenshots. To run it:
`MODE=focus RENDERER=webgl WORKSPACE=<hono> FILE=src/helper/cookie/index.ts DEPTH=2 FOCUS_DEST=<P17-D1\hono>`.

## 5. Open items

- **All real-VS-Code verification, the screenshots and the performance figures for P17-D.1 are outstanding** (memory
  on this host). They are the first thing to run in P17-G or when memory allows. Nothing measured is claimed:
  whether hiding edges reduces draw calls or GPU cost is unknown.
- Behaviour change to review:
  - Edge Focus is on by default for WebGL (not behind the Semantic Zoom flag), as requested for normal exploration.
  - Clicking a node now hides the other relations.
  - Ctrl/Cmd-click now toggles both the multi-selection and the focus.
- The existing **Focus mode** button (1-hop dimming) is kept. While Edge Focus has a scope it replaces Focus mode's
  neighbourhood; without one, Focus mode works as before.
- A group header click toggles the group and makes it the focus (existing coupling of header select and toggle).
- Inspector relation cards list at most 8 relations (existing limit); the focus toggles live on those cards.
- Carried over: P17-D's open items and P17-C.1's fallback defect and CSP check (P17-G).

---

# P17-D — Four-level Semantic Zoom & manual View control (handoff)

Branch `feat/p17d-four-level-semantic-zoom` from P17-C.1 `1c820da` (stacked on PR #70 → #69 → #68 → #67). Draft; do
not merge. Earlier PRs were not modified. WebGL is the primary renderer; the P17-C.1 design and Lucide 18 px icons are
unchanged. **Semantic Zoom stays off by default** (`cogic.experimental.semanticZoom`); with it off nothing in this
section is visible (no View control, existing representation). Raw data: `C:\dev\p13\p17-data\p17d-*`.

## 1. Levels

| Level | Draws | P17-B name |
|---|---|---|
| Folder | each **leaf folder** as one collapsed group; a folder with sub-folders stays open as their container and the files directly in it are file groups; relations aggregated between them | new |
| File | each file as its collapsed file group, relations aggregated between files | Overview |
| Symbol | the analyzed symbols in the user's group state (class cards with method rows, every existing kind) | Structure |
| Detail | Symbol plus each function's / method's signature from the analysis (Inspector format) | Detail |

Folder-level rules (`src/shared/semanticProjection.ts`):
- `folderTree` is the folder-group tree the layout already builds (each file's real folder chain under the workspace
  root). No path is invented: a folder exists only if a file of the graph lies in it or below it.
- Files directly in the workspace root belong to the root's own folder group (a real folder), collapsed like any leaf.
  Without a workspace root every folder is its own top-level group, as in the existing layout.
- A container folder's own files are drawn as file groups beside its collapsed sub-folders — not merged into a
  synthetic "own files" node, which would need a path that does not exist.
- External nodes keep the real declaration file the analyzer gives them (e.g. `node_modules/@types/...`) and are
  aggregated with that folder like any other file. No special node kinds exist in the projection.
- `levelGroupState(level, files, user, opened)` = the user's collapsed files/folders **plus** what the level collapses,
  never less. Symbol/Detail return the user's sets themselves. The user's state is never written.

The projection reuses P17-B unchanged: `projectEdges` / `projectNodes` / `aggregateEdges` / `anchorToLayout` (now
also keeps a level-collapsed folder at its own small size). No new relation kinds, no analysis change, G1.2 material
untouched.

## 2. Auto / Manual (`src/shared/semanticZoom.ts`)

- `SemanticLod = folder | file | symbol | detail`; `SemanticViewMode = auto | <level>`; one controller per canvas.
- **Auto:** `nextSemanticLod` walks three hysteresis boundaries; large jumps cross several levels at once.
- **Manual:** the chosen level is applied whatever the zoom. The Auto level is still tracked, so returning to Auto
  applies the level of the current zoom. Zooming in a manual level does not call any listener.
- Listeners hear only changes of the applied level; React state changes only then.

Thresholds (zoom; enter / exit), provisional:

| boundary | coarser at ≤ | finer at ≥ | basis |
|---|---|---|---|
| Folder ↔ File | 0.20 | 0.26 | **new.** Collapsed file card 320 px with 12 px name: 64 px / 2.4 px at 0.20, 83 px / 3.1 px at 0.26 — files can no longer be told apart by name. Hono depth 2 fits at ≈0.26 (File). |
| File ↔ Symbol | 0.40 | 0.50 | P17-A: 13 px card name 5.2 px at 0.40, 6.5 px at 0.50 |
| Symbol ↔ Detail | 1.40 | 1.60 | P17-A: 11 px signature line ≥ 15 px |

## 3. View control (`FiltersBar`)

`Filters: [chips…] | View: Auto | Folder | File | Symbol | Detail`
- Filters keep their multi-select chips; View is a single-choice radio group (arrow keys move the choice).
- Auto names the applied level (`Auto · File`), so the actual level is always visible.
- Quiet segmented style from theme variables (1 px ring, 11 % fg fill for the choice); no shadow, glow or colour fill.
- Wraps to a second line on a narrow webview (`flex-wrap`; one 40 px line otherwise).
- Hidden while Semantic Zoom is off.
- **WebGL only:** disabled (with the reason as tooltip) while React Flow draws — by setting or WebGL fallback — and
  during trace, runtime debugging and export. The mode is kept, not reset. Because the projection is shared, a React
  Flow fallback shows the same level (no React Flow-specific code or design was added).

## 4. State kept apart

| state | where | changed by a level? |
|---|---|---|
| user's collapsed files / folders | `layoutState` (unchanged) | never |
| level-aggregated groups | `levelGroupState` (derived) | yes, derived only |
| groups opened within a manual level | `levelOpened` (projection state) | discarded on any level or mode change |
| selected analyzed node (+ Inspector) | App selection | never |
| drawn representative | `resolveVisibleNodeId` with the level's sets | follows the level |
| view mode / applied level | controller (`mode`, `applied`, `lod`) | — |

- A group the user collapsed is never drawn open by a level (`userCollapsedKept` in the diagnostics; unit-tested).
- **Auto**, activating a group the level collapsed: P17-B drill-down. The user's state is expanded only if the user had
  collapsed it, and the camera follows the group, which leaves the level. Folder groups at the Folder level now get the
  same treatment; before, a level-collapsed folder would have been collapsed in the user's state.
- **Manual**, activating a level-collapsed group opens it inside the level (the level is kept); activating it again
  closes it there. A user-collapsed group is also expanded in the user's state (explicit command).
- A hidden selection keeps its ID and Inspector; its representative is highlighted. New: a selected file or folder
  group inside a collapsed folder now highlights that folder (collapsed folders only; open folders unchanged).
- **Focus Selection:** Auto at File/Folder moves to the element's Symbol position at zoom 1.2, which brings Symbol back
  (P17-B). Manual keeps the level and centres the representative.
- Trace, runtime debug and export keep P17-B's suspend/restore (no level drawn while suspended).

Not built (later steps): Edge Focus / Inspector Multi-Focus (P17-D.1); relayout or space reclaim (P17-E); animation
(P17-F). The structure already separates what those need: real selection IDs vs drawn representatives, user state vs
projection state, and a current applied level vs a target level (the controller's `lod` / `applied`).

## 5. Verification

| item | result |
|---|---|
| build (`build:all`) / lint (`lint:all`) | exit 0 / 0 |
| unit, the 27 node-runnable files (`mocha --ui tdd out/test`) | **245 passing**. The level-policy and controller tests were rewritten for four levels plus Manual mode; 7 new Folder-level and anchoring projection tests. |
| unit, the 2 VS Code-hosted files (`extension`, `webviewBundle`) | **not run**: there was not enough free memory to launch a VS Code test instance |
| real VS Code, WebGL, small fixture `p17d-small-4` (`MODE=sz4`) | **10/10** |
| real VS Code, WebGL, Hono depth 2 `p17d-hono-3` (`MODE=sz4`, `context.ts` opened, `src/helper` collapsed by the user) | **all 10 functional checks pass**; screenshot scenes 7/10 (below) |
| 650-node fixture | **not verified**: skipped twice by the memory gate (free memory stayed at 907–1,606 MiB, below the 2,100 MiB launch gate) |

`MODE=sz4` checks, each on the real projection snapshot and the WebGL scene:
- View control shown; Auto names the applied level.
- Auto through Folder → File → Symbol → Detail and back. Symbol is exact after the round trip; Detail shows the
  Inspector signature.
- Hysteresis: small wheel steps across the Folder/File and File/Symbol bands. Every step equals the shared policy;
  2 changes per pass.
- Same level: pan and zoom cause 0 projection passes, 0 `setData`, 0 node rebuilds and 0 React renders.
- Manual: each level is kept through 18 wheel steps across every boundary (0 rebuilds); Auto then applies the level
  of the zoom.
- Manual File: a file opens and closes within the level, the user state is untouched, and the opened state is
  discarded on a level change.
- Focus Selection: Manual keeps the level and frames the representative; Auto from Folder returns to Symbol.
- React Flow: the View control is disabled and the mode is kept.
- Memory over 10 manual level cycles.

Every state also checks:
- relation partition and aggregate kinds;
- drawn members + internal + excluded = analyzed relations;
- WebGL scene node IDs = display graph;
- user-collapsed groups drawn collapsed;
- selection ID and Inspector unchanged;
- no analysis requests.

Found and fixed during verification:
- groups opened within a manual level came back after leaving and re-entering the level;
- a selected file group inside a collapsed folder was not highlighted on that folder.

`MODE=hsz` (P17-B) was updated to the new level names but **not re-run** (out of scope here).

## 6. Measurements (one run each; records, not performance claims)

| graph | level | display nodes / edges | aggregated edges | internal | drawn relations / analyzed | draw calls | edge mesh |
|---|---|---|---|---|---|---|---|
| small | Folder | 1 / 0 | 0 | 12 | 0 / 12 | – | – |
| small | File | 2 / 0 | 0 | 12 | 0 / 12 | – | – |
| small | Symbol / Detail | 6 / 12 | 0 | 0 | 12 / 12 | – | – |
| Hono | Folder | 9 / 20 | 14 | 159 | 118 / 277 | 6 | 110 KB |
| Hono | File | 9 / 20 | 14 | 159 | 118 / 277 | 6 | 110 KB |
| Hono | Symbol / Detail | 38 / 145 | 21 | 53 | 214 / 277 | 10 / 9 | 784 KB |

The remaining relations of each row are excluded by the existing drawing policy (with a reason); the counts add up in
every state.

- **Hono: Folder ≈ File.** In Hono's default state the leaf folders (`src/utils`, `@types/node`) are already
  collapsed, and in this run so was `src/helper`. Most files lie directly in `src`, a container, so the Folder level
  adds one collapsed folder (4 vs 3) and the counts are equal. The Folder level's main target is the 650 fixture's
  eight leaf folders, which was **not measured**.
- **Projection time per level change:** node pass 0.1–0.2 ms; edge projection 1.0–1.6 ms.
- **Level change to first stable frame** (two animation frames after the commit; Hono, 11 changes): 8.9–39.3 ms,
  mostly about 17 ms (one frame).
- **Scene rebuilds within a level:** 0, both Auto and Manual.
- **Repeated level changes** (Hono, 10 manual cycles of 4 levels, 61 s):
  - JS heap 17 → 22 MiB, renderer working set 607 → 592 MB, GPU process 146 → 128 MB;
  - atlas still 1 page / 4 MiB, 54 entries (no forced GC).
  - No growth beyond the atlas entries for the new level textures.
  - The 650-node round-trip question from P17-B stays open.

## 7. Screenshots

`C:\Users\SCH\Desktop\Cogic-Semantic-Zoom\P17-D\hono\` (from `p17d-hono-3`):
- `P17D-<theme>-1..4-<level>`: the four levels at one camera.
- `-5-auto-fit`: Auto at Fit.
- `-6-view-control`, `-7-view-control-narrow`: the View control, wide and narrow.
- `-9-symbol-close`, `-9-detail-close`: Symbol and Detail close up, signatures.

Gaps:
- The four-level set exists in **dark only**.
- It was taken at the Fit camera. With `context.ts` open, Hono's Fit hits the minimum zoom of 0.1, so the Folder and
  File groups are a small cluster and the cards are barely visible. The aggregated groups keep their Symbol positions,
  so this is expected until P17-E's relayout.
- A selection-centred camera was added to the harness. Its rerun, which would also give the light set and the
  **manual-collapse screenshots**, was stopped twice by the memory guard and then skipped by the memory gate.
- The manual-collapse preservation itself is verified (Hono functional checks, `userCollapsedKept` at every level).
- With this webview width (≈730 px) the View group already sits on its own line.

## 8. Open items

- **650-node fixture not verified**, so the Folder level on a deep, uniform graph is not measured. P17-B's 650
  round-trip memory question is still open.
- The VS Code-hosted unit files and the P17-B `hsz` suite were not re-run.
- Unchanged from P17-C.1, kept for P17-G:
  - the React Flow fallback shows 0 nodes after context loss at Overview (now File) in the complete hsz suite;
  - the CSP eval check.
- The aggregated groups keep their Symbol-layout positions, so on tall graphs the Folder and File levels leave
  large empty areas (P17-E).
- Hono gains little from the Folder level (most files lie directly in a container folder). Whether a container's own
  files should be grouped needs a design decision: a synthetic group would need a path that does not exist.
- The narrow-bar divider stays at the end of the Filters line when the View group wraps.

---

# P17-C.1 — Stitch-aligned design refinement (handoff)

Branch `feat/p17c1-stitch-design` from P17-C `534b18c` (stacked on PR #69). Draft; do not merge. PRs #67/#68/#69 were
not modified. Scope is design refinement of the WebGL renderer only; P17-C's renderer default, size spec, geometry and
performance work are kept. Semantic Zoom stays off by default. Raw data: `C:\dev\p13\p17-data\p17c1-final*`.
Screenshots: `C:\Users\SCH\Desktop\Cogic-Semantic-Zoom\P17-C1\hono\` (C.1, `P17C-<theme>-<scene>-c1.png`,
`P17C-record-c1.json`) and `...\P17-C1\compare\<theme>-<scene>.png` (P17-C left, C.1 right, same graph, camera and
selection). Stitch was a visual reference, not a spec.

## 1. Design (all under `.cgDesign` in `webview-ui/src/webgl/webgl.css`; React Flow keeps `CanvasPane.css`)

- Cards: calm surface (`--bg` 90 % + `--fg` 10 %, 5 % accent tint; light theme 95/5/4), 1 px ring instead of a border
  (border widths kept transparent so no metric changes), very weak lift shadow (`0 1px 3px`, 22 % dark / 10 % light),
  radius 6. **Left kind stripe removed** — the kind is carried by the symbol icon and the caption.
- **Caption above the name**: `KIND · location` (kind uppercase in a muted accent mix, location in caption grey; the
  location is ellipsised first). `src/shared/symbolCaption.ts` splits the existing subtitle; no new data.
- Name: weight 600, neutral foreground.
- States: hover (fg 30 % ring), related (accent 62 % ring), search hit (warning 1.5 px ring + 10 % fill), selected
  (2 px accent ring + 12 px accent glow — the only glow). No blur, no real-time effects.
- Connection points hidden at rest, shown on hover/selection; their geometry, hit testing and edge anchoring are
  unchanged (the handle box is only painted transparent).
- Edges: control edges a little quieter (1.6 px, fg 40 %); data flow (blue dashed) and collapsed bridges (grey dashed)
  unchanged, so relation kinds stay distinct. Default arrow markers now follow the probed edge colour.
- Edge labels and aggregate badges: radius-4 monospace chips. Diagnostic badges kept; kind badges stay hidden.
- Folders: **fill removed**; folder colour kept in the header title (70 % mix) and a faint 26 % border. Groups: fg 3 %
  fill, 13 % border; collapsed groups dashed.

## 2. Symbol icons (Lucide, ISC licence — attribution in the generated file)

- Final choice B (Lucide) at **18 px, 1.85 px stroke**, chosen from real-node comparisons of Codicon / Lucide / two
  custom sets at 100/75/50/25 % zoom. The other candidates and the comparison switch were removed.
- Kinds: function/method `parentheses`, class `box`, interface `component`, type `diamond`, enum `list`, external
  `package`, other `circle-small`.
- `scripts/gen-symbol-icons.mjs` generates `webview-ui/src/webgl/symbolIconSets.ts` with a per-icon optical viewBox
  (centred on measured bounds) so weight and alignment match across icons.
- Painted with `Path2D` into the card's own atlas texture (`symbolIcons.ts`): no extra textures, no background,
  shadow or glow. Colour: kind accent 72 % mixed into the foreground (low saturation; follows the VS Code theme).
- Icon slot is a probed geometry (`CodeGeometry.icon`), vertically centred on caption + name; text is inset by it.

## 3. Size spec preserved

Card heights and widths still come from `graphSizeSpec`. One fix was needed: mixed font sizes in the caption spans
grew each class row by 0.5 px (class card drawn 1147 vs layout 1139); caption spans now use `line-height: 1`
(`1ce42d8`). Geometry contract passes in dark and light.

## 4. Verification (dev build of `1ce42d8`, real VS Code, run sequentially under the 500 MiB guard)

| item | result |
|---|---|
| build / lint / `npm test` | exit 0 / 0 / 0, **240 passing** (+2 caption split) |
| `MODE=design` Hono, WebGL default, dark + light (geometry contract, states, new: **search vs selection** on different cards) | **19/19** |
| small fixture product (keyboard, selection + Inspector, JPG/SVG, trace, context restore/fallback) | 8/8 |
| small fixture rapid group toggles (WebGL + React Flow) | 35/35 |
| WebGL init failure → React Flow fallback | 1/1 |
| Hono switch both directions + context-loss fallback | 6/6 |
| small fixture CSP + JPG/SVG + injection probes | **not verified** — 6/7; see below |
| Hono P17-B Semantic Zoom suite | **21/22 — see unresolved defect** |

Search vs selection: one card selected, a different in-view card searched; the hit carries `cgNode--searchHit`
without `cgNode--selected` and the selected card the reverse (`P17C-<theme>-7-search-vs-selection-c1.png`).

### Unresolved defect — React Flow fallback after context loss at Overview (hsz suite)

`context loss at Overview falls back with the same projection` failed in both complete hsz runs on C.1: after the
WebGL context is lost, the React Flow fallback reports ready with **0 nodes** (viewport `y −4664, zoom 0.376`).
P17-C passed 22/22 when it was recorded. The same check run alone (`HSZ_ONLY="context loss"`) **passes on both P17-C
`534b18c` and C.1**. A complete hsz run of the P17-C baseline for direct comparison could not be done (free memory
stayed below the preflight), and two further C.1 hsz attempts stopped at the preflight, so the queue was stopped
rather than retried. Whether C.1 causes it is therefore **undetermined**; C.1 does not change React Flow's styles or
the fallback path, but this is not proven. Managed as an open defect: WebGL failure must never leave an empty
fallback. Logs: `C:\dev\p13\p17-data\p17c1-final\hsz-hono-a1`, `p17c1-final-2\hsz-hono-a2`.

### Render cost vs P17-C (same graph and camera, one run each — indications, not benchmarks)

| | P17-C | C.1 |
|---|---|---|
| first frame total / render | 60.2 / 54.3 ms | 77.6 / 66.9 ms |
| pan/zoom sample p50 / p95 | 9.6 / 10.4 ms | 8.3 / 8.4 ms |
| long tasks | 0 | 0 |
| draw calls at fit | 12 | 12 |
| atlas at fit | 1 page, 4 MiB, 27 entries | same |
| atlas after the sample | 34 entries, paint 5 ms | 36 entries, paint 6 ms |

The first frame is ~13 ms slower (icon paths and caption runs painted into each card texture once); interaction cost
is unchanged and no texture or draw call was added.

## Limitations / not verified

- WebGL SVG export (temporary React Flow DOM) has the caption order but no icons.
- Member rows, file and folder headers have no icons (cards only).
- At 25 % zoom icons read only as a colour mark.
- No installed-VSIX run, no small-fixture light theme run (Hono covers both themes).
- CSP: 6/7 on C.1. The failing "controlled injections are blocked" check reported `pageEval: null` because my queue
  omitted `FAULT=eval-probe` (the probe that records eval blocking; P16-E documents the same mistake). Inline script,
  remote and nonce-less scripts and remote fetch were all blocked. The corrected rerun stopped at the memory
  preflight and was not repeated, so the eval part of CSP is **not verified** on C.1.

## Moved to P17-G integrated verification

Verification was stopped here by decision: this step is a design refinement, not a full-system re-verification. No
further E2E repeats, baseline rebuilds or waits for memory.

- **Open defect (not resolved):** React Flow fallback shows 0 nodes after context loss at Overview in the complete hsz
  suite (see above). Needs a complete baseline-vs-C.1 hsz run and a fix.
- CSP with `FAULT=eval-probe` on C.1 (eval/new Function blocked).
- hsz 22/22 on C.1 once the defect is fixed.
- Installed-VSIX run with the C.1 design.

---

# P17-C — WebGL primary & graph UI refinement (handoff)

Branch `feat/p17c-webgl-primary-ui` from P17-B `e4f3226` (stacked on PR #68 → #67). Draft; do not merge. PRs #67 and
#68 were not modified. Raw data: `C:\dev\p13\p17-data\p17c-*`. Screenshots:
`C:\Users\SCH\Desktop\Cogic-Semantic-Zoom\P17-C\hono\` (`P17C-<theme>-<scene>-<before|after>.png`,
`P17C-record-<before|after>.json` with camera, selection, graph and render cost). Semantic Zoom stays off by default.

## 1. WebGL is the default renderer

- `src/shared/canvasRenderer.ts` (new, unit-tested): WebGL unless `cogic.experimental.renderer` is explicitly
  `"reactflow"`. Used by the extension (`getCanvasRenderer`) and the webview (initial state and messages). Explicit
  settings are kept; the user's own VS Code settings had no Cogic keys.
- React Flow stays the fallback when WebGL cannot start or loses its context (CanvasPane, unchanged).
- Verified: `MODE=design` with **no renderer key** in settings starts WebGL; WebGL init fault (`FAULT=create`) falls
  back to React Flow; context loss falls back (product, switch and P17-B suites).

## 2. Graph design (WebGL)

Where WebGL takes its style: the style probe measures hidden templates with CanvasPane's class names, so WebGL design
was coupled to React Flow's CSS. The new design lives in `webview-ui/src/webgl/webgl.css` under `.cgDesign` — the probe
root and the temporary React Flow canvas WebGL uses for SVG export. React Flow (legacy) keeps `CanvasPane.css`.

- Cards: neutral surface from the theme (`--bg` + `--fg`, so they stand off the canvas in light and dark), 1 px subtle
  border, one kind accent (3 px left stripe), no drop shadow / gradient / glow, no duplicate top accent bar; name as
  primary text (neutral, 700), kind · path muted.
- Kind badges (`INTERFACE`, `TYPE`, `METHOD`…) hidden: the secondary line already names the kind. Diagnostic badges stay.
- States, weakest to strongest: hover (new card hover state in the scene) < search hit (warning tint) < related
  (accent border) < selected (accent border + crisp 2 px ring, no blur).
- Class members: flat rows on a row surface, quiet count chip.
- File and folder groups: flat container with a subtle border (folder keeps its amber identity); headers
  **left-aligned inside the border** (title, then path and count), light hover; dashed when collapsed.
- Connection points: 7–8 px, neutral; edge colours, direction, dash patterns and aggregate badges unchanged.
- No blur or new effects; VS Code theme variables only.

Probe changes needed by the design: header placement measured (centred vs left-anchored, at two widths) instead of
hard-coded per kind; header width cap measured from layout (parsing `min(f%, Npx)` returned 0 — only `min-width`
had hidden it); badge slots report `hidden`; card hover reads `cgNode--hover`.

## 3. Size specification (display = layout = hit testing = edge anchors)

`src/shared/graphSizeSpec.ts` (new, unit-tested) is used by the shared layout. Found: class cards were laid out with a
62 px member pitch and 272 px width, but the CSS draws 64.5 px rows (56.5 + 8 gap), the first row 104 px down, an
11 px bottom and 260 px width (`.cgNode` max-width) — a 16-member class was drawn **1139 px tall in a 1086 px box** and
ran into what lay below. WebGL already painted, hit-tested and anchored edges at the drawn size; the layout now reserves
it. This also corrects React Flow's legacy layout (its cards stopped overflowing) — intentional and recorded here.
The WebGL design changes no metric (paddings, fonts, border widths, pitch), and hidden badges keep their box.

Geometry contract (`MODE=design`, WebGL debug geometry in world coordinates): every card inside its group, every class
row inside its card, every group header inside its border and non-empty, every card's drawn box equal to its layout
box. Before → after on Hono: 49 nodes, **0 position changes** outside the class card fix, 0 card heights changed by the
design; only auto-sized card widths change (no kind badge).

## 4. Verification

| item | result |
|---|---|
| build / lint / `npm test` | exit 0 / 0 / 0, **238 passing** (+3: renderer parser, size spec) |
| `MODE=design` Hono, WebGL default, dark + light | before 16/17 (old headers straddle borders — the contract documents it), **after 17/17** |
| small fixture product (keyboard, selection + Inspector, JPG/SVG, trace, context restore/fallback) | 8/8 |
| small fixture rapid group toggles (WebGL + React Flow) | 35/35 |
| small fixture CSP + both renderers' JPG/SVG + injection probes | 7/7 |
| WebGL init failure → React Flow fallback | 1/1 |
| Hono switch both directions + context-loss fallback | 6/6 |
| Hono P17-B Semantic Zoom suite (off/on, Overview/Structure/Detail, projection, switches, fallback, trace) | 22/22 |

Render cost, same graph and camera (Hono, `context.ts` open, GT 710): first WebGL frame render 126–137 ms → 49–51 ms
(fewer shadow/gradient raster paths in the card textures); fixed pan/zoom sample p50 9.6 → 9.7 ms, p95 10.4 → 10.4 ms,
0 long tasks both; atlas paint time over the sample 10 → 3 ms; draw calls at fit 12 → 12. One build each, so these are
indications, not benchmarks.

## 5. Screenshots (same graph, camera and selection before/after)

Scenes per theme: 1 full graph (fit), 2 function card (Focus Selection, target selected), 3 class and methods,
4 nested folder/file groups, 5 selection with related edges and a hovered card, 6 search. Close-ups keep their target
selected: WebGL has no keyboard path to clear a selection and a click inside a group selects the group; the same
selection in both builds keeps the comparison fair. Cameras match before/after except where the class card fix moved
a focus centre.

## Limitations

- The search scene's hit is the selected card, so the search-hit style (warning tint) is not shown on an unselected
  card in the screenshots; it is defined and in the state order.
- WebGL SVG export uses the new design; React Flow's own exports keep the legacy design.
- The size spec encodes CSS metrics as constants; a font with different line metrics could drift — the geometry
  contract check catches it.
- The class card height fix moves rows below large class cards (both renderers) — the intended correction.
- No installed-VSIX run; no light-theme run on the small fixture (Hono covers both themes).

---

# P17-B — Hierarchical Semantic Zoom (handoff)

Branch `feat/p17b-hierarchical-semantic-zoom`, stacked on P17-A (`feat/p17a-semantic-zoom-foundation`, PR #67). Draft;
do not merge either PR. Semantic Zoom stays **off by default** (`cogic.experimental.semanticZoom`). Raw data:
`C:\dev\p13\p17-data\p17b-final\` (final runs), earlier iterations `C:\dev\p13\p17-data\hsz-*`.

**Direction change (received during the final verification):** WebGL (PixiJS) is now Cogic's primary renderer; React
Flow is kept as legacy/fallback only. React Flow-only work and renderer-parity verification beyond what had already run
are not continued. The shared projection is kept (it is what WebGL draws), and the React Flow fallback path was
verified (context-loss fallback, P16 switch suite). Future Semantic Zoom, UI, automatic relayout and transition
animation work is planned WebGL-first.

## What was built

```
Analyzed graph -> user group state -> Semantic Projection -> display graph (nodes + drawn edges) -> WebGL / React Flow
```

- `src/shared/semanticProjection.ts` (new, renderer-free, unit-tested):
  - `projectEdges`: the canvas relation projection, **moved unchanged** from CanvasPane's `buildDrawnEdges` (drawn result
    identical; P16 suites pass), now also returning `internal` relations (both ends inside one collapsed group) and
    `excluded` relations with the existing policy's reason (`missing-endpoint`, `self-loop`, `file-endpoint`,
    `hidden-member-endpoint`). Aggregation is `edgeAggregation.aggregateEdges` (same kind, direction, endpoints and
    handles only; members keep original IDs and endpoints; counts are distinct analyzed relation IDs).
  - `checkEdgePartition`: every analyzed relation ID is in exactly one of drawn members / internal / excluded.
    `checkDrawnEdgeKinds`: no aggregate mixes kinds; members keep their real endpoints.
  - `projectNodes` / `semanticallyHidden`: each analyzed node's representative and why it is hidden; what the level
    (not the user) hides.
  - `overviewCollapsedFiles`, `summarizeFile`, `summarizeFolder`, `groupCountText` (shared by both renderers),
    `formatSignature` (moved from Inspector, so Detail and Inspector show the same text), `anchorToLayout`,
    `absolutePosition`.
- `CanvasPane`: the applied level is React state that changes only at level boundaries.
  - **Overview:** every file of the current graph is drawn as its collapsed file group (user's collapsed set never
    written; folders keep the user state), **anchored to the Structure layout** (no relayout; group positions and folder
    sizes unchanged), headers show summaries (`2 fn · 1 class · 5 methods`, `4 files · 23 elements`), relations
    aggregated per kind and direction.
  - **Structure:** exactly the user state (unchanged P16 representation).
  - **Detail:** each function's and method's signature (params, types, return type; Inspector's format) in the card's
    secondary line; cards keep their size (ellipsis), nothing moves.
  - Overview file-group activation = **drill-down**: opens the file in the user state if the user had it collapsed
    (explicit command) and follows it with the camera (leaves Overview); it never collapses user state from a group that
    only looks collapsed. Folder toggles are unchanged.
  - Selection keeps its semantic ID; the representative group is highlighted in Overview; Focus Selection targets the
    hidden element's Structure position; focus effects ignore level-only changes (no camera jump).
  - Trace and runtime debug suspend the projection; export suspends it (WebGL JPG included), waits for finite CSS
    animations, and WebGL export never draws focus pulses; level and selection return after export.
  - Profile-only diagnostics: projection snapshot (display/drawn IDs, aggregates with members, partition and kind
    problems, hidden counts, selected representative, user state, projection times), level-change timing.
- Aggregate badge tooltip/aria-label: "N distinct analyzed relations (not runtime call counts)".

## Completed and verified

Unit: build 0, lint 0, `npm test` exit 0, **235 passing** (P17-A 224 + 11 projection tests: nested file/folder
representatives, hidden-by-level vs user, Overview never writes user state, partition in five group states, kind and
direction separation, real endpoints, internal classification, deterministic and order-independent IDs, exact Structure
restore, anchoring, summaries, signatures).

Real VS Code (`MODE=hsz`, dev build of the final source; each check reads the projection snapshot and what the renderer
holds — WebGL scene node IDs / React Flow instance nodes):

| run | result |
|---|---|
| small fixture `hsz-small-final` | 23/23 (aggregate and drill-down skipped: single-file graph) |
| Hono depth 2 `hsz-hono-final` | **22/22** |
| Hono exports `hsz-hono-export-final` (own session, RAM guard) | 3/3: WebGL JPG byte-identical, SVG equal; React Flow SVG equal, JPG PSNR 83 dB (sub-pixel edge noise, as P17-A) |
| 650-node fixture, depth 3, all groups opened `hsz-650-final-2` | 22/22 (aggregate and drill-down skipped, see limits) |
| runtime debug, Semantic Zoom on `runtime-small-on-2` | pass: Overview before; paused (line 5) and stepped (line 6) suspended with code nodes; Overview after |
| P16 suites, Semantic Zoom off | CSP + exports + injection 7/7, product 8/8, rapid group toggles 35/35, Hono switch parity incl. context-loss fallback 6/6 |

Covered in every `hsz` run: off = existing representation at every zoom; live enable; real wheel Overview→Structure→
Detail→Structure in both renderers; relation partition and kind checks at every level; Structure restored exactly
(node IDs, edge IDs, selection highlight); Detail = Inspector signature; cursor anchor at level-crossing ticks (extra
movement 0 px WebGL, ≤0.023 px React Flow); WebGL group anchors unchanged across the boundary (11 groups Hono, 66 on
650); same-level zooming: 0 CanvasPane renders, 0 WebGL rebuilds; rapid crossings and rapid toggles consistent (no
stale branch); renderer switches both ways at all three levels (0 transitions, same display graph and aggregate
members); context-loss fallback at Overview; trace suspension; hidden selection → group → Focus Selection restores the
element; Overview drill-down (Hono); aggregate badge (Hono: `references ×31`, Inspector lists exactly the 31 analyzed
member IDs); user state and requests unchanged throughout.

## Measurements (records, not performance claims)

| graph | analyzed | Off/Structure drawn | Overview drawn | aggregates / internal | to first stable frame (median / max) |
|---|---|---|---|---|---|
| small | 5 n / 12 r | 6 n / 12 e | 2 n / 0 e | 0 / 12 | 16.5 / 16.9 ms |
| Hono d2 (+context.ts) | 107 n / 277 r | 49 n / 183 e | **11 n / 20 e** | 14 / 159 | 20.9 / 33.9 ms |
| 650, all open | 650 n / 1266 r | 659 n / 1266 e | 66 n / 1264 e | 0 / 2 | 79.5 / 103.4 ms |

Projection time per level change: Overview pass ≤1 ms, edge projection 0.1–11.5 ms. Each boundary costs one WebGL
`setData` (node + edge rebuild); none within a level. Same camera Off vs On at an Overview zoom (WebGL): Hono draw calls
23→18, edge mesh vertex bytes 1.10 MB→0.14 MB; 650: draw calls 33→33, vertex bytes 6.29→5.50 MB. Memory over 10
Overview↔Structure round trips: small and Hono flat (Hono heap 39→39 MiB, renderer WS 639→636 MB); **650: heap
103→138 MiB, WS 953→1010 MB — not resolved** (no forced GC; growth vs uncollected garbage not separated).

Screenshots: `C:\Users\SCH\Desktop\Cogic-Semantic-Zoom\P17-B\{small,hono}\` (1 off, 2 overview, 3 structure, 4 detail,
5 Overview aggregate selected (Hono), 6 hidden selection restored; React Flow and WebGL each; `P17B-record-*.json` with
zoom, viewport, drawn counts, selection, analyzed graph).

## Not completed / limitations

- **Edge density on uniform graphs:** file-level Overview reduces nodes 10× on the 650 fixture but not edges (1266→1264):
  nearly every file pair has at most one relation per kind, so nothing aggregates. Hono reduces 183→20. A folder-level
  tier is the next step (WebGL plan).
- **650 memory over round trips** unresolved (above). Transition to first stable frame ~80 ms at 650 nodes.
- **Hono screenshots** are at the fit camera of a tall graph (Context class opened); Overview cards are small and
  partly out of view. They document the state but should be retaken WebGL-first.
- Returning from Overview replays the selected card's focus pulse (cards remount); harmless, not changed.
- Leaving trace resets the user's group layout to the default (existing P16 behaviour, unchanged).
- React Flow wheel anchors about 5 px off the cursor per tick in some sessions (constant, independent of Semantic Zoom).
- One full 650 run showed a WebGL switch at Detail landing on the fit camera (kept switch camera missing); it did not
  recur in isolation or in the final runs. Not root-caused.
- Not done (deprioritised by the direction change): further React Flow-specific work, renderer visual-parity review,
  installed-VSIX run, transition animations, automatic relayout. Thresholds remain P17-A's provisional values.

## Next (WebGL-first)

1. Folder-level Overview tier (or adaptive: collapse folders when file-level drawn edges stay dense), WebGL only.
2. Animated level transitions and anchor-preserving relayout in the WebGL scene.
3. Resolve the 650 round-trip memory question (forced-GC harness run) and cut boundary cost (incremental scene
   update instead of full `setData`).
4. Retake screenshots at a deliberate camera.

---

# P17-A — Semantic Zoom & LOD foundation (handoff)

Branch `feat/p17a-semantic-zoom-foundation` (worktree `C:\dev\p13\p17-semantic-zoom`), from `main` at the PR #66 merge
`f2314576`. Draft PR; do not merge. Raw E2E data: `C:\dev\p13\p17-data\`. Screenshots:
`C:\Users\SCH\Desktop\Cogic-Semantic-Zoom\P17-A\{small,hono}\` with a JSON record per run.

**This is a foundation prototype, not the final Semantic Zoom design.** What each level shows is decided after the
G1.2 user evaluation. P17-A ships the shared level state, transition rules, renderer wiring, state preservation and one
minimal, meaning-preserving visual change. The feature is **off by default** (hidden setting
`cogic.experimental.semanticZoom: true` turns it on). React Flow stays the default renderer. P16 worktree, VSIX and
data were not touched. No static-analysis, P14-E, G1.2 or Marketplace changes.

## 1. Survey of the existing implementation (before any change)

| Area | Where | Finding |
|---|---|---|
| Zoom owner | React Flow store (`transform[2]`); WebGL `GraphScene.vp` | CanvasPane holds no zoom state; it reads cameras from instances (`rfRef.getViewport()`) and keeps `normalViewportRef` on move end. Both renderers clamp 0.1–2.2. |
| Edge LOD | `src/shared/edgeDetail.ts` (0.20 enter / 0.25 exit) | Rendering-cost switch only: simplified edge strokes and short badge text when far out. RF: `LowDetailEdges` toggles a container class from a store subscription (no React state). WebGL: `createLowDetailMode` in the scene, label refresh on change. Suspended during export. |
| Node information | RF: `CodeNode` / `FileGroupNode` / `FolderGroupNode` components + `CanvasPane.css` | Code card: title, kind badge, secondary line `kind - file:line` (`.cgNodeSub`, 11 px), class rows (`.cgChildSub`, 10 px). |
| | WebGL: `model.ts` `buildVNodes` + `paintCode` / `paintChildren` / `paintHeader` | Same information painted into atlas textures from DOM-measured styles (`styleProbe.ts`); textures keyed by `nodeTexKey()` and re-ensured per frame for visible nodes. |
| Groups | `CanvasPane` `CollapseLayoutState` | Collapsed / collapsing / expanding file and folder paths, user-owned; `effectiveLayoutState` adds the trace override. P16-E-F1 toggles read the latest committed view. |
| Aggregate edges | `src/shared/edgeAggregation.ts` `aggregateEdges` | Parallel edges between visible endpoints collapse into one drawn edge with a badge (kind, count, members). |
| Class methods | `childItems` on code nodes | Nested rows in the class card (`cgChildList`), each selectable (`member:` keyboard controls in WebGL). |
| Parameters / dataflow | `GraphNode.signature`, `sig.params`; edge kind `dataflow` with `in/out-dataflow` handles | Parameters are not drawn on cards; the Inspector shows the signature. Dataflow is an edge kind. |
| Inspector | `Inspector.tsx` `.selectedNodeView[data-node-id]` | Follows `selectedNodeId`; independent of the canvas renderer. |
| Trace / Runtime Debug | `traceVisible`, `traceActiveNodeId`; `runtimeSessionActive`, `runtimeActiveNodeId` | Trace swaps in a trace graph and forces its node's groups open; runtime pulses the active node. |
| Export | `exportFullGraphSnapshot` | Full graph; `renderAllForExport` mounts every RF node; WebGL JPG via `scene.exportJpeg` (`exporting` flag), WebGL SVG via a temporary RF canvas. |
| Switch / fallback | `switchViewportRef`, `fallbackViewportRef`, `webglFailed` | Camera carried across renderer switch and WebGL context-loss fallback; applied in each renderer's `onInit`. |

## 2. Architecture

```
            zoom (after attach only)                 applied level
React Flow store ──SemanticZoomReporter──┐        ┌──> canvasFlow[data-semantic-lod]  (RF: CSS)
                                         ├─> SemanticZoom controller ─┤
WebGL scene.applyViewport ───────────────┘   (one per CanvasPane)     └──> GraphScene.setSemanticZoom listener (texture key)
CanvasPane: setEnabled(setting) · setSuspended(export|trace|runtime) · attach(renderer, camera zoom) in onInit
```

- **Policy** `src/shared/semanticZoom.ts` (renderer-free, unit-tested): `nextSemanticLod(current, zoom)` with two
  enter/exit hysteresis bands; first decision starts from Structure with the enter rules; unusable zoom (NaN, ±∞, ≤0)
  keeps the current level.
- **Controller** `createSemanticZoom()`: one per CanvasPane mount, so it survives renderer switches and the WebGL
  context-loss fallback (the RF remount after fallback). It tracks the level even while disabled or suspended;
  `applied` is what renderers draw (`null` = existing representation). Listeners fire only on applied-level changes.
- **Attach gate.** A renderer's zoom counts only after CanvasPane attaches it in `onInit` with the camera it just set
  (fit, kept switch camera, or fallback camera). Each renderer's internal default zoom (1) before that is ignored,
  otherwise a switch inside a hysteresis band could change the level.
- **Separation from edgeDetail.** Edge LOD (cost) and Semantic LOD (information) are independent modules, thresholds
  and states. Semantic levels never change graph data, IDs, topology, group state, layout or camera.

## 3. Levels and provisional thresholds

| Level | Applied when | P17-A representation |
|---|---|---|
| Overview | zoom ≤ 0.40 (enter), stays until zoom ≥ 0.50 | Code cards and class rows do not draw their secondary text (`kind - file:line`). Titles, badges, groups, edges, aggregate badges unchanged. |
| Structure | between the bands | Existing representation. |
| Detail | zoom ≥ 1.60 (enter), stays until zoom ≤ 1.40 | Existing representation; hook only (policy after G1.2). |

Why these values (provisional, not tuned): both renderers clamp 0.1–2.2; secondary text is 11 px (rows 10 px), about
4.4 px on screen at 0.40 (unreadable) and 5.5 px at 0.50. Observed fits: small fixture about 1.0–1.2 (Structure), Hono
depth 2 about 0.26 (Overview); Focus Selection uses 1.2 (Structure). Detail sits above the Focus zoom so focusing never
enters it.

## 4. Changed files

- `src/shared/semanticZoom.ts` (new): policy, thresholds, setting parser, controller (state incl. transitions, ignored
  reports, last listener time, last 24 tracked zooms).
- `src/test/semanticZoom.test.ts` (new): 14 tests — thresholds, initial decision, exact boundaries, hysteresis, large
  jumps, jitter around a threshold, a wheel ladder in and out, bad zoom values, determinism, setting parser, disabled
  tracking, attach gating, switch with hysteresis, suspension, listener-only-on-change.
- `src/panel/CodeGraphPanel.ts`, `src/shared/protocol.ts`, `webview-ui/src/lib/vscode.ts`, `webview-ui/src/App.tsx`:
  hidden setting → `semanticZoom` message (allowlisted) → `semanticZoomEnabled` prop.
- `webview-ui/src/components/CanvasPane.tsx`: controller, enable/suspension, `data-semantic-lod` attribute (no React
  state), `SemanticZoomReporter` (store subscription; layout-effect cleanup so React Flow's unmount reset to zoom 1 is
  never reported), attach in both `onInit`s, `KeepRestoredCamera` (see §6), profile-only diagnostics
  (`canvasSnapshot().semanticZoom`, `canvasRenders`, `restoredAfterFit`).
- `webview-ui/src/components/CanvasPane.css`: Overview rule with `visibility: hidden` (box kept: card size, layout,
  hit areas unchanged; text stays in the DOM).
- `webview-ui/src/webgl/scene.ts`, `model.ts`, `PixiGraphCanvas.tsx`: `setSemanticZoom`, zoom report from
  `applyViewport`, Overview token in the code-card texture key (only visible textures repaint; no vnode, node, edge or
  geometry rebuild), `paintCode(..., hideSecondary)`, `stats.semantic`, debug geometry `secondaryHidden`. Export
  (`exporting`) always paints the full card.
- `e2e/webgl-compare/run.mjs`: `MODE=semantic` (+ `SZ_DEST`, `SZ_EXPORT=skip|only`, `SZ_FALLBACK_LOOP=n`), runtime-mode
  Semantic Zoom assertions with `SEMANTIC_ZOOM=1`; `e2e/webgl-compare/image-diff.py` (pixel diff for export JPGs).

## 5. Special modes

| Mode | Policy | Verified |
|---|---|---|
| Trace | suspended (`trace`): existing representation | E2E: stepping until cards are drawn, 0 hidden; level re-applied after |
| Runtime Debug | suspended (`runtime`) for the whole session | E2E `sz-runtime-small-final`: Overview before (4 hidden), paused line 5 and stepped to line 6 suspended with 0 hidden, Overview again after |
| Export JPG/SVG | suspended (`export`) / WebGL `exporting`: full representation | E2E: enabled-at-Overview export vs disabled export (below) |
| Focus Selection | camera moves to 1.2; level from the policy | E2E: selection kept, level = policy |
| Inspector | unaffected (DOM panel) | Inspector ID equal through every check |
| Context-loss fallback | same controller; RF attached with the fallback camera | E2E + 12-round loop (§6) |

## 6. State preservation results (real VS Code, dev build of the final source)

`MODE=semantic`: small fixture `sz-small-final-3` **20/20**, Hono depth 2 `sz-hono-final-4` **19/19** (export check in
its own session), Hono export `sz-hono-export-final` **3/3**. Each run: selection + Inspector set first; disabled
sweeps in both renderers (level tracked, nothing applied, 0 cards hidden); live enable; real wheel sweeps in both
renderers through every level, each step compared with the compiled policy fed the observed zooms (level and
transition count match); 15-tick jitter around the Overview band (0 transitions); RF→WebGL→RF and WebGL→RF→WebGL at
Overview, Overview held inside its band (0.41), Structure and Detail: **0 transitions during every switch**, same
camera, groups, selection, Inspector ID, topology (node and edge IDs) and analysis request count, drawn
representation matches the applied level, 2 ignored default-zoom reports per round trip (the gate working).

Export: small fixture JPG byte-identical and SVG exactly equal (enabled at Overview vs disabled) for both renderers.
Hono: WebGL JPG byte-identical, both SVGs exactly equal after normalising html-to-image's random pseudo-element class
names and the selected node's pulse animation phase; React Flow JPG not byte-identical but PSNR 81.6 dB, max 16/255,
0 % of pixels over 16. Cause: React Flow edge endpoints come from handles measured at the zoom each node mounted at
(`onlyRenderVisibleElements`), so paths carry sub-pixel float noise (`1871` vs `1870.99998`) that depends on mount
history; identical at 0.01 px. No secondary text hidden in any export.

**Pre-existing race found and fixed (P16 code path).** React Flow calls `onInit` from a timeout and fits its `fitView`
prop once nodes are measured; either can come first. When the fit came later, it replaced the camera CanvasPane had
restored (renderer switch or context-loss fallback). Measured on the fallback loop before the fix: **1 of 6** rounds
lost the camera (0.1 → 0.559, RF's fit). `KeepRestoredCamera` re-applies the restored camera right after a late initial
fit (and the reporter ignores the fit zoom meanwhile). After: `sz-fallback-loop-after-2` **12/12** kept, late fit
occurred and was undone in 3 rounds, 0 level transitions. This changes no camera when no restore is pending.

Regression with Semantic Zoom off (P16 suites, dev build): small CSP + exports + injection probes 7/7, product 8/8,
rapid group toggles 35/35, Hono switch parity 6/6.

## 7. Performance record (no baseline comparison; not thesis numbers)

Per sweep (both fixtures): **0 CanvasPane renders**, **0 analysis requests**; WebGL **0 setData, 0 node rebuilds, 0 edge
rebuilds**; listener time per level change ≤ 0.1 ms (timer resolution). Transitions equal the policy's count (e.g. 22
ticks in: 1–2, 26 ticks out: 2, 15 jitter ticks: 0). One `labelRefresh` in WebGL sweeps is the existing edge low-detail
switch (0.20/0.25), not Semantic Zoom. WebGL texture repaint cost was not isolated: `atlas.paints` is per atlas and
resets when the atlas resolution changes, so its deltas are not meaningful. No large-scale performance runs; no
claim of a performance gain.

## 8. Screenshots

`C:\Users\SCH\Desktop\Cogic-Semantic-Zoom\P17-A\{small,hono}\P17A-<n>-<view>-<renderer>.png`, record
`P17A-record-*.json` (zoom, viewport, tracked and applied level, enabled, graph signature, selected ID, drawn cards and
hidden count). Inspector hidden while capturing. Fixed zooms: `1-overview-on` and `2-overview-off` at the same camera
(about 0.37) — the only difference is the secondary card text; `3-structure-on` (about 0.8) and `4-detail-on` (about
1.8) are the existing representation.

## 9. Remaining issues

- Representation policy for Overview/Detail beyond the secondary text is open until G1.2.
- Thresholds are provisional; no user data. One 120-unit wheel tick zooms ×1.181 in both renderers (measured), so a
  single tick can jump across most of a hysteresis band (0.40→0.47); the bands are for held or slow zooms.
- Group headers (file/folder path line) are not affected by Overview in P17-A.
- The level suspends for the whole runtime debug session, not just while paused.
- WebGL repaint cost per transition is not measured in isolation (see §7).
- Hono all-in-one semantic session plus 8 exports hit the 500 MiB guard once (`sz-hono-final-2`); exports run in their
  own session on this 8 GB host.
- No installed-VSIX run for P17-A (not required for a draft prototype).

## 10. Proposal for P17-B

1. After G1.2: define per-level content (candidates: Overview — titles and aggregate badges only, optional file/folder
   summary counts; Detail — parameter list from `sig.params`, return type, dataflow handle labels) and apply it through
   the same controller (RF: CSS/attribute; WebGL: texture key token), still without changing layout, unless G1.2 asks
   for size changes — then add an explicit relayout step that keeps node IDs and camera anchor.
2. Make thresholds data-driven from the G1.2 sessions and the observed fit-zoom distribution (record fit zoom per
   project in the harness).
3. Measure transition cost with a baseline: WebGL per-transition repaint (cumulative atlas paints across resolutions)
   and RF style recalculation on Hono and the 650-node fixture.
4. Decide whether runtime debug suspends only while paused.
5. Optional user control (toolbar toggle) once the policy is stable; keep the setting as the default-off gate.

## Commands

```
# Semantic Zoom E2E (setting starts off and is enabled live); Hono: run exports separately
MODE=semantic RENDERER=reactflow WORKSPACE=... FILE=... DEPTH=... SZ_DEST=<dir> [SZ_EXPORT=skip|only] node e2e/webgl-compare/run.mjs <new dir>
# Runtime debug with Semantic Zoom on
SEMANTIC_ZOOM=1 MODE=runtime RENDERER=webgl (small fixture) node e2e/webgl-compare/run.mjs <new dir>
# Fallback camera loop
SEMANTIC_ZOOM=1 SZ_FALLBACK_LOOP=12 MODE=semantic RENDERER=reactflow (small fixture) node e2e/webgl-compare/run.mjs <new dir>
```

## P17-DOCS-R2 — showcase GIFs (follow-up, branch `docs/p17-r2`, not merged)

- Re-recorded the README GIFs as product showcases: `cogic-demo.gif` (40 s), `trace.gif` (29.6 s, static analysis),
  `runtime-debug.gif` (23.7 s, real breakpoint / F5 / F11 / F10 / Shift+F11), `renderer-recovery.gif` (21.1 s, real
  `WEBGL_lose_context`, 4 s of waiting cut and captioned). `semantic-zoom.gif` / `multi-focus.gif` are trims of the
  demo take; `inspector.png` / `param-flow.png` re-shot; `trace.png` / `runtime-debug.png` replaced by GIFs.
- All GIFs 1280 px, 24 fps, max frame interval 50 ms (old: 1.7–5.4 fps, holds up to 4.4 s). Total about 44 MB (old about 4 MB) —
  size decision open.
- Demo workspace rewritten as a readable checkout flow (cart / pricing / shipping / payments / inventory / orders /
  notifications / receipt). No product code changed.
- Report, masters, scripts: `Desktop\Cogic-Semantic-Zoom\P17-DOCS-R2\REPORT.md`.
