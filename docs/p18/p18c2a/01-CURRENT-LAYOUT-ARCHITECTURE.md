# 01 — Current layout (P18-C1 = v0.1.0 layout), traced in the code

`src/shared/canvasLayout.ts` (P17-E / P17-G.1b), used by both renderers.

## Pipeline

```text
graph (after filter, P18-B display graph) + collapsed files / folders (user ∪ level) + layout profile (aspect)
  → computeCanvasLayout()
      file groups: cards = top-level code nodes of the file (class members are rows inside their card)
        layoutChildrenAdaptive(children, graph, sizeOf, target aspect)
          - only "structural" relations BETWEEN TOP-LEVEL CARDS OF THE SAME FILE (kind ≠ dataflow)
          - longest-path levels → columns (left to right); in a column: source line order
          - columns split at a common height cap chosen by the aspect target (k = 1..6)
          - no such relation: grid in source order, column count by aspect
      folder groups (deepest first): items = direct file groups SORTED BY PATH, then sub-folders SORTED BY PATH
        row-major packing; row width = chooseRowWidth(items, gaps, folder aspect target)
      top level: top folders SORTED BY PATH, row-major packing, row width by the profile aspect
  → canvasLayoutBoxes(): absolute boxes (folder → file → card), class card height from CLASS_ROWS
```

**Constants** (`CANVAS_LAYOUT`, `graphSizeSpec`):

| constant | value |
|---|---|
| card column | 340 |
| class width | 260 |
| plain card height | 96 |
| member row | 56.5 px, pitch 64.5 |
| gaps (local / top) | 170×180 / 220×220 |
| group header | 96 |

## Behaviour by aspect

| aspect | behaviour |
|---|---|
| **Hierarchy** | always the real folder / file / class ownership (`getFolderPathChain`, `parentId`). Member rows are fixed in declaration order. |
| **Root and Depth** | change the graph (more files and folders). Packing is order-preserving, so earlier items keep their place unless something before them grows (P17-G.1b). |
| **Folder / File / Symbol / Detail** | each level is the same function with other collapsed sets (`levelGroupState`). Symbol and Detail have the same boxes. |
| **Auto** | picks a level by zoom; the layout per level is the same as when that level is pinned |
| **Expand / collapse** | one group changes size; only what follows it in its row and the rows below move (inside its ancestors) |
| **Multi-Focus / Edge Focus** | never change the layout: style only |
| **Canvas aspect** | `LayoutProfile.aspect` is fixed per session; Re-layout takes a new profile |
| **Camera anchor** | P17-E keeps the selection or the point under the cursor in place across a layout change |
| **Determinism** | a pure function of (graph, collapsed sets, profile). Verified again here: the lab's identity order reproduces it box for box on every graph and level. |

## Use of relations today

| level | relations used | ignored |
|---|---|---|
| cards in a file | non-dataflow relations between top-level cards of that file | **member relations** (most relations: a method row's relations are not seen); dataflow; anything outside the file |
| file groups in a folder | **none** (alphabetical) | everything |
| sub-folders, top folders | **none** (alphabetical) | everything |

## Why edges get long and cross (root causes)

1. **Group order ignores relations.** Files that call each other can sit at opposite ends of a folder, and folders that
   depend on each other at opposite ends of the canvas. Alphabetical order is stable, but it says nothing about
   relations.
2. **Hub files and folders end up wherever their name puts them.** A central hub such as `app/checkout.ts`
   (CheckoutService) or Hono's `context.ts` can be at a corner, so all its relations cross the canvas.
3. **Card order inside a file sees only a fraction of the relations.** Member relations (rows) do not count, and they
   dominate: 30 of 42 drawn relations in the demo start at member rows (P18-B).
4. **Row-major packing.** Neighbours in the order can land in different rows (wrap), and the row width is chosen for
   aspect and area, not for relations.
5. **Routing is not obstacle-aware** (P18-C3). A long relation always crosses what lies between its ends.

## Measurement definitions fixed for C2A (and the 47 vs 98 question)

The two Hono numbers use different definitions, so neither is wrong:

| report | metric | definition |
|---|---|---|
| **P18-B "Hono 47"** | `edge-metrics.mjs` *cardCrossings* | edges whose screen-sampled route enters an unrelated **code card** (cards only; own end cards excluded; 2 px inset; screen space at fit zoom) |
| **P18-C1 "98"** | `geometryMetrics` *intersectingEdges* | edges whose world-space route (flattened every 8 px) enters any **obstacle**: code cards, **member rows** and **group headers**. Own end cards and their rows are excluded; 2 px inset. |

C1 counts more obstacle kinds, rows and headers, and so finds more.

**C2A uses only the C1 definition** (`measureGeometry`), in world space, on headless layouts:
- **Why headless:** layout candidates are not in the product. The same pipeline runs for every candidate, and baseline =
  the product layout (identity check 0 differences).
- **Absolute values differ from the live P18-C1 figures.** Fixture Symbol: 322 headless vs 159 live crossings. Two
  reasons:
  1. The live session's layout profile aspect is the panel's aspect at first draw; the lab uses 1.6 for every graph.
  2. Headless anchors use the size spec (plain cards 96 px high; header boxes estimated) where the live view uses the
     drawn CSS.
- **Comparisons are only made inside the lab,** under one definition. The live numbers are not reproduced and are not
  mixed in.
