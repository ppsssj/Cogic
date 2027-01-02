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

## 8. First implementation (experiment, Draft #137): what was built and what was seen
Scope: adaptive + D2 + Auto + WebGL, File <-> Symbol only. Folder <-> File, Symbol <-> Detail, React Flow: unchanged.
- **Progress**: `scrollProgress` on the log zoom, band `[leaveZoom(symbol), max(enterZoom, 2 x start)]` (`MIN_BAND_RATIO = 2`, experiment value). The band is computed from the graph's totals and the layouts' fits only (never the pan), cached, read by the scene as the camera moves.
- **Layer state**: the decision machine applies Symbol from the band start (3 % gap back); the View control says `Auto - File -> Symbol 35%` while the picture is in between (`status.blend`, steps of 5 %). Holds (pinned View, Alt / Ctrl zoom, framing, selection lock) give p = 1.
- **Data for both pictures** (CanvasPane): `closedLook` (summary) on each file, the File layer's aggregate relations projected once per graph / focus (`blendEdges`), handed to the scene only while in between (tagged `aggregate`; the Symbol relations `individual`). No layout, no analysis.
- **Scene**: cards drawn scaled about their own centre and faded (sprite level, vnode geometry untouched, so anchors and routes are reused); a card under 18 px high on screen is a mark (its shape) until it can be read; each file's closed look (centred name + summary, closed body) under the open look, crossfaded; relations: aggregates out over p 0-0.45, individual in over 0.45-0.85 (E1: final anchors, alpha only). Nothing is drawn while exporting (the export suspends Semantic Zoom).
- **Pointer** (`cardReachable`, `relationReachable`): a card answers only when Symbol is the nearer layer (p >= 0.5), drawn at least half strongly and >= 14 px high on screen; otherwise the file's body selects the file; the open header answers from openAlpha >= 0.5; badges and relations answer from alpha >= 0.5.
- **Seen in one host run** (compare project, 11 files, WebGL): zoom 0.22 `Folder`, 0.29 `File -> Symbol 15%` (files with centred name and summary, cards only as faint marks), 0.39 `File -> Symbol 70%` (cards grown inside their files, relations individual), 0.51 `Symbol`, up to 2.2 without a fallback; Fit Graph afterwards returns to Folder.
- **Two bugs found that run** (both fixed): a file's closed-look sprite kept a texture of a retired atlas outside the blend and on leaving (ghost) groups, which made the scene fall back to React Flow at zoom >= 0.9 and on Fit Graph.
- **Known limits of this first version**: the mark to full-card switch of a card is a pop at about 23 px (no crossfade of the name); the closed body style and the open body style are crossfaded, not morphed; the folder groups are not blended; the aggregates are not selectable before the individual ones arrive (p < 0.45 they are, as pointer targets); props labels wait until p = 0.9; Focus Detail is not adapted to the in-between picture; hold entry at p < 1 (Alt / Ctrl zoom, framing, selection) jumps to the Symbol layer in one frame (reported, not smoothed); the band is the same octave for every graph; performance on large graphs is not measured (every zoom step in the band re-applies relation alphas, routes are reused).

## 9. Why the first experiment was hardly felt, and the tuning panel (live parameters)
Measured in code and in the compare project (11 files, Symbol layout, plain card drawn 68 px high):
- **Wheel:** `onWheel` zooms by `2 ^ (-deltaY x 0.002)`. An ordinary mouse notch (deltaY 100) is x1.149; the harness step (deltaY 200) x1.32. A band of ratio 1.5 / 2 / 3 / 4 is 2.9 / 5.0 / 7.9 / 10.0 notches. The policy's own hysteresis gap (1.12 to 1.15) was one notch.
- **Where the first band sat:** 0.251 to 0.501 = cards 17 px to 34 px high. Most of the band was spent on cards too small to read; the old BEFORE picture already shows readable (label-scaled) names at zoom 0.29 (card about 20 px), so the new picture showed LESS than before at the same zoom until the end of the band. The name timing (18 px over 10) was the main reason the change did not feel like an improvement. The default name timing is now 12 px over 8 (what label scaling can make readable), fading in as a second texture layer over the mark.
- **Tuning panel** (`ScrollTuningPanel`, shown only in this mode, collapsed by default, values kept in localStorage; the scene and the band read them every frame, so no rebuild and no reopened window): band width 1.5 / 2 / 3 / 4; start and end zoom multipliers on their own; three ways to place the band (`policy`: the policy's leave zoom x width; `cardpx`: the on-screen height of a typical drawn card at 0 % and at 100 %; `density`: multiples of the policy's minimum Symbol cell area, its own crowding measure); the share of the progress over which cards grow (from / to); the name (from card px, fade over px, fade or switch). The panel reads out the band, the card size at its two ends and the wheel notches to cross it.
- Not used yet: `measuredRoom` (the room plain cards have for an enlarged name). It would move the name threshold per graph (a graph whose names cannot be enlarged needs bigger cards before a name can be read); `density` mode covers the policy's crowding measure, not the visible count. Both are open for the next round once a setting feels right.

