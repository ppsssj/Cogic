# P18-E — edge interaction (design)

**Goal.** An edge is a thing to explore: what it connects, its kind and direction, where it happens, and, for an
aggregate, which relations it holds. That way not every label has to be on the canvas at all times (P18-D follow-up
C).

## 1. One relation selection for every way in

There is no new model.
- **The selection.** A selected relation is an `AggregateSelection` (`AggregateEdge.tsx`): the drawn edge id, kind,
  ends and **members** (the original relations). It is the same object a badge click produced before P18-E. A single
  relation is an `AggregateSelection` with one member.
- **The builder.** CanvasPane builds it once, in `edgeSelectionOf(id, overlapping)`, for:
  - a line click (WebGL `onEdgeClick`; React Flow `onEdgeClick` on its interaction path);
  - a badge click (`selectAggregateWithContext`);
  - the keyboard edge control (WebGL);
  - the Inspector's sibling or overlap buttons (`edgeSelectorRef`).
- **Context it adds:**
  - `siblings`: the other drawn edges between the same two ends, i.e. the other relation kinds;
  - `overlapping`: edges that were just as close under the pointer.
- **The identity is semantic.** It is the drawn edge id (`aggregate:[kind, ends…]` or the relation id) plus the
  member relation ids. It is never a screen position or an array index.

## 2. Hover

Hover is temporary and changes no selection or Focus.
- **WebGL.**
  - A soft outline (accent colour, 5 px, 38 % alpha) on the hovered route, above the edges and below the labels.
  - A one-line tooltip, `kind ×count · source → target`. A single dataflow relation shows its mapping instead of the
    kind. "+N more here" when ambiguous.
- **React Flow.** The hovered edge gets `cgEdgeHover` (a wider stroke) and the same tooltip is shown (`edgeHoverTip.ts`, shared).
- **Hidden badges.** The tooltip is how a badge hidden by the overview rule or by declutter is still read without
  zooming.
- **No animation**, delay or growth: the tooltip appears with the outline, follows the pointer and hides on leave,
  pan or drag.

## 3. Click and the Inspector

- **A click** selects the relation and opens the Inspector on its relation detail (RELATION-INSPECTOR-CONTRACT.md).
  The selected edge is drawn wider; its kind, colour and dash are kept.
- **A badge click** behaves as before, now with the same context.

## 4. State transitions

| from → event | result |
|---|---|
| node selected → edge click | edge selected; node selection cleared (as a badge click did) |
| edge selected → node click | node selected; edge selection cleared (`replaceSelectedNodes`, as before) |
| edge selected → click on the same or another edge | that edge selected |
| edge selected → empty canvas click | cleared, with the node selection and the Edge Focus (as before) |
| edge selected → **Esc** | **the edge selection is cleared first**; the next Esc clears the Focus (before P18-E Esc only cleared the Focus) |
| Multi-Focus active → edge click | the relation is selected; **the Focus is unchanged**. The detail offers per-relation Focus toggles (`toggleFocusEdge`) |
| Semantic level change, collapse / expand | the same relation set still drawn as one edge (another id) → the selection moves to it; otherwise it is cleared. So the Inspector never shows a relation the canvas does not draw. |
| graph grows without a new analysis (an expand merge) | kept when every member relation still exists (App rebinds it to the new graph), then the rule above |
| **Generate** / a new active analysis | **cleared**, like the node selection. App clears every selection when a new analysis result arrives (existing contract, not changed by P18-E). |
| filter or root change, trace mode | cleared (the existing context rule) |
| renderer fallback / recovery | kept: the selection lives in App, not in a renderer, and is redrawn by the new one |

## 5. Focus integration

**Click and Focus are different actions, as before.**
- A click selects a relation and shows it.
- Focus restricts what is drawn.

**From the relation detail**, each member has the same Focus toggle as the node Inspector's relation list (P17-D.1
semantics: the relation and its two ends).

**Hover never changes Focus.** The outline is drawn on top of the Focus styling and removed on leave.

## 6. Semantic levels and renderers

- **The selection is the drawn edge of the current level.**
  - Folder: folder ↔ folder aggregates.
  - File: file ↔ file aggregates.
  - Symbol and Detail: single relations or member-row relations.
- **On a level change** the rule of §4 applies.
- **Badge counts and Inspector counts** come from the same `members` array: the count shown is `members.length` in
  both.

| feature | WebGL | React Flow |
|---|---|---|
| hover outline | yes (overlay) | stroke widens (CSS) |
| tooltip | yes | yes (same module) |
| ambiguity reporting ("+N more", "Also under the pointer") | yes | **no**: SVG gives the top-most path only |
| click → relation detail | yes | yes |
| keyboard (edge control → detail) | yes | **no** (the React Flow keyboard path was not changed) |
| hit geometry | the tessellated centreline, 6 px | the SVG interaction path, 12 px (`isPointInStroke`), from pane and expanded-group events only |
| a node under an elevated edge | node wins | node wins (the paths take no pointer events) |

## 7. What P19 and P20 can reuse

| piece | reuse |
|---|---|
| `edgeHitIndex.ts` | renderer-free, any polyline set |
| `edgeSelectionOf` / `AggregateSelection` with siblings | a relation detail from any list |
| the relation detail panel | P19 Architecture Health could list the relations behind a fan-in or an SCC edge; P20 Graph Debugger could show the relations of a step. Neither is built here. |
