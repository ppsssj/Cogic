# P18-B — Semantic anchor system & relation projection correctness

**Setup:**
- Branch `feat/p18b-semantic-anchors` from #88 (`d9fd1d0`); worktree `C:\dev\p13\p18-edge-audit`.
- Product commit `bbc9180`.
- Draft PR onto `research/p18a-edge-audit`.

**Not changed:** the Semantic Contract, Ground Truth, the analyzer, Trace, Runtime Debug, the version.

**Not done:** merge, publish.

> **Correction (P18-C1, 2026-12-03):**
> - The two-node Multi-Focus results below were **not** measured as stated. The tool clicked member rows without the
>   webview frame's page offset, so focus was never applied (the focus bar was empty in every run).
> - Re-measured in P18-C1 with the fix, on the P18-B build: fixture, demo and Hono, two nodes really focused, **0 member
>   ends on the class border**.
> - Raw data: `raw/anchor-check-p18b-*-focus.json`.

## Verdict: **ANCHOR_READY**

**Verified on the installed builds** (before: release 0.1.0; after: the P18-B VSIX), with real clicks and wheel input in
isolated profiles, on the fixture, `docs/demo-workspace` and Hono:
- no member relation ends on the class border any more, at any level, in focus, or during transitions;
- the class's own relations attach at the header;
- external duplicates are resolved by declaration identity only;
- member ↔ own-class relations are drawn;
- WebGL and React Flow ends agree within 2.69 world px (0–1 px for all member and class ends).

**Limitations (§6), none of them anchor defects:**
- a transition-frame cost increase;
- crossings that belong to routing (P18-C3).

## 1. Your decisions, as implemented

| # | decision | what was done |
|---|---|---|
| Q1 | keep C1 (constructor and field initializers owned by the class) | kept: drawn at the class header (now a real header anchor in both renderers). Visual distinction: **reviewed, not implemented** (§5) |
| Q2 | on hold (getter / setter / static field ownership) | analyzer, C1 and GT untouched; recorded as a contract item to settle before FSE (§7) |
| Q3 | resolve EXTERNAL duplicates only on proof | `findExternalDuplicates`: same normalized file + same declaration start offset + same start and end range + **exactly one** analyzed node. Names are never compared; ambiguous cases are left unresolved. The display graph drops the duplicate and points its relations at the analyzed node; the analyzer payload is unchanged; relation IDs are kept; the original end is kept in `resolvedFrom`, on the edge and the aggregate member. Not applied in Trace. |
| Q4 | restore method → own class | the self-loop rule now excludes only one symbol to itself, or two symbols sharing one anchor. A member and its own class have different anchors (row vs header), so both directions are drawn. |

## 2. Anchor system (one computation, two renderers)

**Shared module:** `src/shared/edgeRoute.ts` (pure; React Flow's path functions are passed in).

**Member ends:**
- the row handle sits on the row border, centred (CSS `.cgHandle--child`; WebGL probes the same CSS). It used to sit
  14 px out, on the class border;
- the line runs straight from the row edge out of the card (`exitX` = border + 14 px), then curves.

There is therefore no unrelated gap between the row and the class outline: the line visibly starts and ends at the row.

**Ports:**
- every border segment (one side of a member row, a card side, a group header side) spreads its ends `PORT_GAP` = 9 px
  apart;
- ends are ordered by the other end's layout y, then by ID (deterministic).

**Port capacity:**
- a 36 px span holds 5 ends; beyond that, ends share slots in order (`portLoad` per slot);
- every relation keeps its own line; none is hidden or merged.

**Same-card relations** (member → member, member → own class, class → own member):
- drawn as a bracket right of the card, one lane per relation (shortest innermost), with right-side target handles;
- they never cross the card or other rows.

**The class's own relations:**
- they attach at `CLASS_HEADER_ANCHOR_Y` (44 px, `graphSizeSpec.ts`) in both renderers;
- a unit test checks React Flow's CSS against the constant;
- WebGL paints the handle dot at the same point;
- before, React Flow used the card's middle, over the rows, and WebGL half a probed plain card;
- a class's own **dataflow** uses the header ports too (it used to be the card bottom, below the rows).

**Groups and modules (React Flow made equal to WebGL):**
- a group's control relations meet its side border at the header row (`--cg-header-mid`, measured from the drawn
  header);
- the module's top-level code anchors on the file header box (control: right edge; dataflow: bottom centre).

**Dataflow lanes** spread along the border in both renderers (React Flow shifted them vertically on every side,
P18-A R-10).