## 10. Regional (interest-aware) reveal: design, reuse, limits, evaluation plan

Why: in the V6 lab (real exported D2 data) revealing the file the user heads for first needed far fewer zoom steps than the global threshold, most clearly on large projects. The goal is access to the wanted code with few operations while the surrounding structure stays readable, not only a smoother layer change.

### 10.1 Split of roles
- Global policy (unchanged, `semanticAdaptive.ts` + `scrollZoom.ts` band): how much detail there is and where the band of zoom is.
- Regional policy (new, `src/shared/regionalZoom.ts`, pure, tested): which file starts its part of the band earlier or later. Factor on the band start per file: interest earlier by up to `earlier` (0.15), the rest later by up to `later` (0.35).
- Picture (`#137` blend, reused): how the reveal looks (card growth, name timing, relation crossfade), now evaluated per file.

### 10.2 Cues (nothing here changes selection or Focus; all are read only)
1. Explicit: files of selected / Focus / Multi-Focus nodes and of the selected relation's two ends: full interest, confidence 1.
2. Anchor of the last zoom-in gesture (world point under the pointer when the gesture began: 400 ms gap or 30 px move starts a new gesture; zoom-out, pan, hover do not move it; an explicit subject replaces it). Confidence 0.85 inside a file, 0.7 in a gap (a gap favours no single file).
3. Footprint of the file's box on screen, counted only while its cards are near readable (`readPx`). Pan-invariant.
- Density gate: the effect grows with the number of files near the interest (0 up to 3 files, full from 9), not with the node count of the whole graph. Few files behave as the global picture. No cue -> global.

### 10.3 Reuse
- Reused unchanged: `scrollProgress`, `reveal`, `relationAlpha`, `cardReachable`, the closed/open look of the file group, edge sets `aggregate|individual` from `projectEdges`, visibilityOverride path, hold rules (pinned View, Alt/Ctrl, framing).
- Changed in the scene: one progress per file (`fileP`) instead of one global; `blendP` = most advanced file (View control), `blendMin` = least advanced (blend is over at 1). A relation alpha follows the less advanced of its two files, so a relation between an open and a closed file keeps its aggregate (no relation is dropped). Hit tests use the card's own file.
- Selection lock: with a regional policy the selection hold keeps only the selected files open; others follow the progress.
- Symbol data is prepared from the earliest start any file may have.
- Not done: React Flow (compatibility renderer), Folder <-> File, Symbol <-> Detail, dolly compensation, collision constraints, V5 path inference (deferred).

### 10.4 Known limits
- Scene-side per-file progress is computed every frame (median-file density cached); cost not measured (NOT_RUN).
- Footprint uses a fixed card height 64 (the D2 drawn card); cards wider than that are not distinguished.
- The anchor is the wheel pointer position, not inferred intent; a first wheel event over a gap near several files opens neighbours together by design.
- Tuning panel exposes: regional on, interest, footprint, earlier, later, radius, readable px (localStorage, live).

### 10.5 Evaluation plan (recorded, NOT run)
Scenarios: S1 inner structure of one file; S2 find a target function/class; S3 calls and dependencies between files; S4 recover surrounding context after a detailed look; S5 compare inner structure of several files; S6 exploration in Multi-Focus.
Metrics: zoom at which the target information first appears; wheel events until the target is reachable; total navigation operations; visible nodes and files around; needless re-zoom in / out; frame time and memory.
Method: small, medium and large real graphs, identical start (project, depth, theme, window, camera), before = #136 Adaptive V2, after = regional. Automated measurements (counts, zoom values, frame time) are kept apart from user studies; task time and cognitive load are not claimed improved without real users.

## 11. Folder -> File regional reveal, and the progress readout

