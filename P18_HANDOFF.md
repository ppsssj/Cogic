# P18-C2B — Guarded relationship-aware layout: product integration (handoff)

**Branch and base:**
- branch `feat/p18c2b-guarded-layout` from #92 (`6673c79`);
- draft PR onto `research/p18c2a2-direct-layout`.

**Product default: unchanged.** The new code is behind the hidden setting `cogic.experimental.layoutOrder` =
`original` (default) | `cards` | `guarded`.

**Unchanged:** version, Marketplace, dependencies, routing, analyzer, contract, GT, scorer, relations, trace, runtime
debug, telemetry. No PR merged.

## Verdict: **LAYOUT_PARTIAL**

**Recommendation:** keep the original layout as the default. Do not adopt C5-lite or B as the default.

**Built:**
- `src/shared/relationOrder.ts`: pure, deterministic, guarded C5-lite; the same boxes as the C2A2 lab on 6 graphs.
- `computeCanvasLayout(..., orders?)`: identical coordinates without orders.
- `src/shared/layoutQuality.ts`: the guard's P18-C1 measure. `guardGeometry` equals `measureGeometry` and is about
  5–7× faster.
- `src/layout/*`: an extension-host worker thread; cancel = terminate.
- `webview-ui/src/layoutOrderState.ts`: one order set per state, cache, inheritance on root / depth, deferral while
  exploring, stale and cancel handling.

**Guard (fixed before the new holdout excalidraw-scene):**
- **G0 policy:** C5-lite 1, B 1, C0 6 of 8 lab graphs.
- **G1:** C0 8 of 8.
- **Holdout:** C0 under both. C5-lite there: −13 % crossings, −38 % length, −36 % area, but +10 % through-node
  edges.
- **Budget:** ≤ 1,200 relations, ≤ 900 cards, checked before any work.

**Live VS Code:**
- 8 graphs; no box moved in the default views.
- 3 graphs over budget, 4 fell back, demo-d2 got B, which shows only when its files are expanded (2 cards; +1
  through-node edge live).

**Stability (demo-d2, live):**
- Level round trips, Auto SZ, Edge Focus, a two-node Multi-Focus (asserted), Inspector, depth and root round trips:
  0 boxes moved, no extra request.
- Results arriving during user input are deferred; superseded requests are cancelled or dropped.

**Tests:** 336 passing (327 + 9), lint and typecheck clean; renderer parity under guarded mode 37 / 37, max 1 px.

**BLOCKED_ENV:** E2E suites (exports, focus, trace) stopped at their memory preflight. The memory is used by the user's
own applications; nothing was bypassed.

**Open:**
- P18-C1 650-node p95 25.8 ms vs 10 ms (no per-frame work added; not re-measured);
- the guard is a headless measure, so live numbers may differ;
- live collapse → expand under guarded orders not scripted.

**Next:**
- The user reviews in the isolated profile (`docs/p18/p18c2b/REPORT.md`, "How to review") and decides on the default.
- Then P18-C3 obstacle-aware routing, against the contract in `LAYOUT-ARCHITECTURE.md`.

---

# P18-C2A2 — Direct coordinate compound layout and semantic force validation (handoff)

**Branch and base:**
- branch `research/p18c2a2-direct-layout` from #91 (`6cbe43f`);
- draft PR onto `research/p18c2a-layout-lab`.

**Product code and product `package.json` / lock: unchanged.** Research files only:
- `docs/p18/layout-lab`: `lab2.ts`, `run2.ts`, `stability2.ts`, `playground2`, `analyze2.py`, `raw2`;
- a lab-only `package.json` for the libraries;
- `docs/p18/p18c2a2`.

## Verdict: **LAYOUT_SELECTION_PARTIAL**

**Selected for P18-C2B: Option A, guarded C5-lite.**
- Member-aware card order and hybrid container orders, with uniform weights.
- Local and global guards, fallback B → C0.
- Sticky per-container orders.

