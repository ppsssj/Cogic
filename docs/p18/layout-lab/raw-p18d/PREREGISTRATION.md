# P18-D pre-registration (written 2026-12-04T01:04:56+09:00, before any P18-D measurement)

## Compared

| placement | where the label / badge goes |
|---|---|
| P0 (current) | the route function's label point: bezier t = 0.5, React Flow's smooth-step centre, the bracket's middle. With refined routing it stays the **canonical** point. |
| P1 (`labelPointOnPath`, src/shared/edgeLabel.ts) | on the **drawn** route by arc length: fraction 0.5 (shifted ±0.14 / ±0.28 for the 2nd–5th labelled sibling between the same node pair), candidates at ±0.1 / ±0.2 / ±0.3, ≥ 44 px from both ends, the box clear of cards, member rows, group headers and collapsed groups, else the fewest touched |

No parameter is tuned.

## Set

**Labelled edges:** every drawn edge with ≥ 2 member relations (an aggregate badge, text "<kind> ×<n>"). Dataflow
labels use the same function; they are shown only on focus or selection, so they are not part of the default count.

**Badge size (world px):** 18 + 6.2 px per character × 20 px.

**Graphs:** anchor-fixture, demo-d2, hono-context, query-client, typeorm-entity-manager, excalidraw-scene,
synthetic-650, vite-server. **Levels:** Symbol, File, Folder. **Routing:** canonical (R0) and refined (R3q, product
config).

## Metrics (per graph × level × routing)

- **node collisions:** badges whose box touches a card, member row, group header or collapsed group (expanded group
  containers excluded);
- **badge overlaps:** pairs of overlapping badge boxes;
- **hidden by declutter:** the rule both renderers use. Badges by descending count; a badge is hidden if it covers a
  group header or a badge already kept;
- **path distance:** the badge point's distance to the **drawn** route (max and count > 2 px);
- **counts:** members per badge, which must be identical;
- **placement time:** per state, the sum over labelled edges.

## Adoption criteria (P1 vs P0)

P1 is adopted if, on every graph × level × routing:
- path distance ≤ 2 px for every badge;
- node collisions, badge overlaps and declutter-hidden badges each do not rise.

Also: node collisions or badge overlaps fall in total; counts are identical; placement ≤ 10 ms per state on vite
(lab).

**If an ordering criterion fails on some state,** the policy is still reported, but adoption requires a fix that
meets it, documented as a post-hoc change.

**Live checks after adoption:**
- WebGL vs React Flow badge position parity (≤ 1 px world);
- export (React Flow DOM) equal to React Flow;
- the badge stays on the drawn route after the refined swap;
- no badge moves on pan / zoom.

## Addendum (written 2026-12-04T01:05:59+09:00, after the main run, before any P2 run)

**Main run (raw-p18d/badges-main.json):**
- P1 removes most node collisions and every off-path badge.
- **Badge overlaps and declutter-hidden badges rise on some states:**
  - anchor File R0: 0 → 1;
  - hono File R3q: 4 → 5;
  - typeorm-em File R3q: 4 → 11, hidden 8 → 9;
  - excalidraw Folder: overlaps 2 → 6 (R0) / 2 → 5 (R3q).

**So P1 is not adopted as is.**

**Post-hoc candidate P2:** P1 run as one pass per state, in a fixed order (count desc, then id); a candidate also
counts the badges already placed as obstacles. Same criteria; P2 is reported as a post-hoc change.
