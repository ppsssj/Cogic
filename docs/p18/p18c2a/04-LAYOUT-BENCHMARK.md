# 04 — Layout benchmark

## Setup

**Graphs** (built by `make-graphs.mjs` from the real analyzer, `analyzeWorkspaceDepth`):

| graph | role | nodes / relations |
|---|---|---|
| demo-d1 | tuning | 18 / 42 |
| demo-d2 | tuning | 49 / 64 |
| synthetic-650 | tuning | 650 / 1,266 |
| anchor-fixture | **validation** | 28 / 40 |
| hono-context | **validation** | 255 / 675 |
| vite-server | **validation** | 1,371 / 4,849 |

The candidates and presets were designed while looking only at the tuning graphs. The validation graphs were run once
with the same configs.

**Run conditions**
- Levels: Symbol (= Detail boxes) and File, from the product's `levelGroupState`. Profile aspect 1.6.
- No focus: Edge Focus and Multi-Focus never change layout.
- Node: `--max-old-space-size=3072`; time cap 120 s per run (never reached).

**Metrics** (independent, never summed):
- `measureGeometry` (P18-C1 definition, 01): crossings, total / mean / median / p95 length, edges through unrelated
  obstacles, intersections, overlap length, bends;
- node and group overlaps, bbox area, |ln(aspect / 1.6)|, minimum card gap (corridor capacity);
- layout time.

**Peak memory was not measured reliably.** `heapUsed` deltas are dominated by GC; on Vite they swing between −1,155
and +638 MB. They are in `raw/` but not used. A proper measurement needs `--expose-gc` per run (left for C2B).

**Hard constraints held in all 156 benchmark runs:**
- node overlaps 0 and group overlaps 0;
- the relation set equals the baseline's;
- baseline identity: 0 box differences.

## Symbol level: change vs C0 (negative = better)

| graph | candidate | crossings | length | p95 | through | bends | area | time |
|---|---|---|---|---|---|---|---|---|
| fixture (val) | C2 barycenter | **−50.0** | −7.8 | +5.5 | −35.7 | +85 | +3.8 | 6 ms |
| | C2 bary + swap | −2.8 | −10.7 | −3.3 | +64.3 | −23 | 0 | 4 ms |
| | C1 layered | −2.2 | −10.6 | −3.3 | +71.4 | −23 | 0 | 2 ms |
| | C4 degreeNorm | −54.0 | −22.7 | −23.2 | 0 | +62 | +3.8 | 6 ms |
| | C5 hybrid bal. | −2.2 | −10.6 | −3.3 | +71.4 | −23 | 0 | 3 ms |
| demo-d1 (tune) | C2 bary + swap | +3.6 | −22.3 | −22.2 | +5.3 | +175 | −27.5 | 5 ms |
| | C1 layered | 0 | 0 | 0 | 0 | 0 | 0 | 2 ms |
| | C4 degreeNorm | +8.7 | +36.3 | +29.7 | −26.3 | +325 | 0 | 9 ms |
| | C5 hybrid bal. | +6.5 | −22.2 | −23.4 | 0 | +175 | −27.5 | 5 ms |
| demo-d2 (tune) | C2 bary + swap | −32.7 | −1.0 | +22.4 | −3.7 | +56 | +9.5 | 8 ms |
| | C1 layered | −25.5 | +9.0 | −4.3 | +29.6 | −41 | +1.6 | 3 ms |
| | C4 degreeNorm | −45.9 | +13.9 | +14.2 | −25.9 | +122 | +7.4 | 15 ms |
| | C5 hybrid bal. | −20.6 | +5.6 | −5.5 | +25.9 | +11 | +4.6 | 8 ms |
| 650 (tune) | C2 bary + swap | −7.6 | −1.3 | −1.9 | −3.8 | +321 | 0 | 377 ms |
| | C1 layered | −1.0 | −0.5 | −0.5 | +3.6 | +107 | 0 | 104 ms |
| | C4 rawSum | −11.8 | −2.9 | −4.7 | +1.5 | +293 | 0 | 531 ms |
| | C5 hybrid bal. | −9.3 | −1.1 | −4.4 | −0.1 | +121 | 0 | 262 ms |
| **hono (val)** | C2 bary + swap | **+92.1** | +24.4 | +12.6 | +1.1 | −41 | −6.7 | 171 ms |
| | C1 layered | −4.8 | +8.1 | 0 | −14.3 | +138 | +5.2 | 36 ms |
| | C4 degreeNorm | −12.6 | −14.4 | −24.3 | +1.8 | −27 | −2.1 | 270 ms |
| | C4 rawSum | **−17.8** | **−45.1** | −56.1 | −26.6 | +190 | −8.2 | 250 ms |
| | C5 hybrid bal. | −14.2 | −0.9 | −3.2 | −17.2 | +146 | **+22.8** | 87 ms |
| **vite (val)** | C2 bary + swap | +3.2 | +8.9 | +10.7 | +2.7 | −10 | +24.0 | 4.8 s |
| | C1 layered | +21.4 | +30.8 | +32.6 | +5.0 | −25 | +10.3 | 0.76 s |
| | C4 dataflow | −4.5 | −1.9 | −0.6 | +4.5 | +4 | +9.9 | 3.3 s |
| | C5 hybrid bal. | +4.8 | −3.6 | +5.6 | +3.5 | −8 | −5.1 | 1.8 s |

