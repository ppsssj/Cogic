# P18-C3C handoff

## State at the end of C3B

- **Branch** `feat/p18c3b-local-layout` (draft PR onto #95). Commits:
  1. resumable select + nudge batch (Phase 1);
  2. §13 header obstacle model;
  3. local-layout lab and docs.
- **Product behaviour.**
  - Default routing is unchanged (`canonical`).
  - `refined` now runs its batch in resumable steps and models headers where they are drawn.
  - No node moves anywhere.

## What C3C should take on, by expected value

1. **Overlap and bends of refined routing.** These are the main costs left: overlap +8 … +254 % against canonical
   live, bends ×1.5–17.
   - Both come from detours sharing the same few free channels.
   - Local node moves did not reduce them (Lopt-R3q overlap within 2 points of L0-R3q).
   - **Candidates:**
     - channel-aware detour costs in `orthogonalRoute` (penalise cells already used by selected routes);
     - a lane count proportional to the channel width;
     - merging parallel detours into bundles with one shared trunk.
2. **The remaining long steps of the batch.**
   - The lane placement of one channel scans all placed runs per run. Use an interval tree, or yield inside the scan.
   - The validation of one long route.
   - Lab vite full graph: one 108 ms step. Live it is ≤ 15 ms so far.
   - Also **separate the swap frame** (route-key rebuild, GPU mesh rebuild) with a renderer timer.
3. **Header width in the obstacle model.**
   - C3B uses each header's width upper bound (min(90 %, 520 px)).
   - Passing the drawn header boxes from the renderer (WebGL `headerBox`, the React Flow DOM) would remove the
     over-blocking. It needs a small interface: the refiner takes an optional header box map.
4. **Local layout: only if (1) does not suffice.**
   - Single local moves gave 0 … −10 % through-node at R0. They are effective only where a route bus rides a card
     border (typeorm-select-qb).
   - A cheaper and more targeted product version: **detect "bus on border" coincidences** (a canonical trunk within
     the inset of an unrelated card's border) and nudge the bus, not the card. This is routing, not layout.

## Interfaces available

- **`selectAndNudgeSteps` / `selectRoutesSteps` / `nudgeSelectedSteps` / `nudgeChannelsSteps`** (generators) and
  `drive`. Any new batch stage should be a generator inserted into `selectAndNudgeSteps`, so the refiner stays
  resumable.
- **`RouteRefiner.stats`:** `batchSlices`, `batchWorkMs`, `maxStepMs`, `restarts`, `slicesOver8`, `slicesOver50`.
- **Lab:**
  - `c3b-local.ts` (local moves, incremental Δ, 2×2, SVG);
  - `c3b-batch.ts` (sliced vs sync equivalence);
  - `analyze-c3b.py`, `make-c3b-playground.py`.
- **Live:**
  - `c3-live.mjs` waits for each view's swap and records long tasks and frame gaps;
  - `c3b-typeorm-probe.mjs` lists the live obstacle each through-node edge hits;
  - `c3b-header-check.mjs` compares the drawn headers with the model.

## Open items (not verified in C3B)

See REPORT.md, "Unverified".
