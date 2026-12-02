# 06 — P18 implementation plan (proposal for your review)

> **Updated in P18-B (your decisions):**
> - Q1 approved: keep C1, review a visual cue. P18-B report §5.
> - Q2 on hold for a contract review before FSE.
> - Q3 and Q4 approved and implemented in P18-B.
> - The phases are now:
>   1. B anchors (done);
>   2. **C1** shared geometry service, incremental geometry and tessellation cache;
>   3. **C2** relationship-aware layout (new);
>   4. **C3** obstacle-aware routing engine;
>   5. D labels and badges;
>   6. E interaction;
>   7. F performance;
>   8. G gate.
> - C1 invalidation includes obstacles in the route's corridor, group bounds, collapse state and projection changes.
> - Layout and routing effects are measured separately with a 2 × 2 design (current / new layout × current / new
>   routing, on the same graphs and relation sets).
> - Details: `docs/p18/p18b/REPORT.md` §7.


## Changes to the requested sequence, and why

The requested order was B anchors → C routing → D labels → E interaction → F performance → G gate.

The proposal **moves the geometry foundation (shared geometry service, incremental routing, tessellation cache) before
routing.** It becomes **P18-C1**, and the router becomes **P18-C2**. The reasons:
- 04 shows the per-frame cost is re-tessellating every edge (82 %), not path finding. Any obstacle-aware router would
  make transitions slower unless that is fixed first.
- Exports and React Flow draw a second, different geometry (R-10). A router built only into WebGL would make the
  divergence worse.

P18-F then becomes a tuning pass rather than a rescue.

**Semantic questions go first.** The analyzer and projection items (A2 getters, A3 external duplicates) need your
decision before P18-B. The Semantic Contract and GT are frozen (P14), so I will not change them without your approval.

## Decisions needed from you before P18-B

| # | question | options | recommendation |
|---|---|---|---|
| Q1 | Constructor and field-initializer relations (C1: owned by the class) | keep as is (drawn from the header) / add a visual "constructor" pseudo-row under the header | keep C1. Optionally label them in the header area ("constructor"), drawing only |
| Q2 | Getter / setter / static-field code drawn from the file header (contract gap) | leave / owner = class (like C1) / accessors as member nodes | needs a contract decision; out of P18 unless you approve an analyzer change |
| Q3 | `external:` duplicates of analyzed declarations at Depth ≥ 2 | leave / resolve to the analyzed node at merge (the projection maps `external:X` → `method:X` when both exist) | resolve in the **projection**: the analyzer payload stays unchanged, IDs are kept in members |
| Q4 | Member → own-class relations (static factory) excluded as self-loops | keep / draw them row → header (a short in-card edge) | draw them; their end points differ |

## Phases

### P18-B — Semantic anchor system

**Goal:**
- a member relation starts and ends visibly at its row;
- a class's own relations at its header;
- an aggregate at its group;
- ends spread by ports instead of sharing one point.

**Scope:**
- `edgeAnchors.ts`, which becomes the single anchor resolver for both renderers;
- `model.ts` `handleAnchor`;
- the CSS handles `.cgHandle--child`, moved to the row edge with an outward stub;
- `semanticProjection.ts`: Q3 and Q4 per your decision, plus an explicit `memberId` on drawn edges for the renderer;
- side choice by relative position (left or right);
- port allocation per side, ordered by the other end's position;
- same-class member → member edges routed beside the card.

**Prerequisite:** decisions Q1–Q4.

**Verification:**
- the anchor fixture (this audit) as an automated E2E check: every member end within 2 px of its row edge, never on
  the card border;
- class-own ends in the header band;
- WebGL and React Flow within 2 px of each other;
- Symbol, Detail, Auto, File and Folder, focus and multi-focus, and transitions sampled.

**Metrics:**
- "member end on card border" 22 → 0 (fixture);
- largest shared end point 27 → ≤ 3 (Hono);
- partition checks unchanged.

**Done when:** the fixture check passes in both renderers, and the user observation is not reproducible on the demo.

**Risks:** the handle CSS is probed by WebGL and drives React Flow, so the change touches both. Export snapshots will
differ. P17 transition anchors must be re-checked.

