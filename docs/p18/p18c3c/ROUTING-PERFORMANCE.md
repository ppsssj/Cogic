# P18-C3C Phase 1 — remaining batch bottlenecks, header model, swap frame

Commit `85ee899`. Raw data: `raw-phase1/`.

## Where the long units were

`layout-lab/src/c3c-steps.ts` times every resumable unit of the refined batch (each yield is labelled). Before C3C,
on the full headless graphs:

| graph | batch work ms | crossing-count work ms | max unit ms | units > 8 ms | refine max ms (one candidate) |
|---|---|---|---|---|---|
| vite | 10,606 | 8,472 (80 %) | 71.9 (`validate`) | 409 | 27.5 |
| typeorm-em | 1,956 | 1,894 | 35.3 (`decide`) | 102 | 12.7 |
| query | 1,658 | 1,512 | 16.9 | 10 | 11.4 |

**Lane placement was not the problem** (max 0.03 ms). The guard decisions (`decide`), the validation of a nudged
route (`validate`) and the grid entries (`grid`, `ngrid`) were all dominated by one thing: **`CrossingGrid`**.
- **Repeated pair tests.** A segment met the same other segment again in every 128 px cell they share, and tested it
  again each time.
- **Slow removal.** `remove()` re-filtered every touched cell array whenever a selected route replaced its canonical
  one.
- **GC pauses.** Millions of `[id, j]` tuples caused 15–21 ms scavenge pauses while the grid was built (`--trace-gc`).

## Change

The crossing grid was rewritten (`src/shared/obstacleRoute.ts`):
- **Packed cells:** each cell is a packed number array of (route slot, segment, version, check stamp).
- **O(1) removal:** removing a route makes its entries stale by version.
- **One test per pair:** a per-segment stamp tests each pair once.
- **Resumable:** `crossedSteps` and `setSteps` stop after `WORK_CHUNK` = 6,000 cell visits or entries. The hot loops
  are plain functions; the generator only resumes them, because the loop running inside a generator was measurably
  slower (V8).
- **Guard decisions and validations** yield between their checks and inside their crossing counts, in the same order
  and with the same short-circuits.

**Equivalence.**
- **Against C3B (176fe6f):** the final routes are hashed per graph and are **identical on 9 / 9 graphs**. Sliced equals
  synchronous on every graph, with one swap each (`raw-phase1/old`, `raw-phase1/new`).
- **Unit test:** the packed, versioned, stamped grid counts exactly what a brute-force pair test counts, after
  replacements and removals.

**After the change:**

| graph | batch work ms (before → after) | crossing work ms | max unit ms | units > 8 ms |
|---|---|---|---|---|
| vite | 10,606 → 6,010 | 8,472 → 4,565 | 71.9 → 29.1 | 409 → 35 |
| typeorm-em | 1,956 → 948 | 1,894 → 905 | 35.3 → 9.3 | 102 → 1 |
| query | 1,658 → 972 | 1,512 → 863 | 16.9 → 23.1 | 10 → 2 |
| excalidraw | — → 1,053 | — → 944 | 15.6 | 2 |

**Synchronous `routeBatch`** (same machine, sequential runs):

| graph | C3B → C3C |
|---|---|
| hono | 704 → 453 ms |
| query | 2,251 → 1,512 ms |
| typeorm-em | 2,383 → 1,347 ms |
| excalidraw | 2,584 → 1,660 ms |
| synthetic-650 | 4,956 → 3,877 ms |
| typeorm-select-qb | 1,931 → 1,236 ms |
| vite | 16,138 → 12,613 ms |

**What remains above 8 ms:**
1. **Major GC of the lab process.** One vite step measured 211 ms. It coincides with a 125 ms mark-compact of a 1.6 GB
   heap: the lab holds the synchronous result and the refiner in one process. The webview's heap is far smaller, and
   the live long-task counts are below.
2. **One candidate's refinement** (R1 detour or R2 A*): up to 29.5 ms on vite (83 candidates > 8 ms), 7.9–16 ms
   elsewhere. A candidate is still one unit; splitting the A* was not done.
3. **A single segment** is never split. A very long segment over a dense area can exceed the chunk.

**The 8 ms slice target is therefore still not met in the strict sense.** It is met for the batch units on
typeorm-em, and missed by a few units elsewhere.

## Header obstacles at the drawn width

C3B gave header obstacles the upper bound of the width (min(90 %, 520 px)). It was safe, but it blocked a band that is
3–4× the drawn header:
- **Lab, upper bound vs a text-based estimate** (`raw-phase1/header-width.json`): through-node edges fall on 7 / 8
  graphs (hono 305 → 222) and crossings on 6 / 8, while overlap and length rise slightly.
- **An estimate could be smaller than the real header.** That is how the §13 regression arose, so the product does not
  use one.
- **The renderers report what they draw:**
  - WebGL: vnode `header.x + header.w`, after `rebuildNodes`;
  - React Flow: the header DOM's `offsetLeft + offsetWidth + transform + group border`, in the group's layout effect.
- **The SVG export** snapshots the React Flow DOM, so it equals React Flow.
- **Parity, live typeorm** (`raw-phase1/headers-webgl.json` vs `headers-rf.json`): all 14 headers equal within
  **0.03 px** (right edge), with left and top identical.
- **CanvasPane waits** for the widths of every displayed group before it builds the refiner. Canonical routes stay drawn
  meanwhile, so there is still one swap. After 1 s without them it uses the upper bound for the missing ones, and a
  later report builds the next refiner through `next()`, which carries unchanged candidates.
- **TypeORM after the change, live** (`raw-phase1/typeorm-live.json`): refined Symbol has **0** through-node edges and
  crossings of 15,451. No regression.

## Swap frame

The WebGL scene now records the frame that draws a refiner swap (`stats.swap`):
- the CPU edge rebuild (route keys, tessellation, mesh upload);
- the render submit;
- the whole frame.

`c3-live.mjs` reads it. **GPU raster time is not included**, because render submit returns before the GPU finishes. It
shows up as the next frame gap. The live numbers are in LIVE-VERIFICATION.md.
