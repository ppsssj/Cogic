# P25-A/B — Release Candidate 0.2.0

Branch `feat/p22-unified-graph-debugger`, Draft PR #115 (base of P25 work: `64938af`, the P24-C2 verified report). No merge, tag or Marketplace publish was done.

## 1. Version
`package.json` / `package-lock.json`: **0.2.0** (Marketplace has 0.1.0). The extension reads its version from `package.json` (exports print `Cogic 0.2.0`). Description and keywords were updated (`architecture`, `export`). Release date is deliberately unset (CHANGELOG: "Unreleased").

## 2. README
Rewritten (English): what problem Cogic solves and how it differs from reading files / Find All References, install and first graph, Graph Explorer, Graph Debugger (Static / Runtime / Compare with the sampling caveats), Architecture Health (indicators of the generated graph, not a quality score), Export (Export Inspector, three outputs, provenance, privacy, WebGL vs React Flow, Graph Data v2), analysis semantics and limitations, performance (each number labelled by what it measures), compatibility and settings, research and technical docs, license. Trace, Scaffold Lab and the Download dropdown are not described as present. The "development branch" banner was removed.

## 3. CHANGELOG
`[0.2.0] - Unreleased`: Added / Changed / Fixed / Removed (Trace, the Download dropdown, `codegraph.flow.v1`) / Compatibility (v1 → v2 ids) / Known limitations. Fixes are stated relative to 0.1.0 only (bugs that existed only in unreleased work are not listed as fixes).

## 4. Media (recorded from this branch, real VS Code, real input, ffmpeg gdigrab 1920x1032 @30 fps master, pointer drawn from the commanded track, `docs/p25/capture-tools`)

| file | size / fps / length / bytes | what it shows | checked |
|---|---|---|---|
| `docs/media/cogic-demo-p25.gif` (new main demo) | 1280 px wide, 20 fps, ~35 s, 13.4 MB | graph already generated and fitted at the first frame (Generate+Fit are done before recording), Inspector on the right, select `priceCart`, Inspector, source, pan to pricing functions, Multi-Focus, zoom out to Folder and back | frames at start, Inspector and union viewed |
| `docs/media/export-inspector-p25.gif` (new) | 1440 px, 20 fps, ~50 s, 8.3 MB | real Generate result at Symbol level, Export Inspector, switching outputs, Analysis Report saved through the real save dialog (typed path), the saved HTML opened in a real Chrome window: zoom, select a node, switch the `dataflow` relation kind off/on, Fit, scroll to analysis, source references, provenance, privacy | contact sheet and key frames viewed |
| `docs/media/export-inspector-p25.png`, `export-report-p25.png` | 1920x1032 stills from that recording | |
| `docs/p25/samples/*` | report, SVG, JPG, JSON exported by the RC build from `docs/demo-workspace` | scanned for local paths, user names and credentials: no hits |

Kept (not re-recorded): `semantic-zoom-p23.gif`, `multi-focus-p23.gif`, `graph-debugger-static.gif`, `graph-debugger-runtime.gif`, `graph-debugger-compare.gif`, `architecture-health.gif`, `inspector-p23.png`, `param-flow-p23.png`, `diagnostics-p23.png` (P23-C, recorded at `3b7cf4d`). Reason: the behaviours they show are unchanged by P24/P25, and re-recording the real debug-session clips was out of the time and memory budget (about 1.3 GB free RAM). **Known flaws in the kept media:** their toolbar still shows the pre-P24 Download icon and no Export Inspector; `architecture-health.gif` starts with a graph that is visibly not centred (P23-C report); `graph-debugger-runtime.gif` is 12.4 MB. Replace in P25-C/D if wanted. `export-menu-p23.png` and `export-themes.png` are no longer referenced.

