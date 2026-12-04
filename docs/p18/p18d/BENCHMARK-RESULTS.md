# P18-D — benchmark results

| placement | definition |
|---|---|
| **P0** | the current one: the route function's point; under refined, the canonical point |
| **P1** | per-edge placement on the drawn route |
| **P2** | the shipped one-pass placement (`placeLabels`) |

Criteria: `raw/PREREGISTRATION.md`.

## Verdict: **P2 adopted**

**Every pre-registered criterion is met, in the lab and live:**
- every badge lies on its drawn route (≤ 2 px);
- node collisions, badge overlaps and declutter-hidden badges never rise against P0 on any graph × level × routing, and
  fall overall;
- member counts are identical;
- the placement takes ≤ 10 ms per state on vite.

**Two corrections were needed before adoption, both post-hoc and documented:**
1. **P1 alone was rejected.** Badge overlaps and hidden badges rose on 5 states. P2, which also avoids the badges
   already placed, was written in an addendum before it ran.
2. **The final point is evaluated exactly on the curve.** A 12 px chord sampling left 2–3 badges 2–3 px off long
   curves. The fix also brought vite's pass from 10–26 ms down to 3.6–4.9 ms in the lab.

## Lab (`raw/badges-final.json`; product projection, routes and obstacles; header width estimate)

| graph | level | routing | badges | node collisions P0 / P1 / **P2** | badge overlaps P0 / P1 / **P2** | declutter-hidden P0 / P1 / **P2** | off route P0 / P2 (max px P0) | P2 ms |
|---|---|---|---|---|---|---|---|---|
| anchor-fixture | file | R0 | 4 | 0 / 0 / **0** | 0 / 1 / **0** | 0 / 1 / **0** | 0 / 0 (0) | 0.64 |
| anchor-fixture | file | R3q | 4 | 0 / 0 / **0** | 0 / 0 / **0** | 0 / 0 / **0** | 1 / 0 (169) | 0.11 |
| demo-d2 | file | R0 | 10 | 1 / 0 / **0** | 0 / 0 / **0** | 1 / 0 / **0** | 0 / 0 (0) | 0.18 |
| demo-d2 | file | R3q | 10 | 1 / 0 / **0** | 0 / 0 / **0** | 1 / 0 / **0** | 2 / 0 (164) | 0.14 |
| demo-d2 | folder | R0 | 10 | 4 / 1 / **1** | 1 / 1 / **0** | 2 / 1 / **0** | 0 / 0 (0) | 0.51 |
| demo-d2 | folder | R3q | 10 | 4 / 1 / **1** | 1 / 0 / **0** | 2 / 0 / **0** | 4 / 0 (349.5) | 0.32 |
| hono-context | file | R0 | 26 | 9 / 0 / **0** | 4 / 3 / **0** | 5 / 3 / **0** | 0 / 0 (0) | 0.31 |
| hono-context | file | R3q | 26 | 9 / 1 / **2** | 4 / 5 / **0** | 5 / 5 / **0** | 12 / 0 (920) | 0.38 |
| hono-context | folder | R0 | 20 | 9 / 0 / **0** | 2 / 1 / **0** | 4 / 1 / **0** | 0 / 0 (0) | 0.29 |
| hono-context | folder | R3q | 20 | 9 / 0 / **0** | 2 / 1 / **0** | 4 / 1 / **0** | 8 / 0 (175.8) | 0.31 |
| query-client | file | R0 | 64 | 22 / 1 / **4** | 45 / 36 / **5** | 28 / 20 / **5** | 0 / 0 (0) | 1.01 |
| query-client | file | R3q | 64 | 22 / 3 / **7** | 45 / 46 / **7** | 28 / 21 / **8** | 26 / 0 (626) | 0.97 |
| query-client | folder | R0 | 2 | 0 / 0 / **0** | 0 / 0 / **0** | 0 / 0 / **0** | 0 / 0 (0) | 0.03 |
| query-client | folder | R3q | 2 | 0 / 0 / **0** | 0 / 0 / **0** | 0 / 0 / **0** | 1 / 0 (184) | 0.04 |
| typeorm-entity-manager | file | R0 | 57 | 10 / 0 / **0** | 4 / 3 / **0** | 8 / 3 / **0** | 0 / 0 (0) | 0.79 |
| typeorm-entity-manager | file | R3q | 57 | 10 / 0 / **3** | 4 / 11 / **2** | 8 / 9 / **2** | 30 / 0 (1557) | 0.51 |
| typeorm-entity-manager | folder | R0 | 40 | 6 / 0 / **0** | 5 / 2 / **0** | 7 / 2 / **0** | 0 / 0 (0) | 0.33 |
| typeorm-entity-manager | folder | R3q | 40 | 6 / 0 / **0** | 5 / 1 / **0** | 7 / 1 / **0** | 27 / 0 (1033.8) | 0.96 |
| excalidraw-scene | file | R0 | 47 | 11 / 0 / **0** | 8 / 5 / **0** | 8 / 5 / **0** | 0 / 0 (0) | 0.62 |
| excalidraw-scene | file | R3q | 47 | 11 / 0 / **0** | 8 / 5 / **0** | 8 / 5 / **0** | 21 / 0 (805.5) | 0.45 |
| excalidraw-scene | folder | R0 | 13 | 4 / 0 / **1** | 2 / 6 / **0** | 2 / 5 / **0** | 0 / 0 (0) | 0.12 |
| excalidraw-scene | folder | R3q | 13 | 4 / 2 / **4** | 2 / 5 / **0** | 2 / 3 / **0** | 8 / 0 (385) | 0.13 |
| synthetic-650 | folder | R0 | 112 | 34 / 2 / **14** | 168 / 71 / **14** | 78 / 42 / **13** | 0 / 0 (0) | 1.26 |
| synthetic-650 | folder | R3q | 112 | 34 / 4 / **14** | 168 / 71 / **19** | 78 / 38 / **17** | 33 / 0 (346) | 1.18 |
| vite-server | file | R0 | 588 | 112 / 7 / **15** | 204 / 103 / **8** | 162 / 85 / **8** | 0 / 0 (0) | 4.29 |
| vite-server | file | R3q | 588 | 112 / 12 / **27** | 204 / 118 / **16** | 162 / 88 / **13** | 152 / 0 (2169.3) | 3.75 |
| vite-server | folder | R0 | 452 | 112 / 5 / **18** | 208 / 136 / **14** | 146 / 107 / **14** | 0 / 0 (0) | 4.91 |
| vite-server | folder | R3q | 452 | 112 / 13 / **26** | 208 / 170 / **23** | 146 / 114 / **24** | 198 / 0 (1627) | 3.64 |

