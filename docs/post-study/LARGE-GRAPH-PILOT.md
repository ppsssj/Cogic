# Large-graph pilot (WebGL): fixed vs D2, 650-node generator project, THIS PC only

Not a full large-graph validation. Fixture: `e2e/dataflow-motion/make-fixture.mjs` (8 folders x 6 leaves x 6 functions, 57 files), root `src/main.ts`, Depth 3, default state (groups collapsed). Harness `e2e/b7-adaptive/large-graph-pilot.mjs` (Playwright-Electron; a rAF sampler and a long-task observer in the webview). One run per policy, no repetition, no forced GC. No comparison with the lab PC's earlier numbers is made.
Raw: `perf650-fixed-pilot.json`, `perf650-d2-pilot.json`.
Sampler note: the sampler loops of earlier measurements are not stopped, so frame counts and p50 of later rows are not meaningful; p95, max, frames over 33 / 100 ms and long-task time are.

| operation | fixed: max ms / >33 / >100 / long tasks | D2: max ms / >33 / >100 / long tasks |
|---|---|---|
| Fit Graph | 18.4 / 0 / 0 / 0 | 18.9 / 0 / 0 / 0 |
| view Folder | 21.7 / 0 / 0 / 0 | 35.3 / 1 / 0 / 0 |
| view File | 72.1 / 2 / 0 / 64 ms | 88.4 / 1 / 0 / 62 ms |
| view Symbol | 139.3 / 2 / 2 / 222 ms | 122.1 / 2 / 1 / 135 ms |
| view File (back) | 108.1 / 2 / 1 / 172 ms | 70.3 / 2 / 0 / 58 ms |
| view Folder (back) | 51.6 / 1 / 0 / 53 ms | 34.5 / 2 / 0 / 0 |
| wheel in x30 | 71.9 / 7 / 0 / 53 ms | 70.3 / 2 / 0 / 52 ms |
| wheel out x30 | 53.5 / 10 / 0 / 52 ms | 53.6 / 3 / 0 / 54 ms |
| pan | 24.6 / 0 / 0 / 0 | 18.4 / 0 / 0 / 0 |
| D2 show group (350 ms wipe + camera) | - | 36.3 / 2 / 0 / 0 |
| D2 Single-Focus / Multi-Focus / release | - | 18.8 / 18.5 / 52.9 ms; 0 or 3 slow frames; no frame over 100 ms |
| D2 hide group; rapid show/hide x6 | - | 87.0 ms; 70.5 ms (10 frames over 33 ms in 10.8 s, 170 ms long tasks) |

Reading (no more than the numbers allow): on this default-state graph the two policies have the same frame-time class (p95 about 18 ms, i.e. the display rate); the slowest single frames (Symbol switch 122-139 ms, one frame over 100 ms in each) are of the same size. D2's own operations (Show/Hide with the wipe, Focus Detail) produced no frame over 100 ms.
Memory (`performance.memory`, no forced GC): fixed 25 MiB after generation, 125 MiB after the shared operations; D2 103 MiB after generation, 176 MiB after the shared operations, 365 MiB after 26 further show/hide clicks. D2 holds more heap before collection (every layer's geometry is built on the Symbol layout). **Follow-up with a forced GC** (`e2e/b7-adaptive/d2-heap-gc-smoke.mjs`, CDP `HeapProfiler.collectGarbage` on the page target, same 650 project, D2): after GC the heap is 74 MiB, then 75, 75, 75, 75 MiB after each of four rounds of 30 show/hide clicks (120 clicks). The ~190 MiB growth seen earlier was collectable garbage, not retained memory. Caveats: one run; the page target's heap (the webview frame shares its process here, so it is included but not separated); GPU memory and textures are not measured.

## Not done (stated, not passed)
- The all-groups-open 650-node state and Hono (`C:\dev\work\hono-w2`, commit cd50668): only the analyzer side was run (COMP-S3 comparison); no WebGL run.
- Layout / routing time split, GPU and CPU usage, texture creation cost, repeated runs for variance.
- No performance claim against fixed or against the lab PC is made.
