# 04 — Performance baseline (v0.1.0)

## Is the P17 record still valid?

Between G.2a (`72f9bc4`, the source of the P17 numbers) and `v0.1.0`, the only changes under `webview-ui/src/webgl`,
`src/shared` and `CanvasPane.tsx` are:
- the export style filter (G.2b);
- the Semantic Zoom / Edge Focus defaults (`git diff --stat 72f9bc4 v0.1.0`).

The edge, anchor, route, label and transition code is unchanged. I re-measured anyway, on the **installed release
VSIX**.

## Measured: 650-node fixture, all groups open (G.2a conditions)

- **Run:** harness check 16, `MODE=motion FIXTURE=650 DEPTH=3 G2_EXPAND_ALL=1 G2A_PAN_REPEAT=3`, flags at the default
  (on).
- **Data:** 659 drawn nodes; 1,266 relations drawn at Symbol.
- **Machine:** Windows 11, GT 710, 8 GB.
- **Raw:** `raw/perf-650-expanded.json`.

| sample | v0.1.0 (this audit) | G.2a (P17) |
|---|---|---|
| pan / zoom frames p50 / p95 / p99 | 9.5 / 10.4 / 11.0 ms | 9.7 / 10.4 / 11.0 ms |
| longest pan frame (3 runs) | **656 / 640 / 677 ms** (in every run) | 654 / 644 / 655 ms |
| level changes (5 × File ↔ Symbol) p99 / max | 94.7 / 174 ms | 94.7 / 146 ms |
| frames > 33 ms / > 100 ms | 39 / 15 | 40 / 11 |
| long tasks | 39 (3.5 s) | 40 (3.4 s) |
| **edge rebuild per transition frame** p50 / p95 / max | **68.5 / 81.5 / 83.6 ms** | 69 / 82.1 / 86.8 ms |
| rebuild ms per transition frame (all frames) | 14.98 | 14.92 |
| group toggles p99 | 20.2 ms | 20.1 ms |
| JS heap before → after / GPU | 89 → 179 MiB / 278 → 158 MB (no forced GC) | 53 → 68 / 145 → 146 |

**The same fixture in its default state** (groups collapsed; 11 drawn nodes; `raw/perf-650-default.json`):
- edge rebuild per transition frame p50 6.4 ms, max 18.1 ms;
- level-change p99 12 ms.

The cost grows with the number of **drawn** edges.

## Where a route's cost goes (micro-benchmark)

**Setup** (`docs/p18/tools/bench/route-bench.ts`):
- the v0.1.0 code: React Flow path function → `parsePath` → `tessellateEdge`;
- Node 24, the same machine, Pixi stubbed;
- 35 % dataflow (smooth-step), endpoints moving every frame;
- raw: `raw/route-bench.txt`.

| edges | path function | parse | tessellate | total per frame | per edge |
|---|---|---|---|---|---|
| 300 | 1.0 ms | 1.5 ms | 11.6 ms | 14.2 ms | 47 µs |
| 1,266 | 4.1 ms | 5.8 ms | **45.0 ms** | 54.8 ms | 43 µs |
| 3,000 | 9.6 ms | 13.3 ms | 103.7 ms | 126.6 ms | 42 µs |

Two runs were made. The table shows the first; `raw/route-bench.txt` is the second (1,266 edges: tessellate 48.4 ms, total 58.8 ms). The two runs are within 8 % of each other.

**What this shows:**
- Cost is linear in edges.
- **Tessellation is about 82 %**; the path function about 7 %.
- The browser figure (68.5 ms at 1,266 edges) adds anchor resolution, mesh upload and labels.

**Conclusion:** the transition cost is the re-tessellation of every edge on every frame, not the path algorithm. An
obstacle-aware router adds path cost on top. It is affordable only with incremental routing (re-route only moved ends)
and tessellation caching or level-of-detail (05, 06 P18-F).

## Answers to the request's list

| item | answer |
|---|---|
| anchor time | not separable in the release build (no timer); `handleAnchor` is O(1) per end; included in the 68.5 ms |
| routing (path) time | ~4 ms per frame at 1,266 edges (bench) |
| label placement | 0.1 ms per frame (G.2a split; same code) |
| geometry rebuilds per frame | 1 full `rebuildEdges` per transition frame; route cache hits only for edges whose two ends did not move |
| nodes changed vs edges recomputed | all drawn edges are re-anchored each transition frame; routes are rebuilt for every edge with a moved end (in a level change, nearly all) |
| recomputed while panning / zooming? | **no**: pan / zoom changes only the world transform (pan p99 11 ms) |
| cost vs edge count | linear (bench); 6.4 ms (11 nodes) → 68.5 ms (1,266 edges) per frame in the browser |
| memory | heap 89 → 179 MiB, renderer 708 → 782 MB, GPU 278 → 158 MB over check 16 (no forced GC; not a leak test) |

## Open (UNCONFIRMED)

**The 640–677 ms pan frame** recurs about 670 ms into every pan. It shows no long task, rebuild or label work. A GPU or
compositor stall is suspected (P17) and was not investigated further here. It is unrelated to edge geometry: no rebuild
happens in that frame.
