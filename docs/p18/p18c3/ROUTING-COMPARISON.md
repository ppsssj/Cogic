# P18-C3A — Routing comparison (lab)

## Setup

**Fixed parts**
- **Layout:** the existing Cogic layout (C0), unchanged; profile aspect 1.6.
- **Anchors, ports and canonical routes:** P18-B anchors and port order, P18-C1 canonical routes. These are R0.
- **Measure:** P18-C1 `measureGeometry` (through-node edges, crossings, overlap, length, bends), plus a per-kind hit
  breakdown and own re-entry (`evaluateRoutes`). The obstacle model is in OBSTACLE-MODEL.md.

**Graphs:** anchor-fixture, demo-d1, demo-d2, hono-context, query-client, synthetic-650, vite-server, and the new
holdout excalidraw-scene (P18-C2B).

**Raw data**
- harness `docs/p18/layout-lab/src/c3-route.ts`;
- `raw/lab/raw-c3/*.json`, tables in `raw/lab/raw-c3/tables.md`.

**Timing:** single-thread lab Node; each graph ran alone.

## Candidates (limited set)

| id | what |
|---|---|
| **R0** | canonical P18-C1 route |
| **R1** | local detour only: around the obstacles the route passes, along their clearance-inflated boundary; anchors and stubs kept |
| **R2** | bounded orthogonal search only: a sparse rectilinear visibility grid in the route's corridor (±400 px, ≤ 70 coordinates per axis), A* with bend penalty 40, at most 8,000 visited nodes, binary-heap open list |
| **R3** | hybrid: reuse a clear R0 → R1 → R2 → keep R0 with the reason |
| R2s / R3s | + a channel-share cost in the search (rejected, see below) |
| **R3n** | R3 + channel nudging: orthogonal runs of different routes on one channel are spread into 6 px lanes |

**Acceptance (every candidate)**
- The result must pass **fewer** obstacles than R0.
- length ≤ 1.8 × R0 + 300 px; bends ≤ R0 + 6.
- **The drawn, rounded curve is re-checked.** If rounding re-enters an obstacle, the sharp polyline is used; if that
  fails too, R0 is kept.

## Results — Symbol level (change vs R0)

| graph | R0 through-node edges | R3n through | card / row / header hits R0 → R3n | own re-entry | crossings | overlap | length | bends R0 → R3n | ms |
|---|---|---|---|---|---|---|---|---|---|
| anchor-fixture | 14 | **4 (−71 %)** | 20/13/6 → 7/5/1 | 37 → 9 | +12 % | +3 % | +10 % | 26 → 69 | 12 |
| demo-d1 | 19 | **0 (−100 %)** | 17/0/15 → 0/0/0 | 2 → 0 | +19 % | −27 % | +2 % | 8 → 60 | 20 |
| demo-d2 | 27 | **1 (−96 %)** | 21/4/26 → 2/0/0 | 24 → 0 | +14 % | −19 % | +4 % | 27 → 133 | 24 |
| hono-context | 448 | **29 (−94 %)** | 3,742/35/73 → 119/0/12 | 175 → 37 | **−11 %** | +9 % | +5 % | 238 → 1,816 | 475 |
| query-client | 624 | **145 (−77 %)** | 2,365/338/69 → 624/149/22 | 927 → 275 | +10 % | +55 % | +9 % | 330 → 2,320 | 680 |
| **excalidraw-scene (holdout)** | 429 | **58 (−86 %)** | 1,771/39/64 → 337/14/19 | 356 → 101 | **−6 %** | +69 % | +11 % | 164 → 1,638 | 689 |
| synthetic-650 | 1,063 | **195 (−82 %)** | 5,621/0/929 → 1,357/0/220 | 246 → 69 | +2 % | +24 % | +7 % | 28 → 3,383 | 1,893 |
| vite-server | 3,616 | 2,188 (−39 %) | 26,712/6,236/1,988 → 20,773/5,227/1,766 | 1,880 → 1,094 | +1 % | +1 % | +1 % | 1,154 → 6,441 | 5,338 |

**File level:** through-node edges −45 … −72 % on graphs with relations. Crossings −5 … +43 %; overlap +12 … +77 %;
length +3 … +10 %. Full table in `tables.md`.

**Invariants:** every one of the 128 lab runs is NaN-free and keeps every anchor exactly (first / last commands).

## Method mix (R3n, Symbol)

| graph | reuse (incl. same-card) | detour | search | fallback |
|---|---|---|---|---|
| hono-context | 198 | 115 | 320 | 26 |
| query-client | 269 | 192 | 318 | 133 |
| excalidraw-scene | 176 | 133 | 257 | 60 |
| synthetic-650 | 185 | 174 | 712 | 195 |
| vite-server | 1,107 | 547 | 941 | 2,157 |

- **R0 is clear for 25–30 % of edges** on the medium graphs and is reused as is.
- **R1 alone fixes 12–20 %.**
- **R2 does most of the work.**
- **Fallbacks** (no candidate passes fewer obstacles within the length and bend limits): 3–15 % on medium graphs; 45 %
  on vite (dense: 4,752 drawn relations in a crowded canvas).

## What each candidate contributed

**R1 (local detour) alone is weak**
- Hono: through 448 → 344.
- It succeeds when one or two obstacles sit on the route.
- In dense parts the boundary detours hit neighbours, and the candidate is rejected.

**R2 (search) does the heavy lifting.** The binary-heap and edge-cache version runs 4–17× faster than the first
linear version (Hono 2.4 s → 0.5 s, holdout 11 s → 0.7 s), with the same quality.

**Channel-share cost (R2s / R3s): rejected.**
- It lowered overlap, but made more searches fail the length limit.
- Through-node gains collapsed: Hono through 34 → 312.

**Nudging (R3n) kept**
- Lanes cut overlap against plain R3: holdout 1.71 M → 1.23 M; demo-d2 overlap below R0.
- It never adds hits: a route whose nudged version passes more obstacles keeps its un-nudged polyline.

## Trade-offs, reported plainly

1. **Through-node edges fall by 77–100 %** on small and medium graphs, and 82 % on 650. This is the problem the spec
   names first: unrelated cards, rows and headers. **Own re-entry also falls by 70–100 %.**
2. **Crossings are not uniformly better.**
   - Better on Hono (−11 %) and the holdout (−6 %).
   - Worse on the fixture, the demos and query (+10 … +19 %): detours go around boxes and cross other routes there.
   - Not every crossing can be removed, and the router does not try to.
3. **Overlap rises on the larger graphs** (+9 … +69 %), even with nudging. Orthogonal routes share obstacle-boundary
   channels.
4. **Bends multiply** (×5–10 by the P18-C1 definition): each rounded orthogonal corner counts as a bend. **Visual
   review is needed** to judge whether rounded orthogonal detours read better than straight lines through cards.
5. **Length +2 … +11 %**; p95 length +0 … +16 %.
6. **Cost:** 0.5–0.7 s per state on medium graphs; 1.9 s (650) and 5.3 s (vite) for a whole state. In the product it
   runs within a per-frame budget and idle slices, never during transitions (PERFORMANCE-RESULTS).

## Libraries

- **libavoid-js** (LGPL-2.1) and **MSAGL.js** (MIT) were reviewed in P18-A.
- They were not run: the own bounded router reached −77 … −100 % through-node edges on the target graphs, within the
  cost budget. libavoid's LGPL licence would also need a separate distribution review before entering the VSIX.
- **No external dependency was added.**
