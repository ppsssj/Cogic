# 03 — Routing problem inventory (v0.1.0)

**Measured** with `docs/p18/tools/edge-metrics.mjs`, on the installed release in an isolated profile, from
`__cogicWebglDebug.geometry()`. Edge routes are sampled at 9–49 points in screen space; the graph is fitted to the
canvas.

**Raw data:** `raw/edge-metrics-{fixture,demo,hono}.json`. **Screenshots:** `screenshots/routing/`, `screenshots/anchor/`.

## Measurements

| graph (level) | edges | through unrelated card | over another member row | through a group header | edge–edge crossings | largest shared end point | badges over card / row |
|---|---|---|---|---|---|---|---|
| fixture `shapes.ts` D2 (Symbol) | 29 | 3 | 10 | 0 | 98 | 6 ends | 0 / 0 |
| fixture (File) | 11 | 0 | 0 | 0 | 10 | 4 | 0 / 0 |
| demo `checkout.ts` D1 (Symbol) | 30 | 3 | 3 | 3 | 98 | 11 | 0 / 0 (1 hidden as covered) |
| demo (File / Folder) | 17 | 0 | 0 | 5 / 8 | 47 / 34 | 11 | 0 / 0 (3 hidden) |
| Hono `context.ts` D2 (Symbol) | 196 | **75 (38 %)** | 25 | 4 | **2,724** | **27** | 6 / 1 |
| Hono (File = Folder here) | 34 | 0 | 0 | 13 | 132 | 8 | 0 / 0 (6 hidden) |

**Metric definitions:**
- "Through" means a sampled segment enters the card or row rectangle shrunk by 2 px.
- A crossing is a proper intersection between two sampled routes.
- Shared end point means at least 3 edge ends at the same pixel.

**Limits of these numbers:**
- Sampling can miss very short grazes.
- The counts are per graph and camera fit, so they are a baseline for P18 rather than absolute quality numbers.

## Inventory

| # | problem | evidence | class |
|---|---|---|---|
| R-1 | Member-row ends lie on the class card border (outgoing) or in its gutter (incoming), so member relations read as class relations | 02; `rowgeom-circle*.json` | CONFIRMED_DEFECT |
| R-2 | Same-class member → member edges leave the right border, loop over the card and cross other rows | fixture 10 rows crossed; screenshot `webgl-member-edges-at-card-border.png` | CONFIRMED_DEFECT |
| R-3 | Edges pass through unrelated cards: no obstacle avoidance; a Bezier between two handles | Hono 75 / 196 at Symbol | CONFIRMED_LIMITATION (design of v0.1.0) |
| R-4 | Edges cross group headers | demo up to 8, Hono 13 at File / Folder | CONFIRMED_LIMITATION |
| R-5 | Anchor congestion: every class-own relation, collapsed-group relation and module relation leaves from one point; no port allocation | largest bundle 27 (Hono), 11 (demo) | CONFIRMED_LIMITATION |
| R-6 | Many edge crossings and overlaps; parallel control edges are stacked, and only dataflow gets lanes | 2,724 crossings on 196 edges (Hono) | DESIGN_TRADEOFF (Bezier, no layout-aware routing) |
| R-7 | Bidirectional and parallel relations: control edges A→B and B→A use mirrored Beziers between the same two sides; lanes exist only for dataflow per (source, target) pair | `toReactFlowEdges` lane code; `edges.ts` | CONFIRMED_LIMITATION (by code; not counted) |
| R-8 | Labels: plain dataflow labels at the path midpoint, never moved; they can sit on member rows (`prefix <- "r="` over `#hidden()` in the fixture) | screenshot; G.2a check 46 (badges 100 % over a row) | CONFIRMED_LIMITATION |
| R-9 | Badges: declutter hides a badge over a group header or a larger badge, so that information is hidden, not moved; card bodies and rows are not obstacles | Hono 6 over cards, 1 over a row, 6 hidden | CONFIRMED_LIMITATION |
| R-10 | Two geometry systems: WebGL routes for the screen and WebGL JPG; React Flow DOM paths for SVG (both renderers) and React Flow JPG. The dataflow lane shift differs (React Flow shifts y even on top / bottom handles; WebGL fixed this in G.1a) | code (`edges.ts:26–31` vs `CanvasPane.tsx:1118–1121`) | UNCONFIRMED visually (code-level difference; not reproduced on screen in P18-A) |
| R-11 | Badge size: React Flow keeps a constant screen size, WebGL scales with the world | P17 Known Limitation; `labelWorldScale` | CONFIRMED_LIMITATION |
| R-12 | No edge hover or click in WebGL (keyboard only); React Flow registers no edge handlers; a single relation is opened from the Inspector or an aggregate badge | `scene.ts` `Hit` type; no `onEdgeClick` | CONFIRMED_LIMITATION |
| R-13 | Member → own-class relations are not drawn (self-loop exclusion) | 02 B1 | CONFIRMED_DEFECT |
| R-14 | External duplicates of analyzed declarations (Depth ≥ 2) draw a second card ("Circle (shapes.ts)") and pull the end away from the real row | 02 A3 | CONFIRMED_DEFECT |
| R-15 | Getter / setter / static field code is drawn from the file header | 02 A2 | CONFIRMED_LIMITATION (contract gap) |
| R-16 | Constructor and field initializer code is drawn from the class header | 02 A1 | DESIGN_TRADEOFF (contract C1) |
| R-17 | Every transition frame re-anchors and re-tessellates all edges | 04 | CONFIRMED_LIMITATION (performance) |

## Interaction (code review; manual checks in P17)

**Inspector:**
- lists relations per node: calls, arguments, Param Flow;
- each row can focus one relation (`highlightedEdgeId` → `explicitEdgeIds`) and jump to the other end.

**Aggregate badge:**
- a click opens the members (`AggregatePanel`);
- a member keeps its real source and target.

**Trace, Runtime Debug and Param Flow:**
- they highlight relations by ID (`highlightedEdgeId`) and pause Semantic Zoom and focus;
- they do not need geometry beyond the edge ID, so a new router can keep them if IDs stay stable.

**Missing:**
- hover on an edge;
- selecting an individual relation from the canvas;
- a relation's source and target ends highlighted on hover.
