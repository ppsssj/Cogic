# Large graph, formal run (WebGL): fixed vs D2 on this PC

Harness `e2e/b7-adaptive/large-graph-formal.mjs` + `large-graph-batch.sh` (Playwright-Electron, one run at a time, alternating policies, 3 repetitions each), summary tool `comp-s3-tools/summarize-perf.cjs`, full table `large-graph-formal-summary.md`. Numbers are for THIS PC only and are not compared with the lab PC. Display cadence is 60 Hz (a frame is 16.8 ms), so p95 of 16.8 ms means "no slower than the display".

## Conditions
- Workspaces: the 650-node generator project (`e2e/dataflow-motion/make-fixture.mjs`, root `main.ts`, Depth 3; all open = manual Symbol view: 363 drawn nodes, 297 cards, 1266 relations) and Hono `cd50668` (root `hono-base.ts`, Depth 2; all open: 171 nodes, 151 cards, 517 relations).
- Policies: `fixed` (default) and `adaptive` + `fixedGeometry d2`. Same window size, same settings, same machine, same sequence of operations.
- Measured per operation: frame intervals (rAF sampler: p50/p95/p99/max, frames over 33 and 100 ms), long tasks, main-thread script/layout time (page target), GPU and renderer process CPU (`app.getAppMetrics`), the scene's own build timings (`__cogicWebglStats`), the heap after a forced GC (CDP `HeapProfiler.collectGarbage`), and geometry integrity (card overlaps, edge-end gap, label overlaps).
- Operations: Fit, wheel in/out x30, pan, enter the all-open Symbol view, layer switches, D2 Show / Hide / Single and Multi Focus Detail / release / 8 rapid clicks, then 4 rounds x 30 show/hide (D2) or view toggles (fixed) with a GC after each round.

## Runs that were discarded (kept, not hidden)
1. The first batch (`perf-contaminated-start-focus`): the harness's start click at the canvas corner selected, showed and focused a group under D2 (the group geometry fills the corner), so D2 started with a Focus and drew 302 instead of 1266 relations. Harness error, not a product defect (the start state is now cleared before measuring).
2. `p650-d2-r3` of the second batch (`perf-invalid-p650-d2-r3-throttled`): every operation, even the pan, shows ~1 s frame intervals (page rendering throttled by the OS/window state); no frame-time information; repeated, the repeat is the run used.

## Results (3 valid runs per policy; median and [min-max])
650-node project (full table in the summary file):
- Common operations: Fit 16.9 ms max in both; wheel 30 steps: fixed p95 16.8-33.3, D2 16.8-33.3; pan 17 ms max in both.
- Layer switches (all open): max frame fixed 50-100 ms, D2 100-134 ms (enter Symbol: fixed 100 [83-117], D2 117 [117-133]; view file 84 vs 117; view symbol 67 vs 133); frames over 100 ms in total across 3 runs: fixed 1, D2 7 (all layer switches). Long tasks 64-113 ms vs 85-151 ms.
- D2-only operations: Show group max 100 [100-117], Single Focus 50, Multi Focus 17, release 83 [83-100], Hide 100, 8 rapid clicks 67; no sustained slow frames.
- Heap after GC: 75 MiB at start and end for both; four rounds of 30 operations: flat at 75 for both (three runs each).
- GPU process CPU (max over operations): fixed 2.7 %, D2 3.2 %.
- Scene build time of the edges (all open): fixed 44.7 ms, D2 39.2 ms; node build 1.1 vs 0.4 ms.
- Integrity: 297 cards, 0 overlaps, edge-end gaps up to 9.5 px (fixed) and 5.2 px (D2) all open; D2 Single/Multi Detail: 0 overlaps, edge-end gap 3.6 px; after release the cards are back (0 overlaps).

Hono (all open 151 cards):
- No frame over 50 ms in any common operation for either policy; no frame over 100 ms anywhere; p95 16.8 ms everywhere; no long tasks.
- D2 operations: Show 17 ms max, Focus Detail 17, release 17, Hide 17, rapid clicks 17-33 ms.
- Heap 76 MiB flat for both over four rounds x 30 operations.
- Edge build 16.4 ms (fixed) vs 3.3 ms (D2); GPU process CPU 1.8 % vs 2.7 %.

## Reading
- Hono: no difference between the policies that this harness can see.
- 650 nodes: the same frame-time class for pan, zoom and D2's own operations. D2's layer switches have a larger worst frame (about 117-150 ms against 67-117 ms), a few frames over 100 ms, and slightly more long-task time; they are single events of a layer change, not a sustained slowdown. No memory growth.
- What was not measured: a separate layout-time and routing-time number per operation (the scene exposes build times and counters only; the refiner runs in idle slices), GPU memory/textures, an all-open state with member rows (the earlier P18 expanded 650 state of 659 drawn nodes), and run-to-run variance beyond three runs. The earlier pilot (`LARGE-GRAPH-PILOT.md`) is superseded by this run but kept.
- Product defects found by this run: none. (The 302-relation state was the harness's stray Focus.)
