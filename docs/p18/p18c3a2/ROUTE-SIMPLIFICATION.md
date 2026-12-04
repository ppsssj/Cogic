# P18-C3A2 — Bends and route simplification

## Metrics (the P18-C1 bend definition is unchanged)

| metric | definition |
|---|---|
| **bends (C1)** | direction changes > 30° along the route flattened at 8 px (P18-C1 `measureGeometry`, unchanged; a rounded corner usually counts once) |
| **directional corners** | direction changes > 30° at the route's command vertices (Q control points included), i.e. real turns |
| **rounded corners** | number of `Q` commands (rounded orthogonal corners) |
| **waypoints** | commands between the first and the last (path complexity) |
| **detour ratio** | route length / canonical route length, per edge (median / p95) |

## Simplification (`simplifyRoute`)

Limited, no new routing. It applies to detour and search results before rounding:
- segments shorter than 2 px are merged away;
- collinear points are removed;
- greedy orthogonal shortcuts: from each interior point, the farthest later interior point reachable by **one
  axis-aligned segment or one L** that passes nothing.

**Never touched:** the end stubs (anchor to the first point outside the end box), anchors, and lanes.

**Every result is re-checked as drawn.**
- The rounded curve is flattened and analysed: no more hits than before, length and bend limits.
- If rounding re-enters an obstacle, the sharp polyline is used; otherwise the candidate is rejected.

## Results — Symbol (lab), R3 → R3 + simplification

| graph | directional corners R0 / R3 / R3+simplify | rounded corners R3 → +simplify | waypoints R3 → +simplify | crossings vs R0 (R3 → +simplify) | overlap vs R0 (R3 → +simplify) | through vs R0 |
|---|---|---|---|---|---|---|
| anchor-fixture | 67 / 110 / **81** | — | — | +11 % → **−2 %** | +29 % → +25 % | −71 % → −71 % |
| demo-d1 | 49 / 96 / 76 | — | — | +15 % → +32 % | +3 % → +22 % | −100 % → −100 % |
| demo-d2 | 69 / 176 / 116 | — | — | +13 % → +6 % | +7 % → **+76 %** | −96 % → −89 % |
| hono-context | 688 / 1,544 / **1,002** | — | — | −14 % → −15 % | +22 % → +26 % | −94 % → −93 % |
| query-client | 853 / 2,290 / 1,677 | — | — | +10 % → +9 % | +99 % → **+139 %** | −77 % → −78 % |
| excalidraw-scene | 523 / 1,647 / 1,122 | 10,184 → 1,113 | 20,473 → 2,297 | −9 % → −8 % | +135 % → +171 % | −86 % → −86 % |
| synthetic-650 | 1,818 / 3,234 / 2,621 | 10,439 → 2,622 | 21,035 → 5,395 | +1 % → 0 | +39 % → +42 % | −82 % → −82 % |
| vite-server | 7,203 / 9,940 / 8,757 | 36,154 → 8,515 | 74,079 → 18,684 | +1 % → +1 % | +5 % → +8 % | −40 % → −40 % |
| typeorm (holdout) | 767 / 1,688 / 1,264 | 14,864 → 1,257 | 29,939 → 2,692 | +53 % → +49 % | +79 % → **+124 %** | −95 % → −95 % |

Rounded-corner and waypoint counts per graph are in `raw/lab/raw-c3a2/tables.md`.

## Reading

**What simplification does**
- **Directional corners fall by 12–35 %** against R3.
- **Rounded corners and waypoints fall about ×4–9.** The search produces many tiny steps on its sparse grid;
  simplification removes them.
- The through-node reduction is kept (within ±7 points).

**But:**
- **Overlap rises** on several graphs (demo-d2 +7 → +76 %, query +99 → +139 %, typeorm +79 → +124 %). Shortcuts pull
  routes onto the same straight lines.
- **Nudging recovers only part of it** (R3q-G0 vs R3+simplify: query +139 → +128 %, typeorm +124 → +116 %).

**Directional corners stay above R0** (×1.2–2.5). Curved canonical routes have few vertices; any orthogonal detour
adds real turns. **The remaining corners are a layout problem** (obstacles sitting on the direct line), handed to
C3B.

**Detour ratio:**
- median 1.00–1.08 (most edges keep their length);
- p95 1.16–1.65 (the edges forced around crowded areas).

These p95 edges are the C3B candidates (P18-C3B-HANDOFF.md).