**What every end matches:** the anchor = the drawn port = the path start = the arrow tip (the path ends exactly on the
port; the arrow takes the last segment's direction).

## 3. Measurements (before = release 0.1.0, after = P18-B; same script, profile type, window and conditions)

**World px** are independent of the camera. Screen px were also recorded (`raw/anchor-check-*.json`).

### Anchors (`anchor-check.mjs`)

| graph | measure | before | after |
|---|---|---|---|
| fixture `shapes.ts` D2 | member ends on the class border | 14 / 20 | **0 / 25** |
| | distance end → row edge (p50 / max) | 13 / 13 | **3 / 3** (the handle's half width) |
| | class-header ends | 9 | 15 (+ own-class and class-own dataflow) |
| | ends between rows (anomaly) | 2 | **0** |
| | most ends at one point / points with ≥ 3 ends | 6 / 5 | **3 / 2** |
| demo `checkout.ts` D1 | member ends on the border | 18 / 24 | **0 / 24** |
| | most ends at one point / points with ≥ 3 | 11 / 6 | **3 / 3** |
| Hono `context.ts` D2 | member ends on the border | 66 / 87 | **0 / 97** |
| | ends between rows | 2 | **0** |
| | most ends at one point / points with ≥ 3 | 31 / 34 | 20 / 28 (above port capacity: bundled by policy) |

The same values hold at **Symbol, Detail, Auto** (after wheel zoom) and **two-node Multi-Focus** (a real click and a
Ctrl+click).

**Transitions** (File → Symbol and Symbol → Detail, 24 samples each):

| | worst member ends on the border | worst ends between rows |
|---|---|---|
| before | 14 (fixture), 18 (demo), 66 (Hono) | — |
| after | **0** | **0** |

### WebGL vs React Flow (same edge ID, world ends)

| graph | before: max / ends > 2 px | after: max / ends > 2 px |
|---|---|---|
| fixture | 326 / 27 | **2.69 / 1** |
| demo | 86 / 24 | **1 / 0** |
| Hono | 1,210 / 135 | **2.69 / 5** |

- **Before:** the module handles, the group header row, the class header and the vertical dataflow lanes differed
  between renderers.
- **After:** the remaining 2.69 px is the module-dataflow anchor (header bottom centre).

### Projection (`projection-counts.mjs`, headless; the analyzer as the panel runs it)

| graph | external duplicates resolved (before → after) | ambiguous | excluded (before → after) | member ↔ own class drawn | partition / kind problems |
|---|---|---|---|---|---|
| fixture D2 | 0 → **7 of 7** | 0 | self-loop 3 → **0** | 0 → **3** | 0 / 0 |
| demo D1 | 0 (none exist) | 0 | 0 → 0 | 0 | 0 / 0 |
| demo D2 | 0 → **14 of 14** | 0 | 0 → 0 | 0 | 0 / 0 |
| Hono D2 | 0 → **31 of 31** | 0 | self-loop 6, hidden-member 10 → the same | 0 | 0 / 0 |

**Hono's remaining exclusions:**
- the self-loops are true recursion (`resolveCallback` calls itself);
- the hidden-member endpoints are a function nested inside a method (`Context.html → res`), an existing policy (§6).

**Totals:** the relation count is unchanged in every case (40 / 42 / 64 / 675 IDs), and drawn + internal + excluded =
all.

### Routing side effects (`edge-metrics.mjs`, Symbol)

| graph | through unrelated cards | over other member rows | through group headers | edge crossings |
|---|---|---|---|---|
| fixture | 3 → 3 | 10 → 5 | 0 → 0 | 98 → 154 |
| demo | 3 → 2 | 3 → 2 | 3 → 2 | 98 → 122 |
| Hono | 89 → 47 | 24 → 10 | 24 → 12 | 4,240 → 3,624 |

- **The remaining row crossings** come from class-header edges whose curve sweeps back across the card to a target
  below or left. That is a routing problem (P18-C3), not an anchor one.
- **Fixture and demo crossings rise** because of the brackets and the spread ports, which are now separate lines beside
  the card.

### Performance (650-node fixture, all groups open; harness check 16; the same conditions as P18-A)

| | v0.1.0 | P18-B |
|---|---|---|
| transition edge rebuild per frame **p50** | 68.5 ms | 74.6 ms (+9 %) |
| … **p95** | 81.5 ms | 88.9 ms (+9 %) |
| … **p99** (n = 39 frames, = max) | 83.6 ms | 107 ms |
| level-change frame p50 / p95 / p99 | 9.7 / 10.6 / 94.7 ms | 8.3 / 8.5 / 91.7 ms |
| pan frame p50 / p95 / p99 | 9.5 / 10.4 / 11.0 ms | 8.3 / 8.5 / 8.6 ms |
| long pan frame (~650 ms, P17) | 640–677 ms | 642–658 ms (unchanged; not edge work) |
| group toggle per-frame rebuild p50 / p95 / p99 | 0.5 / 4.6 / 13.0 ms | 1.1 / 6.5 / 13.0 ms |

**The +9 % rebuild** is the shared route's extra work per edge (stub, ports, a longer cache key). It is the cost
P18-C1's incremental geometry and tessellation cache is meant to remove.

## 4. Verification

| item | result |
|---|---|
| build:all, lint:all (root and webview) | pass |
| hosted test suite | **321 passing, 0 failing** (11 new: ports, routes, brackets, lanes, Q3 proof and ambiguity, Q4, partition, CSS / constant guard) |
| VSIX | `cogic-0.1.0-p18b-bbc9180.vsix`: 5,061,636 bytes, 197 files (+1: `out/shared/edgeRoute.js`); SHA-256 `ee5db556d4942b03fb25aff7d4c35dc6d35ab1e58022b3a6d496dd2f9ccf4c6e`; official `package:vsix`, verifier passed |
| states | live: Symbol, Detail, Auto, File, focus (2 nodes), transitions (2 kinds), both renderers. Folder level: **not run live in P18-B** (its ends are group anchors, compared in File; collapsed files and folders are covered by the unit tests and the headless projection). |
| real input | Ctrl+click two-node focus; Auto by wheel; View buttons; Fit |

## 5. Q1: showing where a class-owned relation comes from (review only)

**Constraint:** a class-owned relation does not record whether it came from the constructor, a field initializer, a
heritage clause or a parameter type. The `GraphEdge` holds only kind, ends and label. Any distinction needs that site
in the analyzer output.

**Options:**
1. **Analyzer metadata (recommended, needs your approval):** an optional `site` on the relation (e.g. `constructor`,
   `field:cache`, `extends`), as analysis metadata only. The owner stays C1, and GT and the scorer are unaffected
   (an extra field, not a different relation). The header port can then show a small tag (`ctor`, `field`) and the
   Inspector can list the site.
2. **Without the analyzer:** show the relation's call-site line in the Inspector from existing data. Only dataflow
   labels carry argument text, so this is incomplete.
3. **A pseudo-row "constructor" under the header:** rejected for now; it is a new node-like element (Q1 says no
   constructor node in this step).

## 6. Limitations and unverified items

- **Expanded / collapsed class:** not applicable. The product has no class collapse; member rows are always drawn.
  Collapsed files were covered live (File level); collapsed files and folders by unit tests and the headless projection.
  The Folder level was not run live.
- **Crossings by routing** (class-header curves over the card, edges through unrelated cards: Hono 47): P18-C3.
- **Port capacity:** on dense nodes (Hono: up to 20 ends at one point), the ends beyond 5 per segment share slots by
  policy.
- **Nested functions inside members** (`hidden-member-endpoint`): not drawn, as before. They are traceable in
  `excluded`.
- **Transition rebuild +9 % (p50).** P18-C1.
- **React Flow vs WebGL:** at most 2.69 px at the module-dataflow anchor.
- **Not measured in P18-B:** export snapshots (SVG / JPG) after the React Flow handle changes. They render React Flow's
  DOM, so they follow the new anchors, but no export check was run.

## 7. Plan update (as you requested; nothing after P18-B implemented)

Phases:
- **P18-C1** Shared geometry service, incremental geometry, tessellation cache.
- **P18-C2** Relationship-aware layout.
- **P18-C3** Obstacle-aware routing engine.
- **P18-D** labels and badges.
- **P18-E** interaction.
- **P18-F** performance.
- **P18-G** gate.

**C1 invalidation:** a route is invalid when any of these changes:
- either end's box, port index or count, or its handle;
- **any obstacle box its corridor touches** (the cards, rows and headers in its swept bounding box, through the spatial
  index);
- the bounds of a group it crosses;
- collapse state;
- the semantic projection (level, aggregate membership, duplicate resolution).

Keyed by drawn-edge ID plus member IDs.

**C2 (relationship-aware layout):**
- keep the file / folder / class hierarchy, adaptive layout, determinism, camera anchor and exploration stability;
- order cards inside a group and groups inside a folder or row by their relations (barycentre / median ordering on the
  relation graph, with stability constraints);
- measure edge length, crossings, overlaps and route complexity.

**Experiment design** (C2 × C3, on the same graphs and the same relation sets):

| | current routing | new routing |
|---|---|---|
| **current layout** | baseline (this report) | C3 alone |
| **new layout** | C2 alone | C2 + C3 |

**Graphs:** fixture, demo, Hono, and 650 nodes.

**Metrics:** cards, rows and headers crossed; edge crossings; total and maximum length; bends; most ends per point;
transition rebuild p50 / p95 / p99.

**Q2** (getter / setter / static ownership) stays open for a Semantic Contract review before FSE.

## Files

**Here:**
- `REPORT.md`;
- the VSIX and `SHA256.txt`;
- `raw/`: `anchor-check-{before,after}-{shapes,checkout,context}.json`, `edge-metrics-*`, `projection-counts.jsonl`,
  `perf-650-expanded-{before,after}.json`, `rowgeom-*`, test and package logs;
- `screenshots/`:
  - `compare-side-by-side-{Circle,CheckoutService}.png`, which are the clearest before / after evidence;
  - per-state shots for both builds;
  - React Flow shots.

**Repository:** `docs/p18/p18b/`, plus tools in `docs/p18/tools/` (`anchor-check.mjs`, `projection-counts.mjs`,
`list-excluded.mjs`, `closegroups.mjs`).

**Review:**
- profile `C:\dev\p13\p18b-review` (P18-B VSIX installed);
- a window is open on `docs/demo-workspace`;
- install the VSIX in your own profile to try it elsewhere.
