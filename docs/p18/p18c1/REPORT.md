# P18-C1 — Shared edge geometry & rendering performance foundation

**Setup:**
- Branch `feat/p18c1-shared-geometry` from #89 (`bc88d84`).
- Product commits `22e7193`, `393ac52`, `4099bf7`.
- Draft PR onto `feat/p18b-semantic-anchors`.

**Not changed:** analyzer, Semantic Contract, GT, Trace / Runtime Debug features, layout, version; no routing engine,
no external library, no telemetry.

**Not done:** merge, publish.

## Verdict: **GEOMETRY_PARTIAL**

**Achieved and measured:**
- **One canonical route** per relation (numeric commands): WebGL draws it, React Flow draws it, and the SVG export
  draws it.
  - Command structure: identical in 100 % of the edges compared.
  - Coordinates: at most 0.005 px at File / Folder and 1 px at Symbol, except one header anchor (2.5 px, explained
    in §5).
- **The P18-B regression is removed.** On 650 nodes, transition edge rebuild (v0.1.0 → C1, mean of two runs):

  | | v0.1.0 | C1 | change |
  |---|---|---|---|
  | p50 | 69.1 ms | 19.4 ms | −72 % |
  | p95 | 87.5 ms | 25.8 ms | −71 % |
  | p99 | 99.5 ms | 34.8 ms | −65 % |

  Long tasks fall from 40 to 5. Hono and the demo improve too (Hono p95 8.4 → 5.3 ms).
- **No change** to pan / zoom (p99 8.5–8.6 ms), anchors (0 member ends on the border, every state), relation counts or
  memory behaviour.

**Not achieved:**
- **The challenge target p95 ≤ 10 ms on 650 nodes** (it is 25.6–25.9 ms). It is met on Hono (5.3) and the demo (1.5).
  The criterion was not changed.

## 1. What changed

| part | change |
|---|---|
| **Canonical route** (`src/shared/edgeRoute.ts`) | `routeEdgeCommands` returns numeric M / L / Q / C commands. `bezierCommands` and `smoothStepCommands` are React Flow's `getBezierPath` / `getSmoothStepPath` ported to numbers: parity maximum difference 0 over 4,000 random cases on all 16 side pairs, plus reference outputs in the unit tests. React Flow and the SVG export draw `commandsToPath(cmds)`; WebGL tessellates the commands (no string built and parsed per edge and frame). P18-B ports, stubs, brackets and lanes unchanged. |
| **Tessellation** (`webgl/edgeMeshes.ts`) | flat typed buffers (no per-point objects or per-vertex arrays); shared index arrays. `exact` = the previous adaptive 0.2 px subdivision (identical vertices). `motion` = fixed subdivision (12 per cubic, 6 per quadratic) **only while a transition runs**: every command end point stays exact, and the vertex count stays constant. |
| **Mesh** | chunks are updated **in place** when every entry keeps its vertex and index counts (one buffer upload; indices and styles kept); otherwise rebuilt as before. |
| **Transition end** | the last frame keeps the motion routes (exact ends). 150 ms later the routes are refined to exact in batches of 160 edges per 16 ms tick while the view is at rest. **Export always draws exact routes.** |
| **Styles** | edge colours and dash patterns parsed once (bounded maps) instead of per edge and frame |
| **Instrumentation** | `stats.transitions.breakdown` (anchor, route, tessellate, mesh, other; routes built / reused; chunks in place / rebuilt), `refines / refineMs / refineMaxMs`; harness check 16 records both |
| **For C2 / C3** | `src/shared/geometryMetrics.ts` (length, bends, obstacle intersections, crossings, overlap, with a spatial grid); hooks `__cogicWebglDebug.routes()` (canonical commands) and `metrics()` |
| **Fix** | the debug snapshot's `analyzed` counts were display counts since P18-B (the duplicate resolution), so harness check 42 failed (exported JSON 17 nodes vs "analyzed" 14). Now they count the analyzer graph, with `resolvedDuplicates` separate. **A P18-B regression in diagnostics, found here; the export itself was correct.** |

Details: `GEOMETRY-ARCHITECTURE.md`, `CACHE-INVALIDATION-SPEC.md`.

## 2. Where a transition frame's time goes (measured in real frames)

At 650 nodes, accumulated over transition rebuilds (`PERFORMANCE-COMPARISON.md`):

| stage | µs per edge |
|---|---|
| tessellation | 7.0 (9.5 per rebuilt route) |
| other (styles, labels) | 2.3 |
| mesh (chunk writes and upload scheduling) | 2.1 |
| anchors | 1.3 |
| route | 0.8 |

**Not separable in this build:**
- **Port allocation** runs once per graph or state change in `toReactFlowEdges`, not per frame.
- **GPU upload execution** happens inside Pixi's render pass, which is not timed separately; the scheduling is in
  "mesh".
