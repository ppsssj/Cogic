# P18-C3B — move candidates and their validation

Policy fixed beforehand: `layout-lab/raw-c3b/PREREGISTRATION.md`. Raw data: `raw-c3b/<graph>.json`. Tables:
`raw-c3b/tables.md`.

## Search outcome at the pre-registered budget (10 s)

| graph | role | accepted moves | boxes moved | mean / max px | evaluated | illegal | rejected by policy | search ms | incremental = full (sampled) |
|---|---|---|---|---|---|---|---|---|---|
| anchor-fixture | validation | 0 | 0 | 0 / 0 | 111 | 197 | 111 | 817 | 12/12 |
| demo-d1 | tuning | 1 | 1 | 32 / 32 | 228 | 398 | 226 | 2,265 | 12/12 |
| demo-d2 | tuning | 2 | 2 | 48 / 64 | 338 | 607 | 315 | 3,810 | 12/12 |
| excalidraw-scene | holdout-c2b (known) | 1 | 2 | 190 / 190 | 17 | 4 | 16 | 14,173 | 12/12 |
| hono-context | validation | 1 | 1 | 64 / 64 | 40 | 40 | 32 | 10,331 | 10/12 |
| query-client | holdout (known) | 1 | 1 | 32 / 32 | 11 | 10 | 6 | 11,145 | 11/11 |
| synthetic-650 | tuning | 0 | 0 | 0 / 0 | 29 | 33 | 29 | 10,348 | 12/12 |
| typeorm-entity-manager | holdout-c3a2 (known) | 1 | 8 | 128 / 128 | 17 | 0 | 15 | 14,036 | 11/12 |
| **typeorm-select-qb** | **holdout-c3b (new)** | **0** | 0 | 0 / 0 | **1** | 0 | 1 | 12,129 | 1/1 |
| vite-server | validation | 0 | 0 | 0 / 0 | 2 | 0 | 2 | 13,061 | 2/2 |

**Budget.**
- **The anytime checkpoints show no accepted move at 50, 100, 250, 500 or 2,000 ms on any large graph.**
- A round can finish after the 10 s stop (it evaluates only candidates started before the stop, then commits its
  best), so search times of 10–14 s appear. The moves on hono, query, excalidraw and typeorm-em were committed after
  10 s.
- **A strict 10 s budget would have kept L0 on every graph larger than the demos.**
- On the large graphs the time per round goes to:
  - rebuilding the state (all routes analysed, crossing grid);
  - about 250 ms per candidate.

  So the budget covers only 1–40 candidates.

**Illegal.**
- Most rejected candidates break the sibling gap or leave the parent interior. Cogic's file groups are packed, so
  the free space for moves is small.
- No candidate passed `legal` and then broke a hard constraint. The final check on every Lopt holds:
  `legalAll`, `sizesSame`, `relationsSame` all true.

## Incremental vs full

**Crossings:** the incremental Δ equals the full Δ in **every** sampled candidate (98 / 98).

**Through-node edges** agree in 95 / 98 samples and differ in 3 (hono 2, typeorm-em 1).
- The search counts hits with the **routing model** (`analyzeRoute`, including collapsed group bodies).
- The full evaluation uses the **P18-C1 metric** (`measureGeometry`: cards, rows, headers, no group bodies).
- The difference is the definition, not the incremental bookkeeping. On the samples where both definitions agree on
  the obstacles, the deltas match.
- **Every accepted state was re-measured in full**, and the 2×2 below uses only full measurements.

## Moves by kind

| kind | accepted | where |
|---|---|---|
| L1 translate | 4 | hono `Context` ↓64, query `types.ts:6066` 32, typeorm `query-runner` folder ←128, demo-d1 32 |
| L2 swap | 1 | excalidraw `types.ts` |
| L3 corridor | 1 | demo-d2 |
| L4 partner | 1 | demo-d2 |

**L1 dominates, and on the large graphs only round 1 completed.**

## Sensitivity: 120 s budget (post-hoc, not the pre-registered result)

Same policy and candidates; only the hard stop is raised to 120 s. **This is not the pre-registered result.**

| graph | accepted moves | boxes moved | evaluated | illegal | rejected by policy | search ms |
|---|---|---|---|---|---|---|
| hono | 3 (L1 `Context`, L4 partner `context.ts:7298`, L1) | 2 | 454 | 491 | 417 | 120,140 |
| query | 1 (L4 partner of `types.ts:6066`) | 1 | 98 | 151 | 63 | 120,374 |
| typeorm-em | 1 (same as at 10 s) | 8 | 68 | 63 | 60 | 128,804 |
| synthetic-650 | 0 (all candidates exhausted at 31 s) | 0 | 139 | 173 | 139 | 30,917 |
| typeorm-select-qb (new holdout) | 1 (L4 partner, `SelectQueryBuilder.ts` card 64 px) | 1 | 29 | 42 | 26 | 129,280 |

**12× the budget buys at most 2 more moves.** On synthetic-650 the whole candidate set was exhausted with no
acceptable move.
