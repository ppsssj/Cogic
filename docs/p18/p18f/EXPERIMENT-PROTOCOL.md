# P18-F — experiment protocol (fixed 2026-12-04T14:56+09:00, before any candidate was implemented)

**Build under test:** P18-E final (`bfd60cc`, VSIX `cogic-p18e-5`) = **B0**.
**Machine:** Windows 11, GT 710, 8 GB RAM; one VS Code review window at a time (CDP 9353). The E2E memory preflight is
never bypassed.

## 1. B0 re-measurement (same harness for every build)

| sample | procedure (probe) |
|---|---|
| **T650** transition | `probes/transition-bench.mjs`: synthetic-650, depth 3, every group opened through the keyboard controls, Esc ×2, Fit, Symbol. Plain pan / zoom; **5 × File ↔ Symbol** level changes (repeated 3 times); 6 group toggles. Per frame: rAF gap, the scene's transition rebuild delta / transition frames, long tasks, GC frames; the rebuild breakdown (anchor, route, tessellate, mesh, other). This is webgl-compare check 16 (the source of the 27.1 ms figure). |
| **HI** hit index / pointermove | `perf.mjs` (P18-E): vite File / Folder, synthetic-650 Folder, typeorm File: 400 synchronous pointermove dispatches; pan / zoom frame gaps; `edgeHit` stats. |
| **ACC** accuracy | `acc-levels.mjs` (P18-E oracle) H1–H4. |

**Cold / warm:** the first T650 level sample of a window is reported separately (JIT warm-up, first meshes); the
criteria use runs 2–3.

## 2. Criteria (kept from P18-C1 / P18-E; new ones marked new)

| id | criterion |
|---|---|
| **T1** | T650 transition edge rebuild per transition frame **p95 ≤ 10 ms** (runs 2–3) |
| **T2** (new) | T650 level-change frame gap p95 not worse than B0, and fewer long tasks than B0 |
| **T3** (new) | transitions keep correctness: endpoints exact on every motion frame (anchors are command end points), the last frame identical to the exact rest geometry (route key / tessellation equality check), arrows and labels from the final geometry |
| **H-build** | hit index full update ≤ 30 ms (sum of slices) on the largest states |
| **H-pm** | pointermove max ≤ 4 ms, p99 ≤ 1 ms |
| **H-acc** | H1 / H3 / H4 100 %; H2 a near edge 100 % and overlap reported 100 % — **without widening the tolerance or the ambiguity threshold** unless the H2 root cause shows the threshold is mis-measured |
| **H-mem** | hit index memory ≤ 20 MB |
| **R** | no new regression: unit tests, lint, typecheck, strict build, E2E equal to the P18-E baseline (React Flow renderer for the suites that read its DOM) |
| **UX** (new) | a candidate that lowers a stage time but delays when the result appears (e.g. skipping frames, deferring geometry) is not counted as an improvement |

## 3. Candidates (each a switch, so each is measured alone on B0 and in the planned combinations)

| id | candidate | expected effect | risk |
|---|---|---|---|
| **A1** | motion tessellation writes into the edge's previous vertex array when the point count is unchanged (no per-frame Float32Array allocation) | less allocation / GC in transitions | a stale array shared with a chunk |
| **B1** | zoom-aware motion subdivision: per transition, each curve's segment count from a screen-space error bound (≤ 0.5 px chord error at the transition's smallest zoom, 2 … 12), fixed for the transition (stable vertex counts → in-place chunk updates) | fewer points to tessellate and upload | visible faceting during motion |
| **C1** | hit index: a pointer query never forces the full sync; it queries the index with only up-to-date entries accepted (index key = current route key); edges not yet re-indexed are temporarily not hittable | pointermove max | a short window where a just-moved edge cannot be hovered |
| **C2** | hit index build: fewer allocations (cell list reuse; bounds from the strip) | build time | — |
| **D1** | shared per-frame work budget: idle work (hit sync slices) yields when the frame already spent ≥ 8 ms on rebuild / refine | fewer long frames after transitions | later hit availability |

**Planned combinations:**
- A1 + B1 (both touch the motion strip);
- C1 + C2;
- C1 + D1;
- the final set.

GPU interpolation of routes (shader-side) is assessed in OPTIMIZATION-DESIGN-SPACE.md and is not built unless A1/B1
leave T1 far from the target.

**Selection:** a candidate is adopted only if it improves its target metric in its own run **and** in the combination
run, does not worsen another criterion, and keeps T3 / H-acc.

## 4. Holdout

Fixed now and not used for selection:
- **TypeORM SelectQueryBuilder** (depth 1): T-style level changes;
- **Hono context** with `context.ts` opened: transitions.

The final set is run once on them after it is fixed.
