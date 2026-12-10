# P25-D — Release report: Cogic 0.2.0

**Version 0.2.0, released 2026-12-10.** Publisher/extension `ppsssj.cogic`.

| item | value |
|---|---|
| PR #114 merge commit | `3a136594bdea318395e6fb448ef79817e07b7088` (merge commit, `feat/p21a-system-stability` → `main`) |
| PR #115 merge commit = final `main` | `ef26a8a3edd58468003a56407f85fc7193e97547` (merge commit; base retargeted to `main` first; 230 files, +23,636/−1,356 against the previous `main`) |
| Verified source commit (CI) | `2090e342041ebba0cc2c4c8caa3cd09ed1b6027d`; #115's head at merge `62ef7ee` differs only by docs/evidence and the CHANGELOG release date (checked: no `src/` or `webview-ui/` change) |
| CI | run 48491567093 on `2090e34`: package, fidelity ×2, closure ×2, ux ×6, legacy `export-viewport` success; **8 legacy diagnostic jobs failed (run overall = Failure; not repaired, not hidden)** |
| Published VSIX | built from `main` `ef26a8a` with `build:all`, `package:vsix`, `test:vsix -- <path>`: `cogic-0.2.0.vsix`, **5,235,923 bytes**, **SHA-256 `05361d40d9fefc550a0c2f5996b197a1fb4cb813a201f2ab8b3ba94365a0ba57`**, 233 files, version 0.2.0, CHANGELOG dated 2026-12-10, entry point, export modules, 14 webview files incl. lazy WebGL chunks, CogicLoader SVG inlined in the webview CSS; no `.map`/e2e/docs/`.env`. The published file is exactly this VSIX (`vsce publish --packagePath`). It differs from the RC VSIX (`3d5e2ceb…`, 5,235,948 bytes) by the CHANGELOG date text and normal chunk-hash rebuild |
| Pre-publish smoke (installed VSIX, Windows 11) | fidelity 61 PASS / 0 FAIL; `smoke-vsix` 7 PASS; CSP violations 0 |
| Marketplace | https://marketplace.visualstudio.com/items?itemName=ppsssj.cogic — gallery API lists 0.2.0 (2026-12-10) only; description, Changelog asset (0.2.0 dated), repository link correct; the README asset's 26 GitHub links (13 media/sample files and docs) all return 200 from `main` (`raw/HEAD`). I did not look at the rendered Marketplace page in a browser |
| Marketplace install check | `code --install-extension ppsssj.cogic@0.2.0` into a fresh extensions dir, run without a dev path: Generate, Graph Debugger entry, Architecture Health, Analysis Report export, privacy scan, CSP: **7 PASS** (`marketplace-install-smoke-windows.json`) |
| GitHub Release / tag | https://github.com/ppsssj/Cogic/releases/tag/v0.2.0 — tag `v0.2.0` on `ef26a8a` (the commit the shipped package was built from; the verified CI commit `2090e34` is its docs-only ancestor), VSIX attached |
| Branches | `feat/p21a-system-stability` and `feat/p22-unified-graph-debugger` were fully contained in `main` with no open PR based on them and were deleted from the remote. Other branches, worktrees and evidence were not touched |

## Deviations
- The tag points at `ef26a8a`, not `2090e34`, because the shipped package was built from `main`.
- This report was pushed straight to `main` (docs only) after the release, not through a PR.
- The CHANGELOG release date was committed to #115 just before its merge (docs-only).

## Residual risks and backlog (accepted)
8 failing legacy diagnostic harnesses (unverified), React Flow F6 interaction checks, unsaved-buffer / multi-root / submodule only unit-tested, macOS unverified, Windows one-machine smoke, large real projects and long sessions unmeasured, Runtime-cancel cause unproven, older README GIFs show the pre-Export toolbar icon. Full list: `docs/p25/MAINTENANCE_BACKLOG.md`, `P25_RELEASE_CANDIDATE.md`.

## Feature freeze
From 0.2.0, no new Cogic features. Scope: user-reported defects, stability and compatibility, reproducible performance problems, security and privacy, test maintenance. New ideas go to the backlog only. The website, SEO and FSE research are separate projects.
