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
