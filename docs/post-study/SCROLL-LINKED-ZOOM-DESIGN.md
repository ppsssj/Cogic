# Scroll-linked Progressive Semantic Zoom: code investigation and design (File <-> Symbol, WebGL, adaptive, D2)

Status: investigation + groundwork only. The renderer work is NOT started: it needs three structural changes that the work order asks to be reported first (section 6).
Groundwork in this branch: `src/shared/scrollZoom.ts` (progress, reveal curves, containment, hold and interaction rules), `enterZoom` in `semanticAdaptive.ts`, `src/test/scrollZoom.test.ts` (10 tests). No behaviour changes yet.

## 1. What the code does today (verified in code)
- **D2 shares one geometry.** Every layer is drawn on the Symbol layout (`fixedGeometry: "d2"`); the File layer is the same file boxes with their content left out. So a file box has the same size and place at both ends of the change, and a card is a child box inside it. Nothing has to be laid out again for a blend.
- **What makes the File look.** Group node data: `collapsed`, `summary` (`levelSummaries.file`), `centerLabel` (CanvasPane 3842/3846). `buildVNodes` turns that into a header box in the middle of the group (`centerLabelBox`); the name and counts are painted into the *header texture*; the body is a `Graphics` of the group's size. A group display is shadow + body + one header sprite (`buildNodeDisplay`).
- **Which data the scene has.** Only the *applied* layer's nodes and edges. CanvasPane derives everything from `semanticLod` (`displayGroups` -> `projectEdges` -> `toReactFlowEdges`); the File layer's closed look and its aggregated edges do not exist while Symbol is applied, and vice versa.
- **Edges.** File aggregates come from `projectEdges` on the File layer's collapsed sets and end on the unchanged group boxes; Symbol edges are the individual relations. Routes are cached per end geometry (`canonicalKey`), so alpha changes and a changed set reuse them. The scene already fades two sets against each other (`edgeRoles`, `ghostEdges`, `edgeFade`: leaving relations out in the first 45 %, arriving ones in over the last 55 %).
- **Transition engine.** `stepTransition(now)` computes `t` from the clock (`(now - start) / duration`); D2 layer changes use the Wipe (350 ms, a mask). `planNodes` gives entering nodes alpha 0 -> 1 at full size (no scale). Everything else (ghosts, edge phases, hit blocking during a transition: `if (this.trans) return null` in edge hit) hangs on that one clock.
- **Layer decision.** `nextAdaptiveLod` enters Symbol at `enterZoom` (= `mayEnter`: >= 1.12 x `switchZoom`, readable, under the cap) and leaves it at `leaveZoom`. **Measured: that gap is only a ratio of about 1.12 to 1.15** (`switchZoom` x 1.12), one or two wheel steps. It is a hysteresis gap, not a zone in which anything can be watched.
- **Holds.** `geometricLodHeld` (Alt / Ctrl zoom), `framingLodHeld`, `selectionLodHeld`, a pinned View mode (`mode !== "auto"`), suspension (export / trace / runtime). Under any of them the layer does not follow the zoom.
- **Export.** `exporting` disables transitions, name steps, growth and focus emphasis already; a blend must be behind the same gate (p = 0 / 1 by the applied layer).

## 2. The progress (done, pure, tested)
`scrollProgress(zoom, band, hold, applied)`: 0 at or below `band.start`, 1 at or above `band.end`, in between the smoothstep of the log-zoom position. A function of the zoom alone: the same zoom gives the same picture whatever came before and however long the camera rests; zooming out is the same function backwards; a hold gives 0 (File) or 1 (Symbol) at any zoom. The band starts where Symbol is left (`leaveZoom`) and, because the policy's own gap is too narrow, is widened to at least an octave (`MIN_BAND_RATIO = 2`, a parameter, not a tuned value). Example: 40 symbols, fit 0.3 -> band 0.25 .. 0.50 (about 5 to 7 wheel steps).

## 3. The picture in between (curves done, rendering not)
`reveal(p)`: card scale 0.35 -> 1 about the card's own centre (centre and layout box unchanged, so the card cannot leave its file box and nothing moves), card alpha from p = 0.05, the file's closed look out over p 0.1-0.6, its open look in over 0.4-0.9, aggregate edges out over p 0-0.45, individual edges in over 0.45-0.85 (never both strong). `nameVisibility(cardPx)`: the name and icon fade in only when the card is at least 18 px high on screen (Optical Sizing then applies as usual). At p = 0 and p = 1 the values are exactly the File and Symbol pictures (tested).

