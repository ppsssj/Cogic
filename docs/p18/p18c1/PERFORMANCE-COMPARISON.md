# P18-C1 — Performance comparison (v0.1.0 · P18-B · P18-C1)

**How it was measured:**
- One harness (this branch's `e2e/webgl-compare/run.mjs`) for all builds; only the installed VSIX differs.
- Isolated profiles; one VS Code at a time; the memory guard (500 MiB) was never reached.
- Same machine as P17 / P18-A (Windows 11, GT 710, 8 GB).
- Check 16: plain pan / zoom (3 repeats on 650 nodes), 5 × File ↔ Symbol level changes, 6 group toggles.

**What "edge rebuild per transition frame" means:**
- It is the scene's `rebuildEdges` time per transition frame, taken from the level-change sample: anchors, routes,
  tessellation, mesh, styles and labels.
- **p50, p95 and p99 are reported separately.** The P18-A / P18-B figure of 68.5 ms was a p50.

## 650-node fixture, every group open (1,266 relations drawn at Symbol)

| build (run) | rebuild p50 | p95 | p99 | frames in sample | frame p99 | frames > 33 ms | frames > 100 ms | long tasks | pan p99 |
|---|---|---|---|---|---|---|---|---|---|
| v0.1.0 (r1) | 66.4 | 85.9 | 97.8 | 39 | 95.6 | 39 | 14 | 40 | 10.9 |
| v0.1.0 (r2) | 71.8 | 89.1 | 101.1 | 39 | 91.8 | 39 | 14 | 40 | 8.6 |
| P18-B (r1) | 73.1 | 83.6 | 101.5 | 39 | 91.7 | 40 | 13 | 39 | 8.6 |
| P18-B (r2) | 74.2 | 91.5 | 108.9 | 39 | 99.9 | 39 | 15 | 41 | 8.6 |
| C1 step 1: canonical route + motion tessellation (r1 / r2) | 24.3 / 24.4 | 54.2 / 54.7 | 59.7 / 60.2 | 74 / 72 | 58.2 | 67 / 61 | 1 | 20 / 21 | 8.5 |
| C1 step 2: + memoized styles (r1 / r2) | 19.9 / 19.9 | 50.3 / 45.7 | 57.9 / 54.8 | 81 | 50.1 / 50.0 | 61 / 60 | 1 | 16 / 15 | 8.6 |
| C1 step 3: + motion last frame, single exact refine at rest (r1 / r2) | 20.1 / 19.6 | 27.5 / 27.2 | 37.5 / 37.3 | 77 / 79 | 50.1 / 58.3 | 61 / 60 | 1 / 2 | 16 | 8.6 |
| **C1 final: + progressive refine (r1 / r2)** | **19.7 / 19.1** | **25.6 / 25.9** | **32.2 / 37.3** | 82 / 84 | **41.6 / 41.7** | **49 / 52** | 1 / 2 | **4 / 6** | 8.5 / 8.6 |

All times are in ms.

**Mean of two runs, v0.1.0 → C1 final:**

| | v0.1.0 | C1 final | change |
|---|---|---|---|
| rebuild p50 | 69.1 ms | 19.4 ms | **−72 %** |
| rebuild p95 | 87.5 ms | 25.8 ms | **−71 %** |
| rebuild p99 | 99.5 ms | 34.8 ms | **−65 %** |
| long tasks | 40 | 5 | |
| frames > 100 ms | 14 | 1.5 | |

**Why more frames appear in the sample:** the transitions now run at a higher frame rate. The duration is unchanged:
P17 timing, no animation removed.

**Refinement at rest** (C1 final; outside transition frames, timed separately): 88–90 ticks over the check, 925–964 ms
in total, **at most 25.7–31.1 ms per tick**. Step 3 did the same work as 13 single frames, of 52–59 ms on average and
up to 137 ms each.

**Where it goes** (C1 final r1, accumulated over transition rebuilds; 219 rebuilds, 125,762 edge passes):

| stage | ms | µs / edge |
|---|---|---|
| anchor | 163 | 1.3 |
| route | 101 | 0.8 |
| **tessellate** | **882** | 7.0 (9.5 per built route) |
| mesh (chunk writes, uploads) | 259 | 2.1 |
| other (styles, labels, the rest) | 285 | 2.3 |

- Routes built / reused: 93,097 / 32,665.
- Chunks updated in place / rebuilt: 1,708 / 573.

**Target p95 ≤ 10 ms: not met at 650 nodes** (25.6–25.9 ms). See REPORT.md §6.

## Hono `context.ts` (Depth 2) and the demo (`checkout.ts`, Depth 1)

| graph | build | rebuild p50 / p95 / p99 | frame p99 / max | frames > 33 ms | pan p99 |
|---|---|---|---|---|---|
| Hono | v0.1.0 | 5.4 / 8.4 / 10.8 | 16.6 / 33.3 | 0 | 8.5 |
| Hono | P18-B | 7.9 / 10.7 / 13.8 | 16.8 / 33.4 | 1 | 8.5 |
| Hono | **C1** | **3.7 / 5.3 / 9.1** | **8.5 / 24.9** | 0 | 8.5 |
| demo | v0.1.0 | 1.8 / 3.5 / 4.7 | 8.5 / 16.7 | 0 | 8.5 |
| demo | P18-B | 2.0 / 4.2 / 5.6 | 8.5 / 16.7 | 0 | 8.5 |
| demo | **C1** | **0.8 / 1.5 / 2.3** | 8.5 / 25.1 | 0 | 8.6 |

Refinement at rest: Hono 19 ticks, at most 24.4 ms each; demo 14 ticks, at most 5.1 ms each.

## Memory (650 nodes, every group open; check 43; no forced GC)

| sample | heap MiB | renderer WS MB | GPU MB | WebGL meshes | renderers alive |
|---|---|---|---|---|---|
| start | 75 | 763 | 139 | 28 | 1 |
| 10 level round trips | 33–178 (oscillating; r10: 114) | 687–792 | 135–138 | 4 (Folder) | 1 |
| group toggles | 67 | 749 | 138 | 2 | 1 |
| focus / selection | 84 | 747 | 143 | 28 | 1 |
| renderer switch | 57 | 751 | 214 | 28 | 1 |
| WebGL fallback and Retry | 69 | 740 | 218 | 28 | 1 |
| idle 6 s | 69 | 736 | 164 | 28 | 1 |

- **Repeated transitions:** no sustained growth; the mesh count returns to 28 at Symbol; one renderer stays alive after
  the switch and after recovery. This is not a proof that nothing leaks.
- **Check 16** (650 nodes, peak after): heap 86–165 MiB, GPU 143–151 MB, the same range as v0.1.0 (118–145 / 154–160).

## CPU micro-benchmark (Node, the same machine; 1,266 edges, 35 % dataflow, every end moving every frame)

| candidate | ms / frame | vertices / frame | ends exact every frame | visual |
|---|---|---|---|---|
| baseline (React Flow string → parse → old adaptive tessellation) | 53.7 | 846 k | yes | reference |
| canonical route + exact tessellation (flat buffers) | 20.3 | 846 k (identical) | yes | identical |
| **canonical route + motion tessellation** (chosen during transitions) | **3.3** | 258 k | **yes** | curves at 12 / 6 segments while moving |
| route only (numeric Bezier + smooth-step) | 0.43 | — | — | — |
| interpolation: lerp of precomputed from / to polylines | 0.64 | — | **no** (ends are not re-anchored per frame) | — |

Bezier and smooth-step parity with React Flow: maximum difference 0 (4,000 cases, all 16 side pairs).