Known flaws in the new media: in `cogic-demo-p25.gif` the Multi-Focus scene is shown at a zoom where the second focused card touches the right edge of the canvas; the zoom-out scene is dense. The save dialog lists generic `C:\` folder names while the path is typed. Automatic frame sampling is not a human viewing; the GIFs were not watched in a player.

The previous recording attempts were discarded: one captured the desktop (outside VS Code) because the window had been minimised; its frames were deleted and are not in the repository.

## 5. Unified loader (P25 addendum)
`webview-ui/src/components/CogicLoader.{tsx,css}` reuses `assets/cogic-loader.svg` (dark/high-contrast: `-white`) with the unchanged 2.4 s cycle; sizes sm 14 / md 18 / lg 28 px; decorative (`aria-hidden`), the surrounding text or the button's label/aria state keeps the status. Reduced motion shows the static logo. Replaced: canvas "Rendering graph…" overlay (lg), the Export button while an export runs (md), the "Restarting WebGL…" notice (sm; not exercised in a real run, a code change only). The toolbar logo no longer animates (the `data-analyzing` rule was removed). No analysis, rendering or export engine code and no artificial delay were added.
Evidence (real VS Code, `e2e/p25/loader-shots.mjs`, `docs/p25/loader/`): canvas loader 28 px present, no `.spin`, `aria-hidden=true` in Dark Modern, Light Modern and Dark High Contrast; Export button shows the loader (18 px, `aria-disabled=true`, title kept) while the save dialog is open; reduced-motion run resolves the static logo image. Legibility: at 18 px the three bars and bracket are recognisable in dark and light (screenshots), so the Cogic loader is kept there; the 14 px notice was not viewed in a real run. High Contrast light and a real GPU-loss retry were not exercised.

## 6. Packaging and smoke (this machine: Windows 11, VS Code from `%LOCALAPPDATA%`, 8 GB RAM)
`npm run build:all`, `npm run package:vsix`, `npm run test:vsix -- <vsix>` (the script takes the archive as an argument, not `COGIC_VSIX_OUT`): PASS.
- **VSIX** `cogic-0.2.0.vsix` (not committed): **5,235,470 bytes**, **SHA-256 `21b87e8a692a128320b735b1c0b92306d63b52da46592baf7641b97df94a8b42`**, 233 files, version 0.2.0; contains readme/changelog, `out/extension.js`, export modules (`exportPortable/Provenance/Report/Snapshot`, `exportProvenanceHost`), 14 webview files incl. the lazy WebGL chunks; no `.map`, e2e, docs, `.env` or key files; no local path / user name / token string in text files.
- **Installed** into an isolated extensions dir with `code --install-extension`; run without `--extensionDevelopmentPath`.
  - `e2e/p24c/run.mjs` (fidelity, real Export of SVG/JPG/HTML/JSON at three levels): **61 PASS, 0 FAIL**, CSP violations 0 (`vsix-smoke-fidelity-windows.json`).
  - `e2e/p25/smoke-vsix.mjs`: activation, Generate, Graph Debugger entry (Static/Runtime/Compare tabs), Architecture Health, Analysis Report through the save dialog (CSP meta, SVG, no local path), CSP violations 0: **7 PASS** (`vsix-smoke-rc-windows.json`).
- Harness fixes needed to run on Windows (no product change): quoting of the VSIX install command; live ids use `/` and a lower-case drive letter, so `portable()` normalises both. The first Windows run had 3 FAIL for that reason; diagnostics (`liveIdSample`) showed it.
- Not re-run for P25: the full CI suite. The P25 commits do not touch the workflow, so no CI run exists for them. P24-C2 evidence stands for the product code `4d41116` (CI run 48344129936: Package, Fidelity, Closure, UX green; **8 legacy harness jobs failed — the run as a whole is Failure**). Product code changed since then only in the loader (webview CSS/TSX) and version metadata; the local Windows smokes above and unit tests (23 export tests pass, lint 0 errors / 87 warnings) cover that.

## 7. Evidence reused and residual risks
Reused: P23-QA, P24-B, P24-C, P24-C2 (`docs/p23`, `docs/p24`). Residual risks and backlog: [MAINTENANCE_BACKLOG.md](MAINTENANCE_BACKLOG.md): legacy harnesses unrepaired and unverified (not claimed as passing), React Flow F6 interaction, unsaved buffer / multi-root / submodule only unit-tested, macOS none and Windows only this smoke, large real projects and long sessions unmeasured, Runtime-cancel cause unproven. Required (blocking) vs diagnostic (legacy) verification stays separated in `P24-C2_RELEASE_GATE.md`; no workflow, assertion or branch protection was changed (the repo has none on `main`).

## 8. Merge plan (nothing executed)
- PR #114 `feat/p21a-system-stability` → `main`: 14 commits, 8 files (+800/−9), MERGEABLE/CLEAN; `main` (`8cb6ae4`) has not moved since its merge base.
- PR #115 `feat/p22-unified-graph-debugger` → `feat/p21a-system-stability`: 190+ files, MERGEABLE/CLEAN; #114's head is an ancestor of #115's head (no overlap or conflict). GitHub lists at most 100 commits per PR; `main..HEAD` is 155+ commits.
- Order (merge commits, no squash): 1) merge #114 with a merge commit; 2) retarget #115 to `main`; 3) re-check its file list and mergeability (expect only #115's own changes); 4) confirm the head equals the tested RC commit; 5) merge #115 with a merge commit; 6) build and package from `main`, then publish. Merging #114 alone does not produce the release candidate (version, docs, media live in #115).
- Only GitGuardian reports on the PR; the P24C workflow runs only when its workflow file changes, so run it (or a CI smoke) on the final head before publish if CI evidence is wanted.

## 9. Marketplace readiness
README images are relative `docs/media/...` paths; `docs/**` is not in the VSIX, so vsce resolves them against the GitHub repository — the new GIFs/PNGs must exist on the default branch **after the merge to `main`** and before publish (earlier P17 tooling `check-readme-images.mjs` can verify). `repository`, `homepage`, `bugs`, icon (512 px) and gallery banner are present. Status: **ready for review as a release candidate; not published, not tagged.** P25-C/D waits for approval of the README, media and this report.


---

# P25-C — Final release preparation (updates)

**Verified source commit: `2090e342041ebba0cc2c4c8caa3cd09ed1b6027d`** (the report commit that follows it changes docs and evidence only).

## C1. README corrections
Aligned with the code: `verified` means clean + tracked + commit contained in the *last-fetched* upstream (no remote contact); `local-only`, `modified`, `unverified`, `unavailable` described as implemented; source links are GitHub permalinks offered for every state except `modified`/`unavailable`, and the README says a link is not evidence of verification and not checked for reachability; files under other workspace folders become `external/<hash>/<name>` (the app does not emit `@rN/` aliases — unit-tested in `PortableIds` only; CHANGELOG corrected too); control, bidi and invisible characters are stripped; opening/closing the Export Inspector resizes the canvas, the export itself changes no view state and aborts if state changes; Windows smoke reported, macOS unverified; performance numbers and conditions unchanged.

## C2. Media review
Reviewed by sampling each final GIF at 1 frame per second (35 frames main demo, 50 export, 30 architecture) plus key frames at full size, and a brightness scan for blank/white frames. **I cannot play a GIF in a player and watch it in real time, so no claim of human viewing is made; please watch the GIFs once.**
- `cogic-demo-p25.gif` re-recorded: the old Multi-Focus scene clipped the second card at the canvas edge for several seconds and the preceding zoom-out was tiny. New take: smaller zoom-out, and after the Ctrl+click union a real **Fit Graph** click shows both focused nodes in the whole graph. A ~2 s moment where the camera re-frames tightly on the first focused node (the neighbour touching the right edge) remains before Fit. Size 13.1 MB, 1280 px, 20 fps, ~35 s.
- `architecture-health-p25.gif` (new, replaces `architecture-health.gif` in the README): starts after Fit Graph, the whole file graph visible and slightly left-biased in the canvas next to the Inspector; Fan-in, Fan-out, Cycles, Instability; 5.3 MB, 1280 px, 20 fps. The old GIF is still in the repo, unreferenced.
- Kept as is: Static, Runtime, Compare, Semantic Zoom, Multi-Focus (P23), Inspector, Param Flow. Their toolbar shows the old Download icon; not re-recorded for that reason alone. `CogicLoader` unchanged.
- Export GIF/screenshots from P25-B unchanged.

## C3. Privacy and integrity
All README-referenced files exist (script check: every `docs/...`, `docs/media/...` and sample link). Samples are tracked byte-exact (`.gitattributes` `-text`, `git check-attr` confirms); earlier scan found no local paths, user names or credentials in the samples, and the installed-VSIX smoke re-checks that the report contains no workspace or `C:\` path. One discarded desktop capture was deleted. The Architecture GIF's first 4 s (symbol level, longer id strings) were cut; remaining frames were viewed for local paths: none seen at 1 fps sampling. The Export GIF shows the save dialog listing generic `C:\` folders only.

## C4. Final CI and package
- **CI run 48491567093** on `2090e34` (workflow `p24c-verify.yml`, push trigger): package, fidelity WebGL, fidelity React Flow, closure WebGL, closure React Flow, ux (6 jobs) and legacy `export-viewport`: **success**. Legacy diagnostic jobs `dataflow-motion`, `dataflow-release`, `focus-context`, `wc-csp`, `wc-hsz`, `wc-motion`, `wc-product`, `wc-semantic`: **failure** (same 8 as run 48344129936; not repaired, not hidden). The run as a whole is **Failure** because of them; `perf` was not selected.
- **VSIX** built from `2090e34` with `npm run build:all` + `package:vsix` + `test:vsix`: `cogic-0.2.0.vsix`, **5,235,948 bytes**, **SHA-256 `3d5e2ceb0234ff2f12e74d0df6c81248d43985937522b1ca381e0e3f4731f353`**, 233 files, version 0.2.0, README/CHANGELOG (0.2.0, new media links) included, 14 webview files including the lazy WebGL chunks, export modules present, no `.map`/e2e/docs/`.env`. (The earlier RC VSIX `21b87e8a…` is superseded.)
- **Installed smoke (Windows 11, isolated extensions dir):** `p24c` fidelity 61 PASS / 0 FAIL, `smoke-vsix` 7 PASS, CSP violations 0 (`docs/p25/vsix-smoke-*.json`). The CI `package` job also installs the VSIX on Linux (success).
- Product code since the P25-B RC: none (README, CHANGELOG, media, workflow comment). No regression run beyond the above was needed.

## C5. Residual risks
Unchanged and listed in `MAINTENANCE_BACKLOG.md`: legacy harnesses (8 failing, unverified), React Flow F6 interaction, unsaved buffer / multi-root / submodule real-environment gaps, macOS none, Windows one-machine smoke, large projects and long sessions unmeasured, Runtime-cancel cause unproven. Media: older GIFs show the old Download icon; main-demo Multi-Focus has a short tight-framing moment; GIFs not viewed in a player by me.

## C6. Merge and release plan (nothing executed)
State re-checked (see below). Order: (1) merge #114 into `main` with a **merge commit**; (2) change #115's base to `main`; (3) re-check #115's diff and mergeability (expect only #115's own changes); (4) confirm #115's head is `2090e34` or a docs-only descendant (report commits); (5) merge #115 with a merge commit; (6) on `main`: `build:all`, `package:vsix`, `test:vsix`, record SHA-256; (7) open the README on `main`, check images and `docs/p25/samples` links render; (8) publish to the Marketplace. No squash. Do not delete #114's branch before #115's base is changed.

## C7. Verdict
**READY TO MERGE** — required verification (package, fidelity, closure, ux, installed-VSIX smoke) is green on the exact source commit; the 8 failing legacy diagnostic jobs and the gaps above are documented, not hidden. It is conditional on you accepting those documented risks and watching the GIFs once.