## 4. Edge options (the main technical decision)
| | Idea | Cost | Problem |
|---|---|---|---|
| **E1** | Symbol relations keep the anchors of the FINAL card boxes and fade in (alpha p-curve); aggregates fade out on the file boxes | routes built once per data change; per zoom value only alpha | while a card is small its relation ends up to half a card-width away from it; hidden mostly by the low alpha at that time |
| **E2** | re-anchor every Symbol relation to the growing card each frame | a route rebuild per zoom step over the edges in the band (the D2 layer change already costs about 20 rebuilds of 4-6 ms on 650 nodes) | exact, but the cost is paid on every wheel step |
| **E3** | no individual relations until p >= about 0.7 (cards grow first, relations hand over late) | as E1 | a visibly empty stretch; the aggregates are gone before the relations arrive |
Recommendation: **E1**, with the individual relations arriving late in the band (as `reveal`), E2 only if E1 is visibly wrong. Props labels and aggregate badges follow their edge set's alpha (a badge at alpha < 0.5 is not shown); the relation set itself is never changed.

## 5. Interaction contract (proposed; nothing changes in analysis)
- The picture in between is presentation only. Selection, Focus, Multi-Focus, Inspector, search and source jump work on analysis identities as today.
- A click in between goes to the nearer layer (`interactiveLayer`: Symbol from p = 0.5): cards and individual relations above it, the file and its aggregates below it. Hit targets that are not yet drawn at 50 % are not offered.
- Alt / Ctrl zoom, a pinned View, a framing and a selection hold show the held layer itself (p = 0 / 1), never an intermediate picture. Releasing a hold re-enters the zoom-driven progress (one step, possibly visible).
- Export, trace and runtime suspension: p by the applied layer (no blend).
- Focus Detail needs a shown card; in between it is not offered for a card under p = 0.5.

## 6. What the renderer work needs (why it is reported first)
1. **Layer decision, adaptive + D2 + Auto only.** Symbol must be applied at the START of the band (both ways, a small margin between enter and leave), so that its data is there while the picture is still the File's. That changes `nextAdaptiveLod` / `mayEnter` for this mode (a new parameter; `fixed`, `density` and every other adaptive mode untouched) and means the Symbol layer's thresholds for Inspector, Focus Detail and the layer indicator move down to the band start while the picture is still mostly File. (about 80 lines + tests)
2. **Both layers' representations at once, in CanvasPane.** While Symbol is applied and p < 1: each file group also carries its closed look (`summary`, `centerLabel`, a separate `closedLook` field, cheap: `levelSummaries` already exists) and the File layer's aggregated edge set is built (`projectEdges` with the File layer's collapsed sets -> `toReactFlowEdges`; pure, O(edges), memoised by the graph, not by the zoom). (about 80 lines)
3. **A blend layer in the scene.** Card displays scaled about their centre and alpha by p (no vnode geometry change, no per-frame layout); a second header sprite per file group for the closed look (texture from a synthesised vnode, cached like any header); the aggregate edge set drawn as ghost edges with `aggregateEdgeAlpha`, the individual set with `individualEdgeAlpha`; the hit rules of section 5; a re-render per zoom value only while the camera moves in the band, none at rest. (about 300 lines in `scene.ts` / `model.ts`)
Plus the link to Optical Sizing (name only when `nameVisibility` > 0) and React Flow (not in the first version).

Questions for the owner before 1 to 3 are written:
- Is a band of about an octave, with Symbol applied at its start, acceptable (the layer indicator and Inspector then say "Symbol" while the picture is still mostly File)?
- E1 for the relations (final anchors, fade), as recommended?
- The click rule (nearer layer, Symbol from 50 %) and "a hold shows the layer itself"?

## 7. Performance plan (for step 3)
No analysis and no layout per zoom; the only per-zoom work is updating a scale and an alpha per card, one header alpha per file, and the edge alphas (routes reused); the closed-look textures and the aggregate set are built once per data change; outside the band the existing path is used unchanged; at rest nothing is redrawn. Expected cost: the alpha update of the edge meshes (the existing transition does the same per frame) over the edges of the band; measure on the 650-node fixture before widening beyond the first experiment.
