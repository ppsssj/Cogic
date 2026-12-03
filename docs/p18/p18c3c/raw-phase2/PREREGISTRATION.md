# P18-C3C Phase 2 pre-registration (written 2026-12-03T21:28:53+09:00, before any Phase 2 run)

**Arms** (all on the product pipeline, with only the named option changed):

| arm | definition |
|---|---|
| R0 | canonical routes |
| R3q | the product refined batch |
| A | R3q + `policy.spread = 4` (R4-A) |
| B | R3q + `lanes = "width"` (R4-B) |
| C | R3q + `border = true` (R4-C) |
| ABC | all three |

R4-D (bundling) is a feasibility analysis only.

**Parameters** are fixed in code and not tuned:
- spread 4 × 6 px;
- lanes: gap 6, NUDGE_CLEARANCE 4;
- border: band 6, minRun 24, minOverlap 16.

**Obstacles and metric:** both use the estimated drawn header width (90 + 6.5 px per name character). The product now
reports the real widths.

**Graphs:**

| role | graphs |
|---|---|
| Tuning (inspection only) | anchor-fixture, demo-d2, hono-context, synthetic-650 |
| Known validation | query-client, typeorm-entity-manager, excalidraw-scene, typeorm-select-qb, vite-server |
| **New holdout** | **datefns-format** (date-fns core, src/format/index.ts, depth 2; a repository never used before) |

**Selection rule** (graph level, each metric against R3q of the same graph; units never summed). An arm qualifies if,
on at least 3 of the 4 tuning graphs:
- overlap falls; and on **every** tuning graph:
- through-node edges rise ≤ 2 %;
- crossings rise ≤ 2 %;
- total length rises ≤ 3 %;
- directional corners rise ≤ 10 %.

A qualifying arm must then meet the same per-graph bounds on the holdout, and its overlap must fall there too.

Post-hoc changes go to a separate sensitivity section.
