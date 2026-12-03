# P18-C3D — current port policy and orientation constraints

## What the product uses today (S0, #97)

Sources:
- `CanvasPane.tsx`: React Flow handles;
- `semanticProjection.ts`: handle ids per projected relation;
- `edgeAnchors.ts`: group and class anchors;
- the WebGL `handleAnchor` (`model.ts`), which mirrors the same handles;
- `edgeRoute.ts`: routes.

| unit | control IN | control OUT | dataflow IN | dataflow OUT | special |
|---|---|---|---|---|---|
| Free code card (function / symbol, no member rows) | **left**, card middle | **right**, card middle | **top**, centre | **bottom**, centre | — |
| Class card (has member rows), its own relations | **left**, header (y = 44) | **right**, header (y = 44) | uses the control ports (a class has no dataflow handles in use) | same | `in-control-right` (right) for member → own class |
| Class member row | **left** (row, x + 38) | **right** (row, x + w − 9) | uses the row handles | same | `in-child-right-*` (right) for same-card targets; stubs leave the card at ±14 px (`exitX`) |
| File group (expanded) | **left**, header row | **right**, header row | **top**, centre | **bottom**, centre | `out-module` (right of the header), `out-module-dataflow` (below the header) |
| Folder group (expanded) | **left**, header row | **right**, header row | **top** | **bottom** | — |
| Collapsed file / folder | same handles as the group; the projection picks `in/out-dataflow` for dataflow and `in/out-control` otherwise | | | | — |
| Aggregated relation (Semantic Zoom) | drawn on the group / collapsed handles above, with a badge; no ports of its own | | | | — |
| Same-card relation | bracket right of the card (P18-B), lanes by span | | | | — |

**The route engine already supports four sides.** `routeEdgeCommands` takes `pos` ∈ left / right / top / bottom;
`dy` offsets along any border, and bezier and smooth-step work from every side.

**The nodes do not.** Every unit has exactly one side per (kind, direction): control is always left → right, and
dataflow is always top → bottom. What is fixed is the **port policy**, not the engine.

## Orientation constraints used in C3D (lab)

| unit | sides allowed for its control pair | why |
|---|---|---|
| Free code card | left, right, top, bottom | nothing inside the card to cross |
| Class header ports | left, right, **top** | bottom would leave through the member rows |
| Member row | **left, right only** | top / bottom would cross the other rows; only the first and last row could, which is an inconsistent rule |
| Expanded group header | left, right, **top** | bottom would cross the group's content |
| Collapsed group | left, right, top, bottom | one box |

**Never re-oriented:**
- dataflow-only handles (top / bottom: kept as their separate lanes);
- module handles;
- same-card targets and brackets (P18-B policy);
- aggregated badges.

**Shared sides.** When a control port moves to top or bottom, it shares that border with the dataflow port. Both use
one port group (`portOffset` along the border), so they never stack on one point.

**Invariants**
- IN and OUT of one unit are always on different sides.
- All relations of one unit's control pair share its orientation; there is no per-edge choice.
- Logical source and target, kind, direction, arrowheads, members and ids are unchanged. Only the drawn end side
  moves.
