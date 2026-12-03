# P18-C3D — integration recommendation

## Recommendation

**Do not integrate node port orientation into the product now.** No hidden prototype and no live verification were
built (spec §10 makes them conditional on a meaningful improvement).

**Reasons**
1. **The pre-registered outcome is ORIENTATION_PARTIAL.** The only qualifying policy (O4) passes in canonical
   routing, but its refined combination fails on 3 of 5 tuning graphs.
2. **The effect that survives the safety checks is small:** −0 … −1.5 % length, a few crossings and through-node
   edges.
3. **The safe policy (O4) is not product-viable as built.** It takes 0.3–234 s per state in the lab. The incremental
   form would still cost seconds per state.
4. **The cheap policies are fast** (1–54 ms) **but unsafe.** They raise through-node edges, own-row intersections or
   unrelated overlap on some graphs.
5. **Readability cost not measured.** With orientation, a node's IN and OUT sides differ from node to node, and the
   reader would rely on arrowheads alone. This cost is unmeasured, and a geometry gain does not prove usability.

## What is worth a follow-up (post-hoc, needs its own pre-registration)

The sensitivity run (`raw/orient-sensitivity-refined.json`, **post-hoc, not used for the verdict**) shows one targeted
effect: **member-row side selection on class-heavy graphs, combined with refined routing.**

| graph | refined through-node | crossings | own-row intersections |
|---|---|---|---|
| typeorm-entity-manager | −25 % | −14.5 % | −93 % |
| anchor | −25 % | −43 % | −100 % |
| excalidraw-scene | −9.7 % | −3.7 % | −91 % |
| query | −4.4 % | −4.0 % | −37 % |
| typeorm-select-qb | **+6 %** | −15.6 % | −72 % |

**Where it fails:**
- the fixture (through-node +23.5 %);
- demo-d2 (unrelated overlap +52 %);
- hono (crossings +2.4 %);
- datefns (through-node +8 % for O1m).

**Diagnosis.** A member row whose partners lie mostly on the left leaves on the left. This removes the "wrap back
over the card" stubs that own-row intersections count, and that C3C's two-column experiment ran into. The per-node
(card / group) part of orientation adds little and causes most of the side effects.

**A future phase could test, with a fresh pre-registration and holdout:**
- **Rule:** member-row side by partner direction (O1m restricted to rows, no card / group switches), with a
  stronger hysteresis.
- **Guard:** a cheap per-state check on own-row intersections and through-node edges; else O0.
- **Visual test:** whether readers follow in/out when a class's rows leave on both sides.

## If integration is pursued later

**Contract position:**
- orientation is decided after layout and before routing;
- it is stored with the layout state (the LayoutProfile lifecycle);
- it is never recomputed on zoom, pan, focus, Inspector resize or Semantic Zoom level changes;
- the C3C routing contract applies to the chosen anchors.

**Shared code.** One `orientationFor(state)` in `src/shared`, consumed by:
- React Flow: handle ids per side, plus the extra handles;
- WebGL: `handleAnchor`;
- the export (React Flow DOM).

**New handles.** Free cards and groups need control handles on all four sides (for example `in-control-top`), and
member rows a right-side in and a left-side out.

**Stability**
- Hysteresis (already in the model) limits flips when relations are added.
- Expand / collapse returns to the same orientation because the decision is deterministic per state.
- Same-card brackets and dataflow-only ports stay on the P18-B policy.

**Size:** one phase across both renderers plus tests (handle parity, anchor tests, E2E expectations).
