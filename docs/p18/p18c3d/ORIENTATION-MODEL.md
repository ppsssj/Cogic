# P18-C3D — orientation model

Lab implementation: `docs/p18/layout-lab/src/c3d-orient.ts`, plus the `orient` argument of the lab's `drawnRoutes`.

## Layering

```
layout (unchanged) ──► orientation decision ──► anchors + stubs (P18-B mechanics, chosen sides) ──► canonical route ──► refined (C3C, unchanged)
```

Orientation is decided **before** routing, from the layout and the relations only. The C3C routing contract
(anchors and stubs fixed, the interior refined) then applies unchanged to the chosen anchors.

## Units and candidates

**Units**
- a node's control pair (free card, class header, group);
- optionally each member row's pair.

**Candidates per policy**

| policy | candidates |
|---|---|
| O0 | product: in left, out right |
| O1 | + in right, out left |
| O2 | + in top / out bottom and in bottom / out top |
| O3 | every ordered pair of distinct sides (≤ 12) |
| "m" suffix | member rows may also swap left / right |
| O4 | O3m's proposals verified one by one on real routes |

All are filtered by PORT-CONSTRAINTS.md.

## Cost (the cheap estimate)

For each relation incident to the unit, with the partner at its **current** orientation:

```
cost(edge) = |stubA − stubB|₁ + wrap(A) + wrap(B)
stubX      = anchorX + 30 px · outward normal(sideX)
wrap(X)    = (half the node's extent across the side) + 60 px   if X's stub points away from the other stub, else 0
```

A unit's cost is the sum over its incident relations. The number of relations enters only through that sum; no
count weight is added.

## Decision

- Units are visited in id order, at most 3 sweeps, each unit taking its best candidate given its partners' current
  orientation (coordinate descent).
- **Hysteresis:** a unit switches only for a gain > max(40 px, 5 % of its cost), so near-ties never flip.
- The result is deterministic: a pure function of the layout boxes, the relations and the policy.

## O4 (route-aware, bounded)

- O3m's proposed switches are tried one at a time, by estimated gain.
- Each is kept only if the **whole graph's** canonical routes get shorter while through-node edges, crossings,
  own-row intersections and unrelated overlap all stay equal or fall.
- **Limits:** 60 candidates, 180 s.
- The lab re-measures the whole graph per candidate. A product version would need the incremental evaluation of
  C3B (affected edges, crossing grid).
