# P18-E — audit of the existing interaction (before P18-E)

**Base:** P18-D follow-up, `feat/p18d-edge-labels` @ `be71774`. File and line references are to that tree.

## Renderers and geometry

**WebGL** (`webview-ui/src/webgl/scene.ts`)
- **Draw order.** The world draws nodes, then edges, then labels: `nodeLayer, pulseLayer, edgeLayer, labelLayer,
  flowMarkerLayer`. **Edges are drawn above cards.**
- **Routes.** Each drawn edge has a route in `this.routes`: P18-C1 canonical commands, or refined commands from the
  RouteRefiner. Its key holds every geometry input, and `path` is the tessellation.
- **Tessellation.** `tessellateEdge` (`edgeMeshes.ts`) turns M / L / Q / C into one strip. Its vertices are
  `x, y, nx, ny, along, side`, twice per centreline point (stride 12). **The centreline points are exactly the stroked
  line**: the mesh is built from them.
- **Bounds.** Per-route bounds are kept; there is no edge-level spatial index.
- **Transitions.** Routes use fixed "motion" subdivision during a transition, and the last frame rebuilds them exactly.

**React Flow** (compatibility renderer)
- Edges are SVG paths from the same route functions (`routedEdge.ts`); refined routes come from the shared refiner.
- `BaseEdge` renders an invisible 20 px **interaction path**, but CanvasPane.css sets `pointer-events: none` on edges
  and on that path. Lines take no events.

## What could be clicked or hovered before P18-E

| target | WebGL | React Flow |
|---|---|---|
| card, member row, group header | click, double-click, context menu, hover | same (DOM) |
| aggregate badge | click → Inspector "Aggregated relations"; hover style | same (`AggregateBadge` button) |
| edge line | **nothing** with the mouse. The keyboard layer has one control per edge that toggled a highlight only (`keyboardSelectedEdge`, a grey stroke); no Inspector | **nothing** |
| single relation (one member) | only through a node's Inspector relation list | same |

**Hit testing (WebGL `hitTest`).** Badges come first, then nodes from the top of the draw order: header, then member
rows, then the card body. Nothing for edges.

## Selection and Inspector

**Aggregate selection** (`App.tsx` `AggregateState`)
- Set by a badge click: it clears the node selection and the focused flow, and opens the Inspector.
- Kept only while the same graph, filter, root and trace mode hold.
- CanvasPane clears it when the drawn edge with that id disappears or changes members (a level change, a collapse, a
  search).

**Inspector `AggregatePanel`**
- Shows: kind × count, from / to (folder, file or node), and the member list, 20 per page with "Show more".
- Per member: source → target buttons and the label.
- An end button selects that node, **opens its declaration** (`openLocation`) and keeps the aggregate selected. For
  dataflow it also highlights the member as a Param Flow.

**Node Inspector relations**
- Lists a node's relations with a per-relation Edge Focus toggle (`onToggleFocusEdge`, P17-D.1).

**Keys and empty canvas**
- **Esc** clears the Edge Focus.
- An empty-canvas click clears the node selection, the aggregate, the focused flow and the Edge Focus.

## Focus

- **Focus mode.** The neighbourhood of a selected symbol.
- **Edge Focus** (P17-D.1, default on). A set of nodes, groups and relations, merged into `activeFocus`.
- **Classes and counts.** Edges get `cgFocus--related` / `--context`, and badges count "N in focus".
- **Explicit relations.** Relations focused one by one are drawn wider (`explicitEdgeIds`).
- **Pausing.** Trace, runtime debug, an explicit flow highlight and export pause Focus.

## The relation data model (what an edge knows)

`GraphEdge` (src/shared/protocol.ts) is `{ id, kind, source, target, label?, jsx? }`.
- **The id is `kind:source->target@@label@@hint`.** The analyzer **deduplicates** by it (`addEdge` in
  `analyze.ts`). Two calls `validate(input)` and `validate(output)` from `process` are **one** `calls` relation.
- **Dataflow** relations are per argument (`hint = arg#k`) with the label `param <- argument text`. Two calls with
  different argument text are two dataflow relations. Neither records where it happens.
- **No relation has a source range**, except JSX component uses: `jsx.sites[]` (file, 1-based line and column, props)
  per element.
- **Drawn edges (`DrawnEdge`)** are projections. A single drawn edge has one member. An aggregate (collapsed file or
  folder ends) has every member relation of one kind between the two drawn ends. The members are the original
  relations; their count is the badge count.

**Consequence.** Opening "where the relation happens" is possible today only for JSX uses. For every other kind the
data holds the two declarations, not the use site (RELATION-INSPECTOR-CONTRACT.md §4).

## Reusable pieces chosen for P18-E

| piece | reused for |
|---|---|
| the tessellated centreline | the hit-test geometry (no second geometry) |
| route keys | incremental index updates |
| `AggregateSelection` and `AggregatePanel` | the relation selection and the Inspector (single and aggregate) |
| `toggleFocusEdge` | Focus from the relation detail |
| the keyboard edge control | the same selection as a click |
| `openLocation` | declarations and recorded use sites |