Baseline absolutes (crossings / total length):

| graph | crossings | total length |
|---|---|---|
| fixture | 322 | 40,646 |
| demo-d1 | 138 | 63,359 |
| demo-d2 | 431 | 88,932 |
| 650 | 218,749 | 6.17 M |
| hono | 15,981 | 2.08 M |
| vite | 1,559,601 | 40.9 M |

## File level: change vs C0

| graph | C2 bary + swap (cross / len / through) | C1 layered | C5 hybrid balanced |
|---|---|---|---|
| fixture | 0 / −16.7 / +100 (1 → 2) | +9.1 / −23.3 / 0 | 0 / −16.7 / +100 |
| demo-d1 | −7.6 / −26.7 / −16.7 | 0 / 0 / 0 | **−15.2 / −26.0 / −16.7** |
| demo-d2 | −6.8 / +17.9 / −16.7 | −19.2 / +24.8 / +22.2 | +5.1 / +12.1 / +11.1 |
| 650 | −10.3 / −4.2 / −11.4 | 0 / 0 / 0 | −7.8 / −0.4 / −12.5 |
| **hono** | −1.1 / −12.9 / −38.9 | −31.7 / −9.3 / 0 | **−30.6 / −22.0 / −16.7** (overlap length −62 %) |
| **vite** | +13.3 / +3.8 / −9.1 | +22.2 / +31.9 / +11.6 | +7.1 / −4.4 / −11.8 |

## Where the effect comes from (ablation, Symbol, `raw/ablation.json`)

Each candidate was run with only its card orders, or only its group orders:

| graph | candidate | full | cards only | groups only |
|---|---|---|---|---|
| demo-d1 / demo-d2 / fixture | C2, C5 | as above | ≈ 0 | **≈ full** |
| 650 | C5 | −9.3 | −1.0 | −8.2 |
| **hono** | C5 | −14.2 cross, −17.2 through | **−10.2 cross, −17.4 through** | −0.2 cross |
| hono | C4 rawSum | −17.8 / −45.1 len | +3.3 / +1.9 | +27.1 / −10.8 |
| hono | C2 swap | +92.1 | −2.9 / −26.1 through | +79.0 |

Group order (file groups in folders, top folders) causes most of both the gains and the losses. On a big real file
(Hono `context.ts`, many member rows), **member-aware card order** is the one part that helps without hurting
(cards-only C5: −10 % crossings, −17 % through-node edges). C4's gain on Hono needs both parts at once, which suggests a
lucky combination rather than a structural effect (see the seed variance in 03).

## Trade-offs per candidate

| candidate | trade-off |
|---|---|
| **C2 barycenter (+ swap)** | cheap and stable to compute, but unpredictable on real graphs: Hono +54 % (no swap) and +92 % (swap) crossings. Row-major repacking turns a good 1-D order into a bad 2-D one (wrap). Bends rise because more routes flip direction. |
| **C1 layered** | deterministic and fast; good at File level on Hono (−32 %); bad on Vite (+21 % / +22 %); often no change (demo-d1, 650 at File level), because longest-path layers over few intra-folder relations give the product order back |
| **C3 / C4 force** | best single numbers (fixture −54 %, Hono rawSum −45 % length), but seed-sensitive (Hono −9 … +66 %), slowest (3.3 s on Vite), bends +100–400 % on small graphs, and the worst stability (05) |
| **C5 hybrid** | the most consistent **at File level** on the graphs that matter (Hono, demo-d1, 650); mixed on demo-d2 / Vite. At Symbol: Hono −14 % crossings, but area +23 % and min card gap 80 → 32 px (layered column split is tighter), so less corridor room. Bends rise everywhere. |

**Normalisation.** Units are never mixed. Where one comparison is needed (06), use per-metric relative change, report
wins / losses per graph, and treat the hard constraints (overlaps, relation set) as gates, not weights.