- **React Flow custom edge updates:** React Flow has no transitions; it renders on state changes only.

**GC:**
- Frames with a GC: 12–13 (v0.1.0) → 21–24 (C1).
- Long tasks containing a GC: 4–8 → **0**.
- Short per-edge typed arrays during transitions cause the extra GC frames (§6).

## 3. Transition candidates (requirement §7)

| candidate | result | decision |
|---|---|---|
| full tessellation every frame (baseline) | 53.7 ms / frame (bench); 66–74 ms rebuild p50 in VS Code | replaced |
| re-tessellate only changed edges | a level change moves almost every edge: 26 % route reuse in transitions (32,665 of 125,762) | kept: the route cache does it, but it is not enough alone |
| stable mesh topology | motion subdivision: constant vertex count; chunks updated in place 1,708 times vs 573 rebuilt | **implemented** |
| partial vertex buffer update | in-place rewrite of a chunk's shape buffer with one upload (no reallocation, no index rebuild); per-range uploads were not attempted | **implemented** (whole chunk) |
| path interpolation (lerp of from / to polylines) | 0.64 ms / frame (bench) but **ends are not re-anchored per frame**; correct only if every anchor moves linearly with one global `k`. True today for box lerps, not for ports or edges entering / exiting. | not chosen (exactness of the ends) |
| simplified geometry during transitions | motion tessellation: 3.3 ms / frame (bench), ends exact; a coarser curve only while moving | **implemented** |
| GPU interpolation / transformation | estimated near 0 CPU per frame; needs two position attributes with equal topology and a per-edge fallback (smooth-step topology changes), with the same end-exactness limits as interpolation | **not implemented**: designed as the next step (§7) |

**Exactness:** the ends are computed from the current boxes in every frame. Over the transitions sampled (24 per run,
§4), no member end left its row, no relation disappeared, and the final geometry is exact (refinement, export).

## 4. P18-B residual checks (requirement §8)

| item | result |
|---|---|
| **Folder level, live** | demo 17 and Hono 53 edges at Folder: canonical parity WebGL vs React Flow at most 0.005 px, structure identical. The fixture has one folder, so 0 edges. |
| **Exports (WebGL and React Flow, SVG / JPG / JSON)** | harness check 42 PASS on the final build (real files, dark theme, both renderers, state untouched; JSON = the analyzer graph). SVG = React Flow's DOM = `commandsToPath` of the canonical route (parity above). |
| **Class header and member anchor parity** | Symbol: at most 1 px (fixture, demo); class header anchors 0–1 px (integer handle placement) |
| **The 2.69 px residual** | now 2.5 px, on the module-dataflow anchor only (file header bottom centre: dx 2.5, dy −1). Cause: WebGL computes the file header's width from measured text, React Flow from the DOM. The header centre differs by half the width difference. All other ends are at most 1 px. |
| **Parallel / bidirectional dataflow lanes** | the canonical parity covers every dataflow edge (lanes included): same structure, at most 1 px |
| **External duplicate resolution, partition** | harness check 43 (650 nodes): partition and kind problems 0 at every level; drawn = 1,266 at Symbol / Detail; 10 round trips deterministic. Projection unchanged in C1. |
| **Same-class and member → own class** | anchors in every state: 0 member ends on the border; brackets drawn in both renderers (parity) |
| **Semantic Zoom, Edge Focus, Multi-Focus** | Symbol, Detail, Auto (wheel), File, Folder; **two-node Multi-Focus with a real click and Ctrl+click** on the fixture, demo and Hono: 0 member ends on the border (see the correction below); harness checks 1, 4, 44 PASS |
| **WebGL failure → React Flow → Retry** | harness checks 20, 21 PASS; check 43's fallback + retry sample: one renderer alive, meshes restored |
| **Trace and Runtime Debug** | check 30 (Trace) PASS on Hono; Runtime Debug PASS (breakpoint, Step Into `scale()`, Step Out, Continue, Semantic Zoom suspended and restored) |
| **Class collapse** | not a product feature; not added |

**Correction to P18-B.** The P18-B report says the anchors were verified "with two-node focus". **That focus was never
applied.** The tool clicked member rows without the webview frame's page offset, and the focus bar stayed empty in every
P18-B run.

- **Now:** fixed (the step fails unless the focus bar shows 2 nodes) and re-measured on **both** builds:

  | build | fixture | demo | Hono |
  |---|---|---|---|
  | P18-B | 0 on border | 0 on border | 0 on border |
  | C1 | 0 on border | 0 on border | 0 on border |

  The P18-B anchor result holds; it was not measured before.
- **The P18-B report and handoff are corrected** in this PR.

