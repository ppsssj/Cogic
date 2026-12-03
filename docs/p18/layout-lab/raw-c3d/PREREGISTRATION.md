# P18-C3D pre-registration (written 2026-12-03T22:49:58+09:00, before any C3D run)

## Arms (lab, existing layout and S0 class geometry; positions and sizes unchanged)

| arm | candidates |
|---|---|
| O0 | product policy |
| O1 | left / right swap of the node control pair |
| O2 | opposite sides (4) |
| O3 | distinct sides (≤ 12) |

- **Suffix "m":** member rows may also swap left / right (per member).
- **Allowed sides:**
  - free code card: 4;
  - class header: left, right, top;
  - expanded group: left, right, top;
  - collapsed group: 4;
  - member row: left, right.
- **Never re-oriented:** same-card, dataflow-only, module and same-card-target handles.

## Decision

- **Cost:** per unit, the sum over incident relations of the stub-to-stub Manhattan distance (stub 30 px), plus a
  wrap penalty (half the node's extent + 60 px) for each end whose stub points away from the other end.
- **Order:** node-id order, ≤ 3 sweeps.
- **Hysteresis:** a unit switches only for a gain > max(40 px, 5 % of its current cost).

These parameters are fixed here and not tuned.

## O4 (route-aware)

Run only if O1–O3 show a promising but inconsistent effect (estimate vs real Spearman < 0.5 or real gains negative
for > 30 % of the switched units).

## Graphs

| role | graphs |
|---|---|
| Tuning (inspection only; no parameter is tuned) | orientation-fixture, demo-d2, hono-context, synthetic-650, query-client |
| Known validation | anchor-fixture, typeorm-entity-manager, typeorm-select-qb, excalidraw-scene, datefns-format, vite-server |
| **New holdout** | **excalidraw-history** (excalidraw main package, history.ts, depth 2) |

## Selection rule (graph level, canonical routes, against O0; units never summed)

An arm **qualifies** if, on at least 3 of the 5 tuning graphs, **total length falls**, and on every tuning graph:
- through-node edges rise ≤ 2 %;
- crossings rise ≤ 2 %;
- own-row intersections do not rise;
- unrelated-relation overlap rises ≤ 5 %;
- directional corners rise ≤ 10 %.

**Among qualifying arms**, the simplest (O1 < O2 < O3; without "m" before with) whose median length gain on the
tuning set is within 1 point of the best is chosen.

**The chosen arm must meet the same bounds on the holdout**, with total length falling there, and is then combined
with refined routing (R3q, product config). It passes refined if, against O0 + R3q, through-node edges rise ≤ 2 %,
crossings rise ≤ 2 % and total length falls.

## Verdict

| verdict | condition |
|---|---|
| ORIENTATION_READY | holdout passes and the refined combination passes |
| ORIENTATION_PARTIAL | tuning qualifies but the holdout or refined fails |
| ORIENTATION_NOT_RECOMMENDED | no arm qualifies |

**Class two-column reassessment (spec §9):** run only if an arm reaches PARTIAL or READY.

## Addendum: O4 (written 2026-12-03T22:54:31+09:00, after the tuning screening, before any O4 run)

**Screening outcome (raw-c3d/orient-tuning.json): no arm qualifies.**
- O1 / O2 / O3: hono own-row intersections rise; demo-d2 through-node +7.7 % (26 → 28).
- O1m / O2m / O3m: demo-d2 through-node +7.7 %; query unrelated overlap +19–20 %.

**The O4 trigger is met.** Estimate-vs-real Spearman is < 0.5 on synthetic-650 (0.21–0.30) and query (0.495).

**O4 definition**
- Candidates: the units O3m's decision would switch, with that decision's pair, in decreasing estimated gain.
- Each candidate is applied alone to the current state and verified on the **real canonical routes of the whole
  graph**.
- It is kept only if total length falls and through-node edges, crossings, own-row intersections and unrelated
  overlap **all do not rise**. Otherwise it is reverted.

**Limits:** at most 60 candidates and 180 s per graph. The best state so far is kept when a limit is hit.

**O4 is judged by the same selection rule and holdout as above.**

## Addendum: §9 class two-column reassessment (written 2026-12-03T23:14:06+09:00, before running it)

**Outcome so far** (raw-c3d/orient-tuning-refined.json, orient-holdout.json)
- O4 qualifies on the tuning set and passes the holdout in canonical routing.
- **The refined combination fails on 3 / 5 tuning graphs**: fixture through-node +5.9 % and crossings +8.8 %;
  demo-d2 crossings +3.3 %; query length +0.03 %.
- **Verdict by the rule: ORIENTATION_PARTIAL.**

**§9 therefore runs as fixed above, limited:**
- 2×2 of {S0, S1} × {O0, O4} at aspects 0.6 / 1.0 / 1.6 / 2.4;
- graphs: typeorm-entity-manager, typeorm-select-qb, typeorm-data-source, and demo-d2 as the small-class control;
- canonical and refined routing.

**Settings**
- **O4 limits:** 20 candidates, 60 s per run.
- **In S1, member rows are not re-oriented.** Their side is fixed by their column, and a row may not reach the other
  side through the other column.

**Reading.** "2 columns + O4" counts as an improvement only if, against "2 columns + O0", crossings and through-node
edges both fall at a majority of the profiles. Otherwise GEOMETRY_NOT_ADOPTED stands.