### P18-C1 — Geometry service, incremental routing, tessellation cache

**Goal:** one module computes each drawn edge's polyline and label positions from the layout boxes and anchors.

**Consumers:**
- WebGL tessellates the polylines;
- React Flow draws a custom edge whose `d` comes from the service;
- SVG export uses the same geometry.

**Incremental behaviour:**
- re-route only edges whose end boxes moved;
- tessellate once per route;
- in transitions, interpolate routes or re-route only changed edges, with polyline level of detail for zoomed-out
  views.

**Scope:**
- new `src/shared/edgeGeometry.ts`, plus a spatial index (R-tree / uniform grid) over card, row and header boxes;
- `scene.ts` `rebuildEdges`;
- `CanvasPane.tsx` edge types;
- `edgeMeshes.ts`.

**Verification:**
- WebGL, React Flow and SVG-export routes equal within 1 px (sampled);
- 650-node transition rebuild p95 68.5 → ≤ 10 ms per frame;
- pan p99 unchanged;
- no new allocations per pan frame.

**Risks:**
- the React Flow custom edge for every edge type (aggregate, dataflow lanes, markers);
- export fidelity (G.2b checks).

### P18-C2 — Edge routing engine (obstacle-aware)

**Goal:**
- no edge through an unrelated card, row or group header;
- fewer crossings;
- stable routes.

**Design:** the hybrid of 05:
- channels between layout groups (E);
- local orthogonal or polyline avoidance inside groups and around class cards (B-style, own implementation);
- Bezier smoothing of corners;
- lanes per channel for parallel and bidirectional edges.

A library prototype (libavoid-js, msagljs) is benchmarked offline first; adoption is decided on quality, time and
licence.

**Verification:**
- the `edge-metrics` tool on the fixture, demo, Hono and 650 nodes;
- cards crossed 75 → 0 (Hono Symbol);
- rows crossed → 0;
- headers crossed → 0;
- crossings reduced (target set after the prototype);
- transition rebuild within the C1 budget.

**Risks:** routing time at scale, oscillation between topologies in transitions, and layout gaps too small for lanes,
which may need a small `canvasLayout` spacing change. That last one is a layout change, so I will ask you first.

### P18-D — Label and badge placement

**Goal:**
- labels and badges never cover rows, cards or headers;
- they do not cover each other;
- they stay readable when zoomed;
- they do not block clicks on nodes.

**Design:**
- candidate positions along the route, with collision checks against the spatial index (greedy, then priority);
- leader lines when displaced;
- equal badge scaling policy in both renderers (R-11).

**Verification:**
- label and badge over card or row: 0;
- hidden-as-covered reported, and reduced;
- the hit test at the old overlap points reaches the row (G.2a check 46).

### P18-E — Edge interaction and UI

**Goal:**
- hover and click on a single edge (WebGL hit test on the route polylines via the spatial index; React Flow
  `onEdgeClick`);
- the selected relation's ends highlighted;
- source / target navigation;
- an edge panel in the Inspector (kind, members, arguments, Param Flow).

Keep the Trace, Runtime Debug and Param Flow links by relation ID.

**Verification:**
- real-input E2E: hover, click, keyboard;
- aggregate versus member selection;
- no change to node hit areas.

### P18-F — Performance tuning

Profile after C1 and C2 at 650 nodes and on Hono. Check memory over 20 round trips (the P17 method). Optionally move
routing to a worker if a frame is over budget. Re-examine the 650 ms pan stall separately; it is not edge work.

### P18-G — Integration and release gate

- full P17 regression matrix, plus the new anchor, routing, label and interaction checks;
- exports;
- both renderers, dark and light;
- installed-VSIX smoke;
- performance gates;
- README and media update for the FSE Tool Demo;
- release decision by you.

## Order and estimate

1. Q1–Q4 decisions.
2. B.
3. C1.
4. C2, starting with the prototype week.
5. D.
6. E.
7. F.
8. G.

B and C1 can partly overlap, since the anchor resolver is the service's first component.

Each phase ends with a Draft PR and its own verdict, as in P17.
