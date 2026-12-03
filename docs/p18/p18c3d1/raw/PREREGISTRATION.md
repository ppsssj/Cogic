# P18-C3D.1 pre-registration (written 2026-12-04T00:34:13+09:00, before any C3D.1 run)

## Scope

**Only class member rows change sides** (left ↔ right, the same side for a row's IN and OUT ends). Everything else
keeps the product policy: free cards, class headers, files, folders and groups. Same-card relations, ids, direction
and anchor meaning are unchanged. Every arm is evaluated with **refined** routing (the product config), plus canonical
for reference.

## Arms

| arm | definition |
|---|---|
| M0 | product sides + refined |
| M1 | each member row takes the side with the least estimated cost (C3D cost model) |
| M2 | M1 + cheap safety checks |

**M1 cost model** (C3D): the stub-to-stub Manhattan distance plus a wrap penalty, partners at their current side,
member-id order, ≤ 3 sweeps, switching only for a gain > max(40 px, 5 %).

**M2 safety checks.** A switch from M1 is kept only if all of these hold; otherwise the row stays on its product side.
- (a) **Minimum effect:** the estimated gain is ≥ max(80 px, 15 % of the row's cost).
- (b) **No more obstacle crossings.** For each relation of the row, the straight segment between the two stub points
  is tested against the routing obstacle index (cards, rows, headers, collapsed groups). Obstacles owned by neither
  end, summed over the row's relations, must not rise.
- (c) **No more re-entry into the own card.** On the same segments, crossings of the row's own card (body or rows)
  must not rise.
- (d) **Budget:** the whole decision (M1 plus checks) is ≤ 50 ms per state. If it is exceeded, M0 is used.

No other parameter exists or is tuned.

## Graphs

| role | graphs |
|---|---|
| Class-heavy (known) | typeorm-entity-manager, typeorm-select-qb, excalidraw-scene, query-client, anchor-fixture |
| Small, or where C3D policies failed (known) | orientation-fixture, demo-d2, hono-context, datefns-format |
| Cost / safety only (known) | vite-server |
| **New holdout** (a repository never used before, class-centric) | **pixi-graphics** (pixi.js ES modules, scene/graphics/shared/GraphicsContext.mjs, depth 1) |

## Criteria (per graph, refined, against M0; units never summed)

**Bounds (safety):**
- through-node edges ≤ +2 %;
- crossings ≤ +2 %;
- total length ≤ +3 %;
- unrelated-relation overlap ≤ +10 % (or ≤ +2,000 px when M0's value is below 20,000 px).

**Improvement (minimum effect size):** any of
- through-node edges ≤ −5 %;
- crossings ≤ −5 %;
- own-row intersections ≤ −20 % (only counted when M0 has ≥ 10).

A length rise within the bound that accompanies an improvement is recorded separately.

## Verdict for each of M1 and M2

**MEMBER_PORTS_READY_FOR_REVIEW** requires all of:
- the bounds hold on **every** graph above, including vite and the holdout;
- improvement on ≥ 3 of the 5 class-heavy graphs;
- on the holdout, an improvement if its M0 own-row count is ≥ 10, else the bounds only;
- the decision budget is met on every graph.

**Otherwise: MEMBER_PORTS_NOT_RECOMMENDED**, and the orientation research ends (spec §6).

**Cognitive cost** (rows of one class leaving on both sides) is reported separately as an unmeasured risk; it is not
part of the geometric verdict.