- Finding: at the Folder layer a folder that fills the pane showed no files (the layer is global; zoom 0.131 is below the File entry 0.27), and the tuning panel read "100%" because the File -> Symbol progress is 1 by definition outside the Symbol layer (readout bug, fixed: it now says "layer folder: File->Symbol not started" and names the layer; in Symbol it reads "most advanced file").
- `src/shared/folderReveal.ts` (pure, tested): a folder shows its files (drawn as closed file boxes, through the existing shown-group set `openFolders` of the visibility projection, no layout run) when its whole box covers >= 30% of the pane (10% if it is the subject: Focus / selection / the zoom-in anchor is inside it), with hysteresis (closes at 70% of the threshold), at most 3 folders and 150 files at once, and never when a file box would be < 12 px wide. Decided in the WebGL scene each frame (cheap), reported to the canvas; the user's own hides win; selection and Focus are never changed. Toggle `folders show files` in the tuning panel.
- The three steps do not compete: Folder -> File is a per-folder shown-group decision inside the Folder layer; File -> Symbol (section 10) is per-file progress inside the Symbol layer; the global layer thresholds are unchanged.
- Names: header names at the Folder / File layers are enlarged by the existing step but bounded by the header strip's height (a fixed layout box), so at low zoom they stay small even in a huge folder. Not changed here: a larger name needs either a taller header (layout) or an overlay into the folder body (possible collisions with the files). Open question for the owner.

## 12. Folder / File name readability (screen-space names)

Constraint kept: layout boxes, header size, node placement, edge anchors and aggregation are not changed.
- Pure rules in `src/shared/groupName.ts` (tested): a group gets a screen-space name when its own label would be under 85% of the wanted size (folder 13 px, file 12 px; tuning panel), kept until the own label reaches the wanted size (hysteresis), so the hand-over is at about the same size and a name never drops below the wanted size while it is shown. Folders are one px larger than files and win a collision; the loser keeps its own label.
- Drawing (`scene.ts`, `model.ts`): one sprite per group in the UI atlas (resolution follows the device, not the zoom, so it is sharp), at scale 1/zoom, snapped to whole screen pixels; reuses the group's own title style, `measureText`, `fitLabelText`/ellipsis. While it is shown the group's own label is left out of the group texture (texture key token `@nm@`), so one name is seen. Closed group: name (+ summary line when the box is tall enough, else omitted) centred on the visible part of its box, none when that part cannot hold it. Open group: name on the header's box style, its lower edge on the header's lower edge, growing upward outside the box: never over the files or symbols inside. Not enough width: ellipsis (at least 5 characters) or none.
- Pan: whether a name is shown depends on the whole box against the zoom (pan-invariant). Only the place of a closed group's name follows the visible part of its box, and a name whose header is out of view is not drawn (no sticky breadcrumb: it would cover content).
- Folder -> File regional reveal: a folder can only open when its files are hidden; at the Folder layer those files are not drawn nodes, so the count comes from the folder's own count (fixed after a live probe showed the first version picked the already-open root).
- Limits: WebGL only; a name whose header is above the view is not shown; a name is not drawn while a file is between File and Symbol (its own label stays); hover highlight is not mirrored on the screen-space name; React Flow unchanged.

## 13. Display state: one owner, data and drawing apart (approach B)

Why: a technical audit found that the global layer, the per-file progress, the texts, the relations and the scene rebuild were not driven by one consistent display state (duplicated file names in the File <-> Symbol change, an instant fully open Symbol when zooming out, aggregate relations that could leave early, progress not guarded when the cues change in a gesture). Approaches compared: A (order only), B (data readiness apart from drawn state), C (redesign); B chosen, A's fixes folded into it, C rejected as too broad for a Draft.

Split of responsibility (small pure modules, no single large one; each with tests in `src/test/displayStability.test.ts`):
- `levelAdoption.ts` DATA vs DRAWING for the layer: the scene draws by the layer of the data it has (React passes `dataLevel` with the nodes in the same commit; an effect declared before the data effect sets it). The controller's decision is recorded but adopted only when matching data arrives, so the scene never draws new data by another layer's rules (no Symbol picture of a File projection on the way in, no instant open Symbol on the way out). Not scroll-linked / no level given: adopted at once, as before.
- `fileProgress.ts` (`advanceProgress`): one frame of per-file progress. The target comes from the band and the regional cues; inside one zoom gesture the drawn progress does not go against the zoom (direction kept through pans), so a density change, a re-read footprint or a replaced projection cannot lower it. A new zoom-in gesture (anchor), an explicit subject, a tuning change, or a change of hold (pinned View, Alt/Ctrl zoom, selection lock) clears the state and the interest is judged again. Deterministic given the state; NOT reversible by zoom alone (the same zoom can show different progress after different paths): intended and stated here.
- `relationPolicy.ts`: DATA is prepared by zoom and band only (`aggregatesNeeded`: while any file, even a deferred one, can be in between; no feedback from the drawn progress, no 0.05-rounded maximum); DRAWING is per relation by the less advanced of its two files (`relationPresentation`); an end that is no file group does not hold it back. Never by a global maximum or mean.
- `scrollZoom.ts reveal`: closed name and open name never show together (`closedAlpha` is 0 before `openAlpha` starts); the boxes cross-fade on their own window (`bodyAlpha`); the two relation sets overlap a little instead of both being 0 in the middle.
- `groupName.ts screenNameAllowed`: no screen-space file name while a file is between the layers (the looks own the name then); folders always.
- Scene order: the display state is read again from the nodes about to be drawn after a rebuild (not from the previous nodes); per-file state survives a data change (only files that are gone are forgotten).
Unchanged: analysis, GraphPayload, layout, relation model, edge anchors, regional/folder/name rules, Optical Sizing, Foveated Focus, Visual Ducking.

