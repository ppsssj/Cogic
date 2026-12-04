# P18-C3A2 — Performance and cache

## Timing model (refined mode)

| moment | what the user sees | cost |
|---|---|---|
| state shown | **canonical routes at once** (first usable view) | none added: the refiner only records the edge |
| idle slices (8 ms every 16 ms) | still canonical | candidates per edge (reuse / detour / search with simplification) |
| batch (one slice) | still canonical | **selection (G2) + nudging over all edges of the state, synchronous** |
| swap | final routes, **once** | one edge rebuild |

**No per-frame work.** The WebGL scene only looks up the final route (one map lookup), and never during a P17-F
transition.

## Live (isolated VS Code, refined, Symbol; refiner stats in the profile-only snapshot)

| graph | edges | candidate refine (sum) | max single edge | **max idle slice** | **select + nudge batch** | state created → swap | first draw after Generate |
|---|---|---|---|---|---|---|---|
| anchor-fixture | 32 | 8 ms | 2.2 ms | 10 ms | 9 ms | 54 ms | 0.9 s |
| demo-d2 | 37 | 11 ms | 3.1 ms | 16 ms | 13 ms | 58 ms | 0.9 s |
| hono-context | 198 | 234 ms | 13.4 ms | **198 ms** | 192 ms | 871 ms | 8.9 s |
| query-client | 254 | 77 ms | 2.3 ms | **208 ms** | 198 ms | 438 ms | 6.8 s |
| typeorm (holdout) | 319 | 93 ms | 1.8 ms | **790 ms** | 787 ms | 1,102 ms | 46.2 s |
| excalidraw-scene | 138 | 78 ms | 3.0 ms | 56 ms | 49 ms | 294 ms | 5.6 s |
| synthetic-650 | 130 | 42 ms | 1.4 ms | 47 ms | 46 ms | 199 ms | 1.8 s |
| vite-server | 884 | 1,772 ms | 35.4 ms | **1,625 ms** | 1,623 ms | 6,258 ms | 29.3 s |

First draw includes the workspace analysis; it is not routing time. typeorm's analysis is slow in this environment.

## The 8 ms idle budget is not kept by the batch

**This is a defect to fix before any default change.**
- **Candidate refinement respects the budget.** One edge can overrun it by its own cost (≤ 35 ms on vite).
- **The selection + nudging batch is one synchronous task:** 9–198 ms on small and medium states, **787 ms on
  typeorm and 1,623 ms on vite.**
- During that task the webview cannot paint. **A visible pause at the moment of the swap** is likely on large or dense
  states. It is a one-time pause per state, not a per-frame cost.

**Cause**
- `selectRoutes` counts crossings of every candidate against the whole state (crossing grid).
- `nudgeSelected` validates every nudged route against the final set.
- Both run in one call.

**Fix (not done in this phase)**
- Run selection in id-order chunks across slices; its state (the crossing grid) is resumable.
- Nudge channel groups in chunks.
- Keep the single swap at the end, so routes still change once.

## Lab cost per state (all phases, one call; `raw/lab/raw-c3a2/*.json` `ms`)

| graph | R3 | R3q (simplify + G2 + nudge) |
|---|---|---|
| hono-context | 1.2 s | 0.9 s |
| query-client | 2.9 s | 2.0 s |
| synthetic-650 | 4.8 s | 5.0 s |
| vite-server | 19.9 s | 14.7 s |

The lab refines **every** edge of the full Symbol state (all groups open). Live states are smaller: default views
collapse non-root folders.

## Cache and invalidation (verified)

| item | result |
|---|---|
| a state's candidates kept across levels when boxes are equal | Detail ↔ Symbol: 37 / 37 kept (live) |
| level change with different boxes | candidates recomputed (kept 0), one new batch (live) |
| Edge Focus / Multi-Focus (drawn subset) | no new batch; after Multi-Focus the 37 Symbol routes are **identical** to the reference (live) |
| return to a state | identical routes (live: levels, depth, root) |
| selection / nudging staleness | re-run as one batch per state; an old refiner object is replaced and never drawn |
| renderer recovery | refiner owned by CanvasPane, survives the scene (not re-tested live in this phase) |

**Memory**
- One candidate per known edge plus the last batch's maps.
- Released with the refiner on a state change or mode change.
- Lab peak RSS per graph process: in `raw-c3a2/*.json`.
- **Long-session memory was not measured.**

## The P18-C1 transition item stays open

- **650-node edge rebuild p95: 25.8 ms vs the 10 ms target.**
- Not re-measured in this phase. Routing does not run during transitions, and the transition code path is unchanged.