**Results**
- **Holdout** (query-client, 429 nodes, fixed before any run):
  - Symbol: −9.3 % crossings, −10.7 % through, −12.7 % length, area +24 %;
  - File: −33.8 % crossings, −26.5 % length.
- Never worse than C0 on crossings or through-node edges.
- **C4-Direct** (force coordinates used directly) vs C4-Order:
  - better on crossings on 4 / 6 graphs;
  - area ×37–88 on 255+ node graphs, and compaction gives the gain back;
  - out of memory on vite.
- **Packing loss:** most of the loss is at group containment, not the row-major packer.
- **Real libraries ran:** fCoSE 2.2.0 (MIT) and elkjs 0.12.2 (EPL-2.0), in a lab-only package.
  - ELK: Hono Symbol −38 % crossings at +86 % area; vite timed out.
  - fCoSE: seed-unstable.
  - ELK routing was never used.
- **Semantic weights:** no independent effect. Degree normalization is a count effect with a length cost.
- **Erratum:** the preset table in C2A doc 03 was wrong; the numbers were right. See `p18c2a2/04`.
- **1,064 layout rows:** all hard constraints OK, relation set unchanged.

**Unverified:**
- live VS Code re-measure;
- scripted Focus / Multi-Focus / Inspector / Auto SZ / root change;
- vite C4-Direct and ELK;
- timings are contaminated by a concurrent duplicate batch (up to about 2×).

**Open:** P18-C1 650-node p95 frame time 25.8 ms vs 10 ms. Layout must add no frame-path cost.

**Next:** the user reviews these results and the playground (`docs/p18/layout-lab/playground2`). P18-C2B then follows
`docs/p18/p18c2a2/08`.

---

# P18-C2A — Relationship-aware compound layout experiment (handoff)

**Branch and base:**
- branch `research/p18c2a-layout-lab` from #90 (`1d57c7d`);
- draft PR onto `feat/p18c1-shared-geometry`.

**Product code: unchanged.** Research files only: `docs/p18/layout-lab` and `docs/p18/p18c2a`.

## Verdict: **LAYOUT_EXPERIMENT_PARTIAL**

**Lab** (`docs/p18/layout-lab`):
- a copy of `computeCanvasLayout` with order hooks; identity with the product layout: 0 box differences on 6 graphs ×
  Symbol / File;
- real analyzer graphs; candidates change only orders inside real containers;
- P18-B anchors and P18-C1 routes and metrics are reused unchanged;
- 156 benchmark runs: 0 node or group overlaps, relation set unchanged.

**Candidates:** C0, C1 layered (own Sugiyama), C2 barycenter ± greedy swap, C3 FR force, C4 semantic-weighted force,
C5 hybrid.

**Results:**
- **No candidate beats C0 on every graph.**
- **File level:** C5 / C2 swap win 11–12 of 18 comparisons, lose 4–5. Hono File: −31 % crossings, −22 % length.
- **Symbol level:** force wins are seed- and weight-sensitive (Hono −9 … +66 % by seed).
- **Regression-free component:** member-aware card order.

**Stability:** recomputing reorders up to 70 % of pairs; **sticky per-container orders keep 100 %**.

**47 vs 98:** two metric definitions. P18-B counts cards only, in screen space; P18-C1 counts cards + rows + headers,
in world space. C2A uses the C1 definition.

**Partial because:**
- ELK / fCoSE / MSAGL were not run (licences read: EPL-2.0 / MIT / MIT);
- the live baseline was not re-measured (headless lab values only);
- peak memory was not measured reliably;
- the user's visual choice is pending.

**Still open:** P18-C1 650-node p95 25.8 ms vs 10 ms (P18-F / pre-C3).

**Decision requested:**

| option | content |
|---|---|
| **A (recommended)** | C5-lite with sticky orders and a keep-better guard |
| **B** | member-aware card order only |
| **C** | no layout change; C3 first |

See `docs/p18/p18c2a/06`, `07` and the playground.

---

# P18-C1 — Shared edge geometry & rendering performance foundation (handoff)