## 5. Quantitative summary (requirement §9)

| measure | result |
|---|---|
| edge rebuild p50 / p95 / p99 | the verdict above and `PERFORMANCE-COMPARISON.md` (three builds, four graphs, two runs on 650 nodes) |
| frame time, dropped frames | 650 nodes: frame p99 91.8–95.6 → 41.6 ms; frames > 100 ms 14 → 1–2; > 33 ms 39 → 49–52 (more frames, shorter) |
| route cache hit / miss | transitions: 32,665 / 93,097 (26 % reused) |
| tessellation / mesh reuse | chunks in place / rebuilt: 1,708 / 573 |
| edges updated per frame | ≈ all drawn edges during a level change (1,266 at 650 nodes) |
| GPU buffer upload | in-place uploads replace reallocations; the upload time itself is not separable (§2) |
| peak memory / after repeated transitions | §4 and the memory table: no sustained growth; one renderer alive |
| pan / zoom | p99 8.5–8.6 ms in all builds; the long pan frame (~650 ms, P17, not edge work) is unchanged |
| renderer geometry difference | structure 100 % identical; at most 0.005 px (File / Folder), 1 px (Symbol), 2.5 px (module-dataflow anchor) |
| export geometry | SVG = canonical commands; check 42 PASS |
| relations missing or duplicated | 0 (check 43 partition, check 42 counts, parity: 0 missing) |

## 6. Unmet targets and limitations

- **p95 ≤ 10 ms at 650 nodes: not met** (25.6–25.9 ms). Tessellation is still the largest stage (7 µs per edge per
  frame), followed by per-edge typed-array allocation (GC frames 21–24).
  - **Next step (proposed, not implemented):** GPU interpolation of persisting routes with a per-edge CPU fallback, or
    writing motion vertices straight into chunk buffers (no per-edge arrays).
- **Refinement at rest:**
  - after a transition, the exact refinement runs as ticks of at most 26–31 ms (650 nodes), 24 ms (Hono) and 5 ms
    (demo) while the view is still;
  - for about 150 ms plus the ticks, curves are drawn at the motion subdivision;
  - ends are exact throughout.
- **More frames over 33 ms** (39 → 49–52 at 650 nodes). There are fewer frames over 100 ms, so the frames are shorter
  and more numerous.
- **Module-dataflow anchor:** 2.5 px between renderers (header width from text measurement).
- **GPU upload time:** not separately measured.
- **Single machine** (GT 710); two runs per configuration on 650 nodes, one on Hono and the demo.

## 7. P18-C2 prerequisites (and C1 follow-up)

**For C2 (relationship-aware layout):**
- **Metrics:** `geometryMetrics.ts` and `__cogicWebglDebug.metrics()` give length, bends, node intersections, crossings
  and overlap in world space. Baselines on the current layout, from the parity runs:

  | graph | edges | crossings | edges through obstacles | total length (px) |
  |---|---|---|---|---|
  | fixture Symbol | 32 | 159 | 4 | 24,959 |
  | demo Symbol | 30 | 120 | 5 | 19,578 |
  | Hono Symbol | 198 | 3,253 | 98 | 231,382 |
- **Card and group bounds:** from the layout (`canvasLayoutBoxes`) and the scene. Anchors: the canonical routes.
- **The 2 × 2 design:** run the same tools (parity-check metrics, edge-metrics, check 16) on current and new layout ×
  current and new routing.
- **Layout invalidation** works through box changes (spec §1); nothing new is needed.

**Before C3:**
- the spatial invalidation contract (spec §3);
- a decision on GPU interpolation vs direct-to-buffer motion tessellation, for the remaining 650-node budget.

## 8. Files and review

**Here:**
- `REPORT.md`, `GEOMETRY-ARCHITECTURE.md`, `CACHE-INVALIDATION-SPEC.md`, `PERFORMANCE-COMPARISON.md`;
- the VSIX `cogic-0.1.0-p18c1-4099bf7.vsix`:
  - 5,070,262 bytes, 198 files;
  - SHA-256 `5225be402771b02a99776f50a5dbeefb9c961e749f487e628548c66595d9c7f0`;
  - built with `package:vsix`; the verifier passed;
- `raw/`:
  - harness results for all runs (`raw/harness/`);
  - the bench;
  - anchor-check, parity, edge-metrics;
  - test and package logs;
- `screenshots/`.

**Tests:** 327 passing, 0 failing (6 new in C1).

**Smoke on the final build:**

| run | result |
|---|---|
| small fixture | 8 / 8 |
| Hono | 5 / 5 |
| Runtime Debug | PASS |
| check 43 (650 nodes) | PASS |

**Review:** profile `C:\dev\p13\p18c1-review`, with a window open on `docs/demo-workspace`.