Known limits: a held progress is released at once when the direction turns (a jump down possible); the scene is not unit-testable, so the invariants are tested on the pure pieces and a sequence model with delayed data (adoption + progress); the remaining check is the real window (see the verification note in STATE.md / the PR).

## 14. Big-file structure by its own size (candidate B of the V7 lab), applied

What: the drawn progress of a file is `max(band progress, structure progress)` (`src/shared/fileStructure.ts`, scene `updateBlend`). Structure progress = cap 0.4 x smooth((share - 10%) / (30% - 10%)) x smooth(card outline height vs 4 px), share = the file's whole box against the pane (pan-invariant, follows the window size). The cap keeps it faint (smaller, thinner cards, relations mostly aggregates); names / signatures keep the existing rule (`nameVisibility` by the card's on-screen px), so structure and readability are decided apart. The regional band rule, the progress guard per gesture, `relationPolicy` and `levelAdoption` are reused unchanged; no new transition engine.
- Data: `scrollLinkedLod` (pure, tested) prepares Symbol data from the band's earliest start OR while some file asks for structure (also from a Folder-level base). The canvas owns one `StructureState` (on-memory, favoured file) read by both the layer decision and the scene; one threshold (0.02) for memory and result, so an evaluation is idempotent at one zoom.
- Keeping it while zooming out: a zoom-out gesture that begins over a file that is already shown (progress > 0.05) favours it (start share x 0.5, full x 0.6); every file releases at 0.7 of where it started. Only a wheel gesture's start sets it (no hover / pan). A zoom-in gesture clears it; leaving the file or zooming out far enough returns to the File picture by itself.
- Tuning panel: structure on / cap / start share / full share / outline px. Defaults are the V7 candidate B values; no change was needed.
- Known cost / limits: Symbol data for the whole graph (333 cards in the medium project) is prepared as soon as a big file fills 10% of the pane (zoom 0.05-0.09 depending on the window); while it is, every folder is drawn open (the Symbol layer), so the Folder -> File regional selectivity is not in effect for that moment. Measured frame cost in the zoom-in range is higher (section "measured" of the PR). A very tall file (App.tsx 1756 x 13127) never fits the pane and gets no whole-file range. A small pane reaches the threshold very near the Fit zoom.

## 15. Mixed regional projection follow-up (in progress)

Status at `1747f92`; see section 16 for the later experiment.

`regionalGroupState` combines an existing Folder or File projection with requested open files and their folder paths. Explicit closures win; existing visibility overrides are preserved. Pure tests check mixed representatives and the existing edge partition. This helper is not connected to rendering: scene progress currently depends on visible file VNodes, and relation blending needs consistent mixed-level representatives. The all-folders-open behaviour and its performance cost therefore remain. Live comparison, transition and interaction verification are NOT_RUN.

## 16. Single mixed relationship projection (experiment)

- Scene progress now reads the prepared Symbol-layout file boxes, independent of projected VNodes. A changed set of files with positive progress is sent to CanvasPane; changes to the value within that set do not by themselves replace the projection.
- CanvasPane combines the policy's Folder/File base, existing folder reveal and explicit visibility with `regionalGroupState`, and uses the resulting collapsed sets for both node and `projectEdges` projection. The mixed picture passes one relation set, with no global File/Symbol crossfade. Relationship changes are therefore discrete. Existing file progress and structure retention still drive card presentation.
- Local limited comparison: `fe12262` versus this change, demo workspace, WebGL adaptive D2, maximized VS Code, same workspace and 12 wheel-in / 6 wheel-out inputs. At zoom 0.265: 44 display nodes in both, 81 versus 69 display edges. During the sweep node rebuilds increased by 22 versus 21, `setData` by 22 versus 19 and edge rebuilds by 78 versus 82. Observed draw CPU median 2.4 versus 2.4 ms, p95 8.5 versus 9.5 ms; animation-frame gap p95 16.8 versus 16.8 ms. One run per build; these are not evidence of a general performance improvement.
- Limitations: the demo is small and Fit chose File, so this comparison does not prove selective folder reveal or candidate B's large-file retention. Focus, Multi-Focus, pinned layers, Alt/Ctrl holds, Inspector selection, name duplication, full visual regression and large-project performance are NOT_RUN. Existing per-zoom data/node rebuilds remain observable; they were also present in the baseline. Draft remains subject to owner screen review.
