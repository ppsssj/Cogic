# P18-D — label and badge policy

## By level (what a reader needs)

| level | relations drawn | default text | on demand |
|---|---|---|---|
| Folder | between folders / collapsed groups, mostly aggregated | **badge per kind:** `<kind> ×<n>` | Inspector: every member relation |
| File | between files (collapsed), aggregated | **badge per kind** | Inspector |
| Symbol | individual relations; aggregates only where relations share endpoints and handles (and, when expanded, label) | badges where aggregated; **no label on single relations** | dataflow label on focus or selection; Inspector |
| Detail | as Symbol | as Symbol | as Symbol |

## By case

| case | policy (unchanged in meaning) |
|---|---|
| Single relation | no label; kind by line style (colour, dash, arrow) |
| Same-kind multiple | one edge, one badge `<kind> ×<n>`; n is distinct relation ids, never runtime calls |
| Mixed kinds between one pair | **one badge per kind**, never a merged badge. A mixed badge would hide which count belongs to which kind. Since P18-D the badges sit at **different points along their routes** (slots), not stacked on one point |
| Selected / highlighted / Focus | as before: selection and focus styling; the focus text in the badge; dataflow label of the focused relation |
| Trace / Runtime Debug | unchanged rules on the trace graph |

**Relation count vs kind count.** A badge always states one kind and its count. Several kinds between one pair are
several badges.

## Placement (new in P18-D, both renderers and the export)

**`labelPointOnPath` / `placeLabels`** (src/shared/edgeLabel.ts):
1. **On the drawn route.** The point is chosen on the route actually drawn (canonical or refined), by arc length.
   This fixes the refined off-route defect.
2. **Preferred point.** Half way, shifted by slot (±0.14, ±0.28 of the length) for the 2nd–5th labelled sibling
   between the same node pair. Badges come first (by kind, then id); dataflow labels take the later slots, so a label
   appearing on focus never moves a badge.
3. **Candidates and constraints**
   - Candidates are ±0.1 / ±0.2 / ±0.3 of the length around the preferred point, within 0.15–0.85.
   - Each keeps ≥ 44 px of route from both ends (ports, member stubs, arrowheads).
   - The box must be clear of cards, member rows, group headers (at the drawn width) and collapsed groups.
4. **One pass per drawn state**, ordered by member count (descending), then id. A label also avoids the labels placed
   before it, so the badge with the most relations gets the best point.
5. **No clear point:** the candidate touching the fewest obstacles. Declutter then applies as before: the badge is
   hidden if it covers a header or a bigger badge.
   - React Flow keeps hidden badges keyboard-reachable.
   - In both renderers, the Inspector and the node selection still list every relation.

**Never changed by placement:** node positions, routes, relation ids, members, counts, the badge's text.

## Stability

| when | what happens |
|---|---|
| The drawn state changes (routes, obstacles, labelled set, sizes) | placement recomputes |
| Hover, focus text, zoom, pan, Inspector | placement is reused (WebGL: keyed cache; React Flow: memoised per route) |
| Transitions | keep the route function's point; the pass runs on the final frame (no per-frame placement cost) |
| Refined swap | the swap changes the drawn routes, so the badges follow their new routes in the same frame |
| React Flow interactive (compatibility renderer) | renders only what is in view, so it places each label on its own route against the obstacles (`labelPointOnPath`); a global pass over a viewport-dependent set would move badges while panning |
| React Flow export (every element rendered) | runs the same global pass as WebGL, so the export equals the WebGL view |

## Not in scope

- Changing what a relation means or counts.
- Mixed-kind merged badges.
- Edge hit testing (P18-E).
- Unifying badge scale between the renderers (recorded in the audit).
