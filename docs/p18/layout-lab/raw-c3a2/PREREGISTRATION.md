# P18-C3A2 pre-registration (written 2026-12-03T16:57:55+09:00, before any C3A2 run on the holdout)

- Holdout: typeorm-entity-manager (typeorm packages/typeorm, src/entity-manager/EntityManager.ts, depth 1; 146 nodes,
  509 relations). Generated before any routing on it; never used for tuning. excalidraw-scene is NOT independent
  any more (its results were seen in P18-C2B / C3A).
- G2 tuning (demo-d1, demo-d2, synthetic-650, Symbol; rule in src/c3a2-route.ts header): **no grid point met the
  pre-declared rule** (mean retention of G0's through-node reduction >= 75 %): synthetic-650 retained at most 41 %.
  Post-hoc and labelled as such: G2 = { rate: 2, cap: 6 } (the most permissive grid point, highest retention:
  demo-d1 89 %, demo-d2 69 %, 650 41 %). R3q-G0 (no guard) is reported alongside.
- Nudging: gap 6 px, max 4 lanes per side, clearance check 4 px, length <= +5 %, no more crossings / corners / hits.
- Nothing above changes after the holdout run.