**Branch and commits:**
- branch `feat/p18c1-shared-geometry` from #89 (`bc88d84`);
- product commits `22e7193`, `393ac52`, `4099bf7`;
- draft PR onto `feat/p18b-semantic-anchors`.

**Not changed:** analyzer, contract, GT, Trace / Runtime Debug features, layout, version; no router, no library.
**Not done:** merge, publish.

## Verdict: **GEOMETRY_PARTIAL**

**One canonical route per relation:**
- `edgeRoute.ts routeEdgeCommands` produces numeric commands; Bezier and smooth-step are React Flow's math, with parity 0.
- It is drawn by WebGL (tessellated), React Flow (`commandsToPath`) and the SVG export.
- Parity WebGL vs React Flow: command structure 100 % identical; coordinates at most 0.005 px (File / Folder), 1 px
  (Symbol), 2.5 px at the module-dataflow anchor (file header width from text measurement).

**650 nodes, all groups open, transition edge rebuild** (mean of two runs each):

| | p50 | p95 | p99 |
|---|---|---|---|
| v0.1.0 | 69.1 ms | 87.5 ms | 99.5 ms |
| P18-B | 73.7 ms | 87.6 ms | 105.2 ms |
| **P18-C1** | **19.4 ms** | **25.8 ms** | **34.8 ms** |

- Long tasks: 40 → 5. Frames over 100 ms: 14 → 1–2.
- **Hono:** p95 8.4 → 5.3 ms. **Demo:** p95 3.5 → 1.5 ms. Pan unchanged.
- **The target p95 ≤ 10 ms is not met at 650 nodes.** Tessellation is still 7 µs per edge per frame, and per-edge arrays
  cause GC frames.

**How:**
- no SVG string or parsing per edge and frame;
- flat-buffer tessellation;
- **motion** subdivision (fixed, exact ends) only while a transition runs;
- in-place chunk updates;
- memoized edge styles;
- the last transition frame stays in motion subdivision, and the routes are refined to exact at rest (160 edges per
  16 ms tick). Exports always draw exact routes.

**Also:**
- `geometryMetrics.ts` with the hooks `routes()` and `metrics()` (for C2 / C3);
- a per-stage transition breakdown in the scene stats and in harness check 16;
- a fix: the debug snapshot's `analyzed` counts are the analyzer graph again (a P18-B diagnostics regression that
  failed check 42).

**Verified on the final VSIX:**

| check | result |
|---|---|
| tests | 327 passing, 0 failing |
| small fixture | 8 / 8 (View levels, focus, fallback and Retry, Inspector, JSON / SVG / JPG export, flags) |
| Hono | 5 / 5 (wheel, dark and light, header, Trace) |
| Runtime Debug | PASS |
| check 43 (650 nodes) | PASS: partition 0, deterministic; memory stable over 10 round trips; switch, fallback and retry with one renderer alive |
| anchors | 0 member ends on the border at Symbol, Detail, Auto, File, Folder, two-node focus and transitions |

**Correction to P18-B:**
- **The two-node focus in P18-B was never applied** (a tool error: missing frame offset).
- It is fixed, and re-measured on the P18-B and C1 builds: 0 on the border.
- The P18-B report carries a correction notice.

**Next (C2 prerequisites):**
- metrics baselines (fixture 159 crossings, demo 120, Hono 3,253);
- the 2 × 2 layout × routing design with the same tools;
- **C1 follow-up:** GPU interpolation, or direct-to-buffer motion tessellation, for the 650-node p95.

