# P18-D — current label and badge implementation (audit, base #97 `7926e64`)

**Sources:**
- React Flow: `CanvasPane.tsx` (`toReactFlowEdges`, `DataflowEdge`, `ControlEdge`), `AggregateEdge.tsx`
  (`AggregateBadge`, `declutterBadges`, `AggregateBadgeScale`), `routedEdge.ts`;
- WebGL: `scene.ts` (`rebuildEdges`, `rebuildLabels`, `declutter`), `model.ts` (`paintAggregateBadge`,
  `paintEdgeLabel`, `badgeParts`);
- shared: `edgeAggregation.ts`, `edgeRoute.ts`.

## What is shown

| case | React Flow | WebGL | text |
|---|---|---|---|
| Single relation, control (calls, constructs, references, updates) | line only; kind by colour / arrow (`label: undefined`: "keep non-dataflow labels hidden to prevent clutter") | same | — |
| Single relation, dataflow | line (dashed, blue); **label only when focused** (`highlightedEdgeId` member) or touching a selected node (`showDataflowLabel`) | same | the analyzer's label (e.g. argument / parameter) |
| Same-kind relations sharing an edge | one edge plus an **aggregate badge**; the count is distinct relation ids, not runtime calls | same (painted badge) | `<kind> ×<n>`, plus `<focused label> · ` and ` · <k> in focus` while Focus is on |
| Mixed kinds between the same pair | **no mixed badge**: one edge and badge per kind. Both sit at the same route midpoint, so the dataflow badge was lifted 26 px (`AGGREGATE_LABEL_OFFSET`) | same | one badge per kind |
| Aggregation key | kind, source, target, handles. Collapsed bridges (a collapsed file / folder at an end) aggregate regardless of label; elsewhere only equal labels share an edge | shared code | — |
| Selected / highlighted | badge `--selected`; dataflow label shows; colours stronger | same | — |
| Edge Focus / Multi-Focus | badge `--focusRelated` or `--focusContext`, plus focus text; context dataflow edges muted | same | — |
| Trace, Runtime Debug | Semantic Zoom suspended; the same label rules on the trace graph | same | — |

## Where it goes

- **Point:** the route function's label point.
  - bezier: the core curve at t = 0.5;
  - smooth-step: React Flow's centre, which is **not always on the drawn line**;
  - same-card bracket: its middle.
- **Refined routing (C3A–C3C), a defect.** Both renderers draw the refined route but keep the canonical point
  (`useRoutedPath` returns `canonical.labelX/Y`, and so does the WebGL `geo`). After the swap a badge can sit **far
  from its line**. The lab measured up to 2,169 px (vite File, `raw/badges-main.json`: P0, R3q, `offPath`).
- **Scale differs between the renderers:**
  - React Flow badges keep a screen-size floor, `scale(max(1, 1/zoom))`;
  - WebGL badges are world-space (P17-F.1).

  Zoomed out, the same badge is larger in React Flow. **Not changed in P18-D.** It is recorded as a renderer
  difference.
- **Declutter** (both renderers, 150 ms after the view settles):
  - a badge that covers a group header, or a badge with more relations, is hidden;
  - React Flow keeps hidden badges in the Tab order and shows them while focused or selected;
  - WebGL hides them from drawing and hit testing.

## Click targets

- **The badge is the only clickable part of an edge:**
  - React Flow: a `<button>` that opens the aggregate in the Inspector;
  - WebGL: hit test type `badge`.
- The line itself takes no pointer events. Edge hit testing is P18-E.

## Export

- **WebGL JPG:** the scene snapshot. Its labels are those of the scene.
- **SVG** (and React Flow JPG): the React Flow DOM with every element rendered (`renderAllForExport`), at zoom 1,
  without badge scale.

## Measured problems (lab, `raw/badges-main.json`, P0 = current)

| graph / level | badges | node collisions | badge overlaps | hidden by declutter | off route (refined) |
|---|---|---|---|---|---|
| vite File | 588 | 112 | 204 | 162 | 152 (max 2,169 px) |
| vite Folder | 452 | 112 | 208 | 146 | 198 (max 1,627 px) |
| synthetic-650 Folder | 112 | 34 | 168 | 78 | 33 |
| query File | 64 | 22 | 45 | 28 | 26 |
| typeorm-em File | 57 | 10 | 4 | 8 | 30 (max 1,557 px) |
| excalidraw File | 47 | 11 | 8 | 8 | 21 |
| hono File | 26 | 9 | 4 | 5 | 12 |

**Symbol level** draws individual relations on these graphs, so it has no aggregates and no badges. Badges appear
where files or folders are collapsed (File / Folder levels, collapsed groups).
