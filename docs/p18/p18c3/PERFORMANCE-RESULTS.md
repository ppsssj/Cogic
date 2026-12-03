# P18-C3A — Performance

## Where routing cost goes

**Not in transitions.** During a P17-F transition the WebGL scene does not ask the refiner (`!this.trans`), so
transition frames do exactly the P18-C1 work.
- The only added per-edge cost is a null check.
- The P18-C1 transition numbers (650 nodes: rebuild p50 19.4 ms, p95 25.8 ms, p99 34.8 ms; target p95 ≤ 10 ms, **not
  met**) are therefore not expected to change.
- **They were not re-measured in this phase** (see "Not measured").

**In static rebuilds** (after a state change):
- refinement runs within a **6 ms budget per frame**;
- the rest is queued and drained in **8 ms idle slices every 16 ms**;
- each slice that changed routes triggers one edge rebuild (routes "settle" after the state is shown);
- cached routes cost one key comparison.

## Lab cost per state (all edges refined at once; single thread, each graph alone)

| graph | edges | R3n total (Symbol) | per edge (mean) | of which search-heavy |
|---|---|---|---|---|
| hono-context | 659 | 475 ms | 0.72 ms | 320 searched edges |
| query-client | 912 | 680 ms | 0.75 ms | 318 |
| excalidraw-scene | 626 | 689 ms | 1.10 ms | 257 |
| synthetic-650 | 1,266 | 1,893 ms | 1.50 ms | 712 |
| vite-server | 4,752 | 5,338 ms | 1.12 ms | 941 |

The first search implementation (linear open list) was 4–17× slower: Hono 2.4 s, holdout 11 s. Binary heap, a free-edge
cache and lower caps (70 coordinates per axis, 8,000 visited nodes) brought it down with the same quality.

## Live cost (isolated VS Code; refiner stats of the settled state; time spread over frames and idle slices)

| graph | Symbol refine ms (sum) | File refine ms | edges refined: detour / search | deferred to idle slices |
|---|---|---|---|---|
| anchor-fixture | 21 | 8 | 7 / 1 | — |
| demo-d2 | 27 | 20 | 7 / 5 | 57 (first state) |
| hono-context | 112 | 31 | 56 / 51 | — |
| query-client | 109 | 41 | 77 / 29 | — |
| excalidraw-scene | 109 | 41 | 30 / 21 | — |
| synthetic-650 | 67 | 65 | 30 / 15 | — |
| vite-server | 1,638 | 1,134 | 119 / 305 | — |

- **Live states are smaller than lab states:** the default views collapse non-root folders, so 130–884 edges are drawn
  vs 659–4,752 in the lab.
- **The worst live case is vite: about 1.6 s of refinement in total.**
  - It is cut into ≤ 6 ms in-frame work plus 8 ms idle slices, so frames stay responsive.
  - Routes keep improving for about 3 s after a vite state appears.
- **Max single-edge refine** (searched edge) is recorded in the snapshot (`maxEdgeMs`). The per-frame budget can overrun
  by one edge.

## Memory

- One entry per drawn edge (commands + hit lists + corridor) plus the obstacle index of the state.
- The index is rebuilt per state; the old one is released with its refiner.
- **Long-session memory was not measured** (see LIVE-VERIFICATION).

## Not measured

- **The P18-C1 transition benchmark** (650 nodes, all groups open: rebuild p50 / p95 / p99, frame times) was not re-run
  with hybrid routing. It is the C1 E2E harness (`e2e/dataflow-motion` check 16) and was not attempted in this phase.
  By construction transitions skip refinement, but **the 25.8 ms p95 item stays open and is not claimed as improved
  or unchanged by measurement.**
- Separate GC, tessellation and buffer-upload costs of the settle rebuilds (the P18-C1 breakdown exists in
  `stats.transitions.breakdown` but only for transition frames).
