# P18-C3B Phase 1 — the refined routing batch, resumable

## Defect (C3A2)

Once every candidate was refined, `RouteRefiner.drain` ran `selectRoutes` and `nudgeSelected` as one synchronous call
over all known edges. Measured in C3A2: hono 192 ms, query 198 ms, typeorm 787 ms, vite 1,623 ms in a single task.

## Change (commit fccb382)

- `selectRoutesSteps`, `nudgeChannelsSteps`, `nudgeSelectedSteps` and `selectAndNudgeSteps` (`src/shared/obstacleRoute.ts`)
  are generators. They do the same work in the same order and yield between units:
  - each edge entered into the crossing grid;
  - each guard decision, in the existing edge-id order, with the same grid state;
  - each route scanned for channel runs;
  - each run placed in a lane. A large channel is split per run, not per channel;
  - each route rounded and checked;
  - each validated nudge.
- `selectRoutes`, `nudgeChannels` and `nudgeSelected` are now thin wrappers that drive the generator to the end
  (`drive`), so the lab, the tests and `routeBatch` keep their results.
- **Refiner.** `drain(budget)` advances one job (`selectAndNudgeSteps`) step by step until the slice budget is used up.
  The job's output fills in place, and nothing is drawn from it until the job completes. Then:
  - **exactly one swap**, the same as before;
  - **canonical routes stay drawn** until then.
- **Stale states.** The job records the refiner's `version`. An edge first seen while the job runs bumps the version.
  The finished job is then discarded (`restarts`) and a new one starts. A partial or stale result is never drawn.
- **Cancellation.** A new layout state builds a new refiner (`next()`), and the old one's job is dropped with it.
  Nothing is wrapped in a Promise or a timer: the same 8 ms / 16 ms idle scheduler runs it.
- **New statistics:**
  - `batchSlices`, `batchWorkMs` (compute time) against `batchMs` (wall time to the swap);
  - `maxStepMs`;
  - `slicesOver8`, `slicesOver50`;
  - `restarts`.

## Equivalence

- **Unit test** (`p18c3Routing.test.ts`, "C3B resumable batch"):
  - stepping one unit at a time gives the same `final`, `decisions` and `outcomes` as `routeBatch` (deepStrictEqual);
  - the refiner swaps once, after more than one slice.
- **Lab** (`layout-lab/src/c3b-batch.ts` → `raw-c3b/batch.json`): the refiner run in 8 ms slices against the synchronous
  `routeBatch` on 8 graphs. **Routes are identical for every edge on every graph, with one swap.**

| graph | edges | identical | sync ms | sliced work ms | slices | slice p50 / p99 / max ms | slices > 8.5 ms | > 50 ms | max step ms | max candidate ms |
|---|---|---|---|---|---|---|---|---|---|---|
| anchor | 40 | yes | 55 | 24 | 3 | 8.3 / 10.3 / 10.3 | 1 | 0 | 2.9 | 2.6 |
| demo-d2 | 64 | yes | 52 | 34 | 5 | 8.0 / 8.4 / 8.4 | 0 | 0 | 1.2 | 2.3 |
| hono | 659 | yes | 1,036 | 978 | 111 | 8.5 / 11.9 / 11.9 | 58 | 0 | 9.0 | 8.9 |
| query | 912 | yes | 2,340 | 2,346 | 241 | 9.0 / 16.4 / 17.8 | 159 | 0 | 13.1 | 11.6 |
| typeorm | 503 | yes | 2,602 | 2,577 | 197 | 13.1 / 31.2 / 31.5 | 160 | 0 | 24.6 | 7.3 |
| excalidraw | 626 | yes | 2,350 | 2,392 | 207 | 10.2 / 24.0 / 27.5 | 168 | 0 | 25.5 | 12.9 |
| synthetic-650 | 1,266 | yes | 5,309 | 5,097 | 490 | 9.5 / 18.8 / 23.0 | 360 | 0 | 17.7 | 14.5 |
| vite | 4,752 | yes | 16,506 | 16,323 | 1,397 | 9.6 / 30.7 / 53.7 | 1,066 | **1** | **50.0** | 16.8 |

**Rerun after the §13 header fix** (`raw-c3b/batch.json`, which replaces the table above as the final file).
- **Identical again on all 8 graphs**, with one swap each.
- **The steps got longer**, because the corrected model gives more detours and longer channel runs:

| graph | max slice ms | max step ms | slices > 50 ms |
|---|---|---|---|
| anchor | 8.7 | 2.3 | 0 |
| demo-d2 | 9.9 | 1.5 | 0 |
| hono | 13.4 | 6.6 | 0 |
| query | 37.4 | 37.4 | 0 |
| typeorm | 35.8 | 32.4 | 0 |
| excalidraw | 30.8 | 23.7 | 0 |
| synthetic-650 | 19.7 | 14.5 | 0 |
| **vite** | **110.4** | **108.1** | **1** |

- **The resumable batch removes the whole-batch task but not every long step.**
  - On the full headless vite graph one step still takes 108 ms.
  - It is the lane placement of one huge channel, which scans every placed run, or the validation of one very long
    route.
  - The next refinement is to split those inner loops too.
- **Live, the states are smaller.** The max step was 15.2 ms, and there were no long tasks
  (STABILITY-AND-PERFORMANCE.md).

Lab times are Node on the full headless graph, including refinement, so they are larger than the live state's batch.

**Reading.**
- **The 8 ms target is not met strictly.** A slice ends after the step that crosses the budget, so a slice is 8 ms
  plus one step.
- **The largest single steps:**
  - nudging validation of one long route: up to 25 ms on typeorm and excalidraw;
  - one vite step of 50 ms, the lane placement of a very large channel run against all its placed runs, O(n) per run.
- **The C3A2 35 ms single candidate** (vite) is 16.8 ms max here and 9.8 ms live. It is now below the largest batch step.
- **Total compute is unchanged:** sliced work equals sync work within noise. Splitting does not make it faster, it
  only spreads it.

## Live (VS Code, WebGL, Symbol → File)

From `c3-live.mjs`:
- a PerformanceObserver(`longtask`) in the webview;
- the largest gap between animation frames while the mode settles;
- the refiner statistics.

The final rows are in STABILITY-AND-PERFORMANCE.md. First run (before the header-model fix):

| graph | mode | long tasks > 50 ms | max frame gap ms | settle ms | max slice | max step | batch slices | batch wall ms | batch work ms |
|---|---|---|---|---|---|---|---|---|---|
| hono | canonical | 0 | 25 | 247 | — | — | — | — | — |
| hono | refined | 0 | 18 | 1,509 | 16.5 | 12.0 | 18 | 439 | 154 |
| query | refined | 0 | 18 | 1,527 | 15.7 | 10.7 | 28 | 713 | 256 |
| typeorm | refined | 0 | 28 | 3,025 | 25.0 | 24.9 | 79 | 2,234 | 923 |
| vite | refined | 0 | 42 | 9,069 | 19.6 | 16.6 | 168 | 4,501 | 1,674 |

C3A2 had single synchronous batches of 192, 198, 787 and 1,623 ms on these graphs. Under Phase 1:
- **no long task above 50 ms** was observed in the webview while refined settled;
- the worst frame gap was 42 ms (vite), against canonical's 19–25 ms.

**The final swap** (one `serial` bump → scene rebuild of the route keys → GPU mesh rebuild) is not separated from the
other frame work by these probes. It falls inside the max frame gap. A per-phase split of the swap frame needs a
renderer timer and was not added (see the open items in REPORT.md).
