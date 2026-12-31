# AGENTS.md — Cogic (VS Code extension: code graph visualisation)

Read this first, then `STATE.md` (what is in flight). Owner reports are written in Korean; code, commits and PRs in English.

## Repository map
- `src/` extension host: `analyzer/` (TS analysis, builds the graph), `shared/` (pure modules used by host AND webview: edge routes, labels, semantic zoom, props label), `panel/`, `graphDebugger/`, `runtime/`, `test/` (mocha tests).
- `webview-ui/` React app: `src/components/` (CanvasPane, Inspector, AggregatePanel), `src/webgl/` (PixiJS scene, the default renderer), React Flow = compatibility renderer.
- `e2e/` Playwright Electron scripts (real VS Code Host). `scripts/` build, package, test runners. `docs/` records.
- Data contract: `src/shared/protocol.ts` (`GraphPayload`). Do not change the analyzer or `GraphPayload` unless the task says so.

## Commands
- `npm ci && npm ci --prefix webview-ui` once.
- `npm run check:pr` = what the PR check runs: `lint:all`, `build:all`, `test:pure` (about 90 s, no VS Code needed).
- `npm run test:pure` pure tests only. `scripts/pure-tests.json` records the 4 known host-only files and the passing tests per file; the check fails on an unexpected `vscode` dependency, any skipped test, fewer tests than recorded or a missing file. After adding tests: `node scripts/run-pure-tests.mjs --update-baseline`. `npm test` = full suite in a VS Code Host (heavy, run before a feature PR is marked ready).
- Lint baseline: 0 errors; warnings 93 (extension) and 7 (webview). Do not add warnings.
- Hidden settings used for product checks: `cogic.experimental.semanticZoomPolicy: "adaptive"`, `adaptiveParams.fixedGeometry: "d2"`, renderer `webgl` (default; `reactflow` is the compatibility renderer).

## Verification levels (use the lightest that proves the change)
1. PR check (CI, automatic): lint, build, pure tests.
2. Host tests: `npm test` (697+ tests). Heavy; not in CI.
3. Screens: real extension through the Playwright Electron scripts in `e2e/`. Required for any user-visible change, with Before/After in the same project, settings, zoom and camera. WebGL and React Flow are both checked when a change touches drawing. The one-command screen check is `npm run verify:screens` (introduced by its own PR; until it is merged use `e2e/b7-adaptive/`).
- Never drive the real OS mouse or keyboard (no screen-coordinate automation). Use the Playwright harness. Ask first if it is unavoidable.
- Heavy checks (performance runs, Host suites, many screenshots) need the owner's approval first; check resources (free memory, one Electron host at a time).
- A check that was not run is reported as NOT_RUN, never as PASS. Do not mark unknown numbers as 0.

## Protected (never modify)
- Tag `v0.3.0`, the frozen VSIX, and branch `main` (no merge to main, no version bump, no Marketplace publish without the owner).
- Research records and raw data: `docs/thesis-experiments/**`, `experiments/**`, frozen results named in `docs/post-study/**` (new post-study records are added, old ones are not rewritten), survey build.
- Hand-over documents `P16_HANDOFF.md`, `P17_HANDOFF.md`, `P18_HANDOFF.md`, `P18I_HANDOFF.md`, `docs/**/HANDOFF.md`: keep as they are.
- Existing behaviour to protect in every change: Adaptive + D2 + WebGL baseline, Semantic Zoom (Folder/File/Symbol layers, layer pinning, Alt/Ctrl zoom), View menu without Detail, Focus Detail, node layout and edge routes, Inspector navigation, exports.

## Branches and PRs
- Development branch: `feat/post-study-preparation`. Open PRs into it. `main` is not a target.
- Separate PRs for environment/tooling and for product features. One purpose per PR, small diffs, no drive-by refactors.
- Visual changes: open as Draft and attach Before/After evidence; merge only after the owner approves the screens.
- Do not edit frozen files to make a check pass. Fix the cause or report the failure with the output.

## Conventions
- TypeScript strict. Put logic that both host and webview need in `src/shared/` as pure functions with tests in `src/test/` (these also run in `test:pure`).
- Webview code must not import from `vscode`. Tests that need `vscode` run only in the Host (they are skipped by `test:pure`).
- Commit messages: `type(scope): summary`, then why. No secrets, no generated output (`out/`, bundles) in commits.
- Privacy: do not send project or personal details to outside services.

## Where things are
- Status of the post-study line: `docs/post-study/POST-STUDY-STATUS.md`, baseline `docs/post-study/BASELINE-FINAL.md`, known limits `docs/post-study/KNOWN-LIMITS-RECHECK.md`.
- Q3 JSX props label modules: `src/shared/jsxPropsProjection.ts`, `jsxPropsLabel.ts`, `jsxPropsEdgeLabel.ts`; WebGL in `webview-ui/src/webgl/scene.ts`; React Flow in `CanvasPane.tsx`.