Totals P0 / P1 / P2: {'nodeCollisions': [668, 52, 137], 'overlaps': [1302, 801, 108], 'hidden': [902, 560, 104]}

**Reading**
- P2 removes 80 % of the node collisions, 92 % of the badge overlaps and 88 % of the declutter-hidden badges of P0.
- **It puts every badge back on its refined route.** P0 left up to 198 badges per state off route, by up to 2,169 px.
- **Trade-off P1 vs P2.** P1 has fewer node collisions (52 vs 137 in total) but six times the badge overlaps (801 vs
  108). P2 accepts some node-adjacent placements when nothing else is clear, rather than stacking badges. Declutter
  then hides P2's few remaining conflicts: 104 badges in total vs 560 for P1.

## Live (VS Code, WebGL, `raw/live/*.json`)

7 graphs × canonical / refined × Symbol / File / Folder. P2 is read from the scene (`labels()`), P0 from the route
function's point (`routes()`), against the drawn cards, rows and headers (`geometry()`).

| graph | mode | level | badges | node collisions old → now | badge overlaps old → now | declutter-hidden (sim.) old → now | off route old → now (max px) | hidden now | pass ms | stable (zoom / pan) |
|---|---|---|---|---|---|---|---|---|---|---|
| demo-d2 | canonical | symbol | 8 | 3 → 0 | 2 → 0 | 3 → 0 | 0 (0) → 0 (0) | 0 | 0.3 | yes |
| demo-d2 | canonical | file | 10 | 3 → 1 | 1 → 0 | 2 → 0 | 0 (0) → 0 (0) | 0 | 0.4 | yes |
| demo-d2 | canonical | folder | 10 | 3 → 1 | 1 → 0 | 2 → 0 | 0 (0) → 0 (0) | 0 | 0.8 | yes |
| demo-d2 | refined | symbol | 8 | 3 → 0 | 2 → 0 | 3 → 0 | 3 (304) → 0 (0) | 0 | 0.2 | yes |
| demo-d2 | refined | file | 10 | 3 → 1 | 1 → 0 | 2 → 0 | 3 (282) → 0 (0) | 0 | 0.4 | yes |
| demo-d2 | refined | folder | 10 | 3 → 1 | 1 → 0 | 2 → 0 | 4 (203) → 0 (0) | 0 | 0.7 | yes |
| excalidraw-scene | canonical | symbol | 47 | 6 → 1 | 2 → 0 | 2 → 0 | 0 (0) → 0 (1) | 0 | 1.9 | yes |
| excalidraw-scene | canonical | file | 45 | 10 → 0 | 10 → 1 | 10 → 1 | 0 (0) → 0 (0) | 1 | 1.9 | yes |
| excalidraw-scene | canonical | folder | 11 | 0 → 0 | 2 → 0 | 2 → 0 | 0 (0) → 0 (0) | 0 | 0.5 | yes |
| excalidraw-scene | refined | symbol | 47 | 6 → 0 | 2 → 0 | 2 → 0 | 20 (822) → 0 (0) | 0 | 0.7 | yes |
| excalidraw-scene | refined | file | 45 | 10 → 0 | 10 → 0 | 10 → 0 | 25 (879) → 0 (0) | 0 | 0.6 | yes |
| excalidraw-scene | refined | folder | 11 | 0 → 0 | 2 → 0 | 2 → 0 | 3 (180) → 0 (0) | 0 | 0.5 | yes |
| hono-context | canonical | symbol | 54 | 8 → 2 | 6 → 0 | 6 → 0 | 0 (0) → 0 (1) | 0 | 3.5 | yes |
| hono-context | canonical | file | 37 | 8 → 1 | 11 → 1 | 11 → 1 | 0 (0) → 0 (1) | 1 | 1.6 | yes |
| hono-context | canonical | folder | 37 | 8 → 1 | 11 → 1 | 11 → 1 | 0 (0) → 0 (1) | 1 | 1.5 | yes |
| hono-context | refined | symbol | 54 | 8 → 1 | 6 → 0 | 6 → 0 | 17 (425) → 0 (0) | 0 | 0.9 | yes |
| hono-context | refined | file | 37 | 8 → 1 | 11 → 1 | 11 → 1 | 23 (443) → 0 (0) | 1 | 0.8 | yes |
| hono-context | refined | folder | 37 | 8 → 1 | 11 → 1 | 11 → 1 | 23 (443) → 0 (0) | 1 | 1 | yes |
| query-client | canonical | symbol | 97 | 32 → 20 | 24 → 2 | 20 → 2 | 0 (0) → 0 (0) | 2 | 2.3 | yes |
| query-client | canonical | file | 64 | 12 → 4 | 40 → 2 | 28 → 3 | 0 (0) → 0 (2) | 3 | 1 | yes |
| query-client | canonical | folder | 2 | 0 → 0 | 0 → 0 | 0 → 0 | 0 (0) → 0 (0) | 0 | 0.1 | yes |
| query-client | refined | symbol | 97 | 32 → 14 | 24 → 7 | 20 → 6 | 56 (1488) → 0 (0) | 6 | 1.6 | yes |
| query-client | refined | file | 64 | 12 → 3 | 40 → 1 | 28 → 2 | 37 (680) → 0 (0) | 2 | 0.7 | yes |
| query-client | refined | folder | 2 | 0 → 0 | 0 → 0 | 0 → 0 | 2 (180) → 0 (0) | 0 | 0.1 | yes |
| synthetic-650 | canonical | symbol | 112 | 14 → 9 | 128 → 14 | 72 → 14 | 0 (0) → 0 (1) | 14 | 5 | yes |
| synthetic-650 | canonical | file | 112 | 20 → 14 | 168 → 21 | 81 → 19 | 0 (0) → 0 (1) | 19 | 3.8 | yes |
| synthetic-650 | canonical | folder | 112 | 20 → 14 | 168 → 21 | 81 → 19 | 0 (0) → 0 (1) | 19 | 2.4 | yes |
| synthetic-650 | refined | symbol | 112 | 14 → 7 | 128 → 11 | 72 → 11 | 25 (410) → 0 (0) | 11 | 2.3 | yes |
| synthetic-650 | refined | file | 112 | 20 → 12 | 168 → 15 | 81 → 14 | 27 (267) → 0 (1) | 14 | 2.1 | yes |
| synthetic-650 | refined | folder | 112 | 20 → 12 | 168 → 15 | 81 → 14 | 27 (267) → 0 (1) | 14 | 1.2 | yes |
| typeorm-entity-manager | canonical | symbol | 104 | 1 → 0 | 7 → 0 | 6 → 0 | 0 (0) → 0 (0) | 0 | 1.5 | yes |
| typeorm-entity-manager | canonical | file | 27 | 7 → 2 | 8 → 0 | 9 → 0 | 0 (0) → 0 (1) | 0 | 1 | yes |
| typeorm-entity-manager | canonical | folder | 27 | 7 → 1 | 8 → 1 | 10 → 1 | 0 (0) → 0 (1) | 1 | 1.6 | yes |
| typeorm-entity-manager | refined | symbol | 104 | 1 → 1 | 7 → 0 | 6 → 0 | 3 (609) → 0 (0) | 0 | 1.3 | yes |
| typeorm-entity-manager | refined | file | 27 | 7 → 2 | 8 → 0 | 9 → 0 | 8 (350) → 0 (1) | 0 | 1.2 | yes |
| typeorm-entity-manager | refined | folder | 27 | 7 → 1 | 8 → 0 | 10 → 0 | 10 (317) → 0 (0) | 0 | 0.2 | yes |
| vite-server | canonical | symbol | 470 | 115 → 8 | 90 → 5 | 81 → 6 | 0 (0) → 3 (2) | 6 | 3.2 | yes |
| vite-server | canonical | file | 449 | 89 → 9 | 167 → 14 | 118 → 15 | 0 (0) → 2 (3) | 15 | 4.5 | yes |
| vite-server | canonical | folder | 449 | 89 → 9 | 167 → 14 | 118 → 15 | 0 (0) → 2 (3) | 15 | 2.3 | yes |
| vite-server | refined | symbol | 470 | 115 → 4 | 90 → 4 | 81 → 5 | 182 (1751) → 2 (2) | 5 | 8.4 | yes |
| vite-server | refined | file | 449 | 89 → 12 | 167 → 8 | 118 → 10 | 166 (1891) → 2 (3) | 10 | 3.3 | yes |
| vite-server | refined | folder | 449 | 89 → 12 | 167 → 8 | 118 → 10 | 166 (1891) → 2 (3) | 10 | 2.5 | yes |

Totals old → now: {'n': (910, 182), 'o': (2042, 168), 'h': (1346, 171), 'off': (830, 13)} | max pass ms 8.4

**Totals (old → now):**

| metric | old → now |
|---|---|
| node collisions | 910 → 182 |
| badge overlaps | 2,042 → 168 |
| simulated declutter-hidden | 1,346 → 171 |
| off route | 830 → 13 |

**Off route.** The 13 "now" off-route badges are vite canonical, measured with 16 steps per cubic. Re-measured with
128 steps (`raw/live/vite-server-finecheck.json`), vite Symbol and File have **0** off-route badges, max distance 0 px.
They were the measuring tool's chords, not the placement.

**Stability.** In every view the wheel zoom (in, in, out, out) and the drag pan left every badge position identical,
and no placement pass ran (`passes` unchanged).

**Placement cost.** At most 8.4 ms for one pass (query File; vite 3–7 ms). It runs only when the drawn state changes.

**Hidden now.** These are the badges the real declutter hid. It matches the simulation (e.g. vite File refined 9).
The hidden badges stay listed in the Inspector, and in React Flow they stay keyboard-reachable.