**Files:**
- report: `docs/p18/p18c1/REPORT.md` (and Desktop `P18-C1\`, with raw data, screenshots and the VSIX);
- VSIX SHA-256 `5225be402771b02a99776f50a5dbeefb9c961e749f487e628548c66595d9c7f0`;
- review profile `C:\dev\p13\p18c1-review`, with a window on `docs/demo-workspace`.

---

# P18-B — Semantic anchor system & relation projection correctness (handoff)

**Branch and commit:**
- branch `feat/p18b-semantic-anchors` from #88 (`d9fd1d0`);
- product commit `bbc9180`;
- draft PR onto `research/p18a-edge-audit`.

**Not changed:** the contract / GT / analyzer, Trace, Runtime Debug, the version. **Not done:** merge, publish.

## Verdict: **ANCHOR_READY**

**Anchors:**
- **Member ends:** a member relation starts and ends at its row. The handle sits on the row border, and the line leaves
  the card straight. Before, the handle sat 14 px out, on the class border.
- **Class ends:** a class's own relations, dataflow included, attach at its header (`CLASS_HEADER_ANCHOR_Y`, the same in
  both renderers).
- **Ports:** ends are spread `PORT_GAP` = 9 px apart, with a capacity of 5 per segment; beyond that, ends share slots
  and are never hidden.
- **Same-card relations:** drawn as brackets beside the card.
- **Groups and modules:** React Flow's anchors follow the drawn header as WebGL's do.
- **Dataflow lanes:** spread along the border in both renderers.
- **Code:** one shared module, `src/shared/edgeRoute.ts`.

**Projection:**
- **Q3:** external duplicates are resolved only on the same file, declaration start and range, with exactly one
  analyzed node. Relation IDs are kept; the original end is in `resolvedFrom`. Not applied in Trace.
- **Q4:** member ↔ own class is drawn.

## Before → after (release 0.1.0 vs P18-B, same scripts and conditions)

**Member ends on the class border:**

| graph | before | after |
|---|---|---|
| fixture | 14 | **0** |
| demo | 18 | **0** |
| Hono | 66 | **0** |

This holds at Symbol, Detail and Auto, with two-node focus, and through 24-sample transitions. **(Correction, P18-C1: two-node focus was not actually applied in P18-B because of a tool error; re-measured in P18-C1 on this build: 0 on the border.)**

| measure | before | after |
|---|---|---|
| WebGL vs React Flow end difference (max) | 326 / 86 / 1,210 px | **2.69 / 1 / 2.69 px** |
| external duplicates resolved | — | **7 / 14 / 31** (fixture D2 / demo D2 / Hono), 0 ambiguous |
| fixture: excluded relations | 3 self-loops | **0** |

Partition and kind problems: 0 everywhere; relation totals unchanged.

**Performance** (650 nodes, all groups open), transition rebuild per frame:

| | p50 | p95 | p99 |
|---|---|---|---|
| v0.1.0 | 68.5 ms | 81.5 ms | 83.6 ms |
| P18-B | 74.6 ms | 88.9 ms | 107 ms |

That is **+9 % at p50**, the shared route's extra per-edge work; P18-C1 is where it should be removed. Pan is unchanged.

**Tests:** 321 passing, 0 failing (11 new).

**VSIX:**
- `Desktop\Cogic-Edge-System\P18-B\cogic-0.1.0-p18b-bbc9180.vsix`;
- SHA-256 `ee5db556d4942b03fb25aff7d4c35dc6d35ab1e58022b3a6d496dd2f9ccf4c6e`.

**Review profile:** `C:\dev\p13\p18b-review`, with a window open on `docs/demo-workspace`.

## Open

- **Q1:** a visual cue for constructor-owned relations needs an optional analyzer `site` field (proposal, §5 of the
  report).
- **Q2:** getter / setter / static ownership: a contract review before FSE.
- **Routing problems (C3):** class-header curves over the card; Hono 47 edges through unrelated cards.
- **Not run live:** the Folder level, and exports after the React Flow handle change.

**Plan:**
1. C1 geometry service (invalidation includes obstacles in the corridor, group bounds, collapse and projection);
2. C2 relationship-aware layout;
3. C3 routing;
4. D; E; F; G.

Layout and routing are measured 2 × 2.

**Report:** `docs/p18/p18b/REPORT.md` (and the Desktop copy, with raw data and screenshots).

---

# P18-A — Edge system comprehensive audit & redesign planning (handoff)

Branch `research/p18a-edge-audit` from `v0.1.0` (`fe7cc7d`; `main` = the tag). Investigation and design only.
- **Not changed:** product code, P14 contract / GT / scorer, survey data, Trace, Runtime Debug, version.
- **Not done:** merge, publish.
- **Implementation:** starts after you review the plan.

## Verdict: **AUDIT_PARTIAL**

**Complete:**
- the anchor root cause, layer by layer;
- the edge architecture trace;
- the routing problem inventory with metrics (fixture, demo, Hono);
- the v0.1.0 performance baseline (reproduces P17 G.2a);
- design candidates;
- the phased plan.

**Partial:**
- Detail, Auto and two-node Multi-Focus were not probed separately for anchors;
- the React Flow dataflow-lane difference is confirmed in code, not on screen;
- the library licences come from secondary sources;
- interaction was reviewed in code only.

## Answer to your observation

**A method's relation is attributed to the method:**
- the analyzer emits `method:<pos>`;
- the projection keeps it in `out-child-<id>` / `in-child-<id>` handles.

**It is drawn from the class outline:**
- **Outgoing:** the member handle is placed 14 px outside the row (`webview-ui/src/components/CanvasPane.css:213–219`).
  That is exactly the class card's right border, measured 0.0 px from the border and 16.8 px from the row at zoom 1.29.
- **Incoming:** the incoming end lies in the card gutter.
- **WebGL** copies the same handle boxes (`webgl/model.ts handleAnchor`), so both renderers show it.
- **Layer D** (Bezier, no ports, no obstacles) makes it look like a class edge, and same-class calls loop over the card
  across other rows.
- **Classification:** CONFIRMED_DEFECT in **anchor geometry (layer C)**.

**Also confirmed:**

| case | classification |
|---|---|
| constructor and field initializers → class header (contract C1) | DESIGN_TRADEOFF |
| getters, setters and static fields → file header | CONFIRMED_LIMITATION (contract gap) |
| member → own class (static factory) not drawn: `self-loop` exclusion | CONFIRMED_DEFECT |
| Depth ≥ 2: relations into an analyzed file target an `external:` duplicate card | CONFIRMED_DEFECT |

**The demo** (`checkout.ts`): 30 relations start at member rows and 2 at the class header.

## Key numbers

**Hono `context.ts`, Symbol:**
- 75 of 196 edges pass through unrelated cards;
- 25 pass over other member rows;
- 2,724 edge crossings;
- 27 edge ends at one point.

**650 nodes, all open:**
- transition edge rebuild 68.5 ms (p50) per frame; level-change p99 94.7 ms; pan p99 11 ms;
- the long pan frame of about 650 ms recurs, and it is not edge work.

**Route cost:**
- ~43 µs per edge, linear;
- **tessellation 82 %**, path function 7 %.

## Decisions needed (06 §Q)

| # | question |
|---|---|
| Q1 | constructor relations: keep C1, with an optional visual cue |
| Q2 | getter / static ownership: a contract change? |
| Q3 | resolve `external:` duplicates in the projection |
| Q4 | draw member → own-class relations |

## Proposed phases

1. **B** semantic anchors and ports.
2. **C1** shared geometry service, incremental routing and tessellation cache (moved before routing).
3. **C2** obstacle-aware hybrid router (library prototype first: libavoid-js is LGPL-2.1+, msagljs MIT per npm).
4. **D** labels and badges.
5. **E** interaction.
6. **F** tuning.
7. **G** gate.

## Files

**Repository:**
- `docs/p18/audit/00–06*.md`;
- `docs/p18/fixtures/anchor-fixture/`;
- `docs/p18/tools/`: `anchor-layers.mjs` (layers A/B headless), `anchor-probe.mjs` and `rowgeom.mjs` (layers C/D in the
  real panel), `edge-metrics.mjs` (routing metrics), `bench/route-bench.ts`, `cap.mjs`;
- `docs/p18/screenshots/`.

**Desktop:** `Desktop\Cogic-Edge-System\P18-A\` holds the same documents plus `raw/` and all screenshots.

**Environment:**
- review profile `C:\dev\p13\p18-review` (release VSIX, CDP 9338);
- one window is left open on Hono;
- memory guard respected; no other process was touched.

---

