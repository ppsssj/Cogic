# P18-C3B Phase 2 pre-registration (written 2026-12-03T18:18:48+09:00, before any local-layout run)

- Holdout: typeorm-select-qb (typeorm packages/typeorm, src/query-builder/SelectQueryBuilder.ts, depth 1). Same
  repository as the C3A2 holdout, different subgraph. Never used for tuning. No graph below is tuned on: there are
  no tuned parameters; everything is fixed here.
- Search: Symbol state of the existing Cogic layout (C0); canonical routes (R0) during the search; top 6 blockers
  (owners with most blocked edges) per round; at most 8 rounds; greedy (best accepted candidate per round).
- Candidates: L1 translate the blocker card / group by 16, 32, 64, 128 px in 4 directions; L2 swap with an adjacent
  sibling card of the same file; L3 widen a corridor: shift the blocker's later siblings in its file by 32 or 64 px
  right / down; L4 translate the blocked edges' other end cards (top 3 partners) by 32, 64, 128 px in 4 directions.
- Hard constraints: same parent; inside the parent's interior (padding, header); no overlap with siblings and a gap
  >= 32 px; no group growth (so no area change, no ancestor change); sizes, ids, rows, relations unchanged; groups
  move with all descendants.
- Acceptance (graph level, all must hold; units never summed): through-node edges decrease; crossings do not
  increase; total length grows <= 1 %.
- Budgets: anytime checkpoints at 50, 100, 250, 500, 2000, 10000 ms of search time (hard stop 10 s).
- 2x2 evaluation on the final state: L0-R0, L0-R3q, Lopt-R0, Lopt-R3q (R3q = product refined config).
