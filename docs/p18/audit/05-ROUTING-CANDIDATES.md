# 05 — Routing design candidates

## What the router must satisfy

From 02–04:
- **Anchors:** row-level anchors outside the class outline, and ports spread along a side.
- **Obstacles:** avoid cards, rows and group headers. Hono at Symbol has 196 edges, 38 % of them through cards.
- **Scale:** 1,266 drawn edges (650-node fixture) within a transition frame budget. Today one frame costs 68.5 ms; the
  target is ≤ 10 ms per transition frame and 0 ms while panning.
- **One geometry:** shared by WebGL, React Flow and the exports.
- **Stable routes during transitions:** no flicker, and a route stays similar when only its ends move.
- **Traceability:** every relation ID stays reachable, and aggregates keep their members.

## Candidates

Scores: ✔ good, ~ partial, ✘ poor.

| candidate | through-node | groups / class rows | row anchors | crossings | length / bends | scale (1k+ edges) | stability in transitions | partial update | WebGL | React Flow | export | complexity | dependency / licence |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **A. Improved Bezier** (ports, side choice by relative position, rows outside the card, same-class edges routed beside the card) | ✘ (still crosses cards) | ~ | ✔ | ~ | ✔ short | ✔ | ✔ | ✔ | ✔ | ✔ (custom edge) | ✔ | low | none |
| **B. Orthogonal, obstacle-aware** (libavoid-style: orthogonal visibility graph + A*, nudging) | ✔ | ✔ (nested obstacles) | ✔ (pins) | ~ (nudging separates) | ~ (bends) | ~ (incremental helps; needs measuring) | ~ (routes can jump between topologies) | ✔ (libavoid is incremental) | ✔ (polyline) | ✔ (custom edge with `d`) | ✔ | high, or adopt a library | libavoid / libavoid-js: **LGPL-2.1+** (dual licence, commercial option); WASM size and LGPL obligations in a VSIX need review |
| **C. Spline routing over a visibility graph** (MSAGL "spline routing" / bundling) | ✔ | ✔ (hierarchy) | ~ (ports supported) | ~ | ✔ smooth | ~ (designed for large graphs) | ~ | ~ | ✔ | ✔ | ✔ | high, or adopt a library | msagljs (`@msagl/core`, TypeScript): **MIT per its npm listing**, repository LICENSE not read |
| **D. Grid-based pathfinding** (A* on a grid with costs) | ✔ | ✔ | ✔ | ~ | ~ (staircases unless smoothed) | ✘ (grid size at Hono scale) | ✘ | ~ | ✔ | ✔ | ✔ | medium | none |
| **E. Channel and lane allocation** (route in the gaps between layout rows and columns, assign lanes per channel) | ✔ (within the layout's gaps) | ✔ (the layout is a grid of groups) | ✔ | ✔ (ordering) | ~ | ✔ (linear in segments) | ✔ (channels are stable while the layout is stable) | ✔ | ✔ | ✔ | ✔ | medium–high; needs layout cooperation (`canvasLayout` owns the gaps) | none |
| **F. Edge bundling** (hierarchical / force-directed) | ✘ by itself | ✔ (hierarchical) | ~ | ✔ visually | ✘ (detours) | ~ | ✘ (FDEB) | ✘ | ✔ | ~ | ~ | medium | none |
| **G. ELK layered / orthogonal** (layout + routing) | ✔ | ✔ | ✔ (ports) | ✔ | ✔ | ~ (WebWorker) | ✘ (owns the layout; conflicts with P17's canonical layout) | ✘ | ✔ | ✔ | ✔ | high (replaces the layout) | elkjs: ELK is **EPL-2.0**; its libavoid module stays LGPL |
| **H. Hybrid** (A ports and anchors + E channels between groups + B-style local avoidance inside a group, incremental, with a spatial index; Bezier only for short and unobstructed hops) | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (only changed edges; R-tree) | ✔ | ✔ | ✔ | ✔ | ✔ | high, but staged | none (own code) |

**Licence sources** (to confirm from the upstream LICENSE files before any adoption):
- the Eclipse ELK libavoid blog post (2022);
- adaptagrams.org / the draw.io vendor README for libavoid-js;
- the npm `msagl` listing.

## Notes

- **The layout already has a structure that routing can use.** Groups sit on grid rows, so the gaps between them form
  natural channels (`canvasLayout.ts`). The canonical layout is not something the router should replace, so G is ruled
  out as a whole.
- **Whatever the router, three foundations are prerequisites:**
  - one shared **geometry service**, so that React Flow and the exports draw the same polylines;
  - **incremental** re-routing;
  - **tessellation caching** (04 shows tessellation, not path finding, is the cost).
- **Traceability:** every candidate draws the same `DrawnEdge` set. Routing changes `d` only, never membership. Bundling
  (F) is the exception, because it visually merges relations, so it can be at most an optional view.
- **Future needs** (Architecture Health, Graph Debugger):
  - highlighting a set or a path of relations;
  - static and runtime-observed relations side by side.

  These need routes addressable by relation ID and stable across modes. H with a geometry service keyed by drawn-edge
  ID and member IDs supports that; per-mode recomputation (C, G) is harder to keep stable.

## Recommendation (to validate, not assumed)

**Pursue H in stages**, starting with what fixes the user-visible defects at the lowest risk:

1. **Anchors and ports** (A-level). This fixes R-1, R-2 and R-5 and the class-looking starts.
2. **Geometry service, incremental routing and tessellation caching.** This fixes R-10 and R-17, and it is the
   prerequisite for any obstacle-aware router.
3. **Obstacle-aware routing:** channel routing between groups (E), plus local avoidance inside groups and around class
   cards (B-style, own implementation).

**Gate the library question by a prototype:** run libavoid-js and msagljs offline on the same 650-node and Hono
geometry. If either meets the quality and time targets and its licence is acceptable for a VSIX, adopting it for step 3
can be decided then. Do not adopt one before that measurement.
