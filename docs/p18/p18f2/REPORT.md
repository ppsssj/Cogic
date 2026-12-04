# P18-F2 research report

**STRUCTURAL_NOT_RECOMMENDED for the tested interpolation candidate.** Same endpoint command topology was common on expanded synthetic-650 (1,232/1,266 Symbol edges) but much less representative of demo and vite. The bounded CPU prototype failed its preregistered 0.5px intermediate centreline gate on 14/632 synthetic, 4/9 demo and 129/386 vite cubic cases. These are offline equal-anchor-progress comparisons using actual endpoint snapshots, not captured intermediate Webview frame comparisons.

The existing Pixi/WebGL renderer has custom shaders, attributes, uniforms and in-place buffer updates; the live Webview exposes WebGL 2, instancing and a timer-query extension. No actual GPU execution time or candidate frame performance was measured. S2/S3, resource/interaction lifecycle tests, visual before/after transition and independent holdout were not run after S1 failed. The inherited 10ms target remains unmet in historical S0 measurements; no product change is recommended.

See `STRUCTURAL-PIPELINE-AUDIT.md`, `EDGE-CLASSIFICATION.md`, `EXPERIMENT-PROTOCOL.md`, `GEOMETRY-VALIDATION.md` and `BENCHMARK-RESULTS.md` for evidence and limits. The current product source remains unchanged.

Checks: `npm test` passed 363 tests and included lint; `npm run build:all` passed the strict TypeScript/Vite build. The prototype passed a separate `tsc --noEmit --strict --skipLibCheck --target ES2022 --module commonjs --moduleResolution node` check. Python classifier compilation and snapshot JavaScript syntax checks passed. No full E2E was rerun after the initial geometry stop.
