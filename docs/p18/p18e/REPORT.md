# P18-E — P18-D final polish and edge interaction: report

**Status: INTERACTION_PARTIAL.**
- Every interaction feature is built and verified live:
  - hover, click, relation detail, Focus and level integration;
  - H1 / H3 / H4 at 100 %;
  - no frame or long-task regression.
- Three pre-registered criteria were missed by small margins (H2 overlap reporting 99.8 %, P1 max 4.7 ms, P2 build
  39.5 ms).
- Use-site navigation exists only for JSX: the analyzer does not record use sites for other relation kinds.

## 1. P18-D follow-up (on PR #100)

| item | reproduced? | cause | fix | result |
|---|---|---|---|---|
| A: badge inside the `orders` card | **yes** (live probe) | a canonical route through a row of cards; the 7 coarse fractions missed the 170 px gaps, and the fewest-obstacles fallback chose a card | when no coarse candidate is clear, an 8 px arc-length scan finds the nearest clear spot (`LABEL_SEARCH_DEFAULT = "fine"`) | lab: node collisions 137 → 48, none worse. Live: 1 → 0. A4 ratio missed on 3 large states (≤ 6.6 ms absolute) |
| B: dark Focus dataflow badges | **yes** (code path; live after) | a focused file group selects the group id; the older selection rule muted dataflow whose members start inside the file (alpha 0.45, line 0.16) although Edge Focus counted them | while a Focus is active it decides the mute (`isDataflowMuted`) | 72 / 72 related badges at alpha 1 |
| C: label density | audited; a policy change | badges were drawn at every zoom; at fit views their text is 1 – 5 px | below the legibility zoom (text < 6 px; hysteresis 0.55 / 0.6) only selected and Focus-related badges are drawn, **WebGL only** (React Flow badges keep their screen size); export unchanged | C1 – C4 pass on 7 graphs × 3 levels. At the fit view of most graphs no badge is drawn. |
| C: sibling dispersion | measured | slots by fraction of the route | V2 (px slots + nearest clear) tried | **not adopted**: dispersion −48 %, but collisions +56 % |

**Branch:** `feat/p18d-edge-labels`.

| commit | content |
|---|---|
| `2c40803` | fixes |
| `be71774` | results |
| `fce0d1f` | React Flow exclusion |

## 2. P18-E: what is new

| feature | what it does |
|---|---|
| **edge hit testing (WebGL)** | on the drawn, tessellated centreline; 6 screen px; a 128 px grid (broad phase) and exact segment distance (narrow phase); deterministic; overlaps reported |
| **hover** | an outline and a one-line tooltip `kind ×count · source → target` ("+N more here"). It works for lines whose badge is hidden. |
| **click** | selects the relation and opens the Inspector relation detail. The selected line is drawn wider. |
| **relation detail** | single or aggregate; direction sentence; other kinds between the same ends; overlapping edges; members with the dataflow mapping, declarations, JSX use sites and a Focus toggle |
| **state rules** | node ↔ edge, Esc (selection first, then Focus), empty area, level change (moves to the same relation set or clears), filter (clears), graph merge (kept when members exist), Generate (clears, like nodes) |
| **React Flow** | `onEdgeClick` and hover through its 12 px interaction path; the same detail and tooltip |
| **keyboard** | the WebGL edge controls now open the same detail |

## 3. Reuse

| reused | for |
|---|---|
| `AggregateSelection` / `AggregatePanel` | the selection model and panel; its E2E structure is unchanged |
| the tessellated centreline and route keys | the hit geometry and incremental updates |
| `toggleFocusEdge` | Focus from the detail |
| `openLocation` | declarations and use sites |
| the keyboard edge layer | activation |
| `labelPairKey` | siblings |

No WebGL-only relation model and no new panel were added.

## 4. Hit testing and performance (BENCHMARK-RESULTS.md)

- **pointermove:** p99 ≤ 0.9 ms; max 1.1 ms except one 4.7 ms event.
- **Index:** a full build of 663 edges / 34k segments takes 26 – 40 ms in ≤ 9.7 ms idle slices; incremental after
  that. Memory ≈ 5 MB.
- **Pan / zoom:** frame p95 9.2 – 9.7 ms (B0 10.8 – 11.4), no long tasks.

## 5. Selection and Inspector

**Click → panel:** 15 – 79 ms. **Counts** equal the badge in every check.

**State transitions:** EDGE-INTERACTION-DESIGN.md §4. All executed live checks passed.

## 6. Where a relation happens

| case | support |
|---|---|
| JSX component uses | **supported**. Each `use at file:line` opens the exact element (verified live). |
| calls, constructs, references, updates, dataflow | **not recorded** by the analyzer: one relation per (kind, caller, callee, label). The panel says so, and offers the two declarations, never presenting one as the use site. |

The data contract and the impact of recording sites are in RELATION-INSPECTOR-CONTRACT.md §4. **Not done; needs
approval** (analyzer change).

## 7. Renderers and semantic levels

**Same in both renderers:** click, the detail, the tooltip, counts and the state rules.

**WebGL only:**
- ambiguity reporting;
- the hover outline (React Flow: stroke widens);
- keyboard activation;
- the overview badge rule.

**Levels:** Folder / File / Symbol / Detail all use the drawn edge of the level. A level change keeps the selection
only when the same relation set is drawn as one edge.

## 8. Tests

| suite | result |
|---|---|
| unit tests (`npm test`) | **363 passing**, 0 failing (+5 follow-up, +8 hit index) |
| lint (root, webview), typecheck, strict webview build (`tsc -b` + vite) | clean |
| E2E (React Flow renderer, which the suites read) | §8a |

### 8a. E2E

All suites ran with the React Flow renderer, which they read; the memory preflight was never bypassed.

| suite | P18-D (#100 before follow-up) | #100 with follow-up | P18-E (final) |
|---|---|---|---|
| export-viewport canonical | 52/52 | 52/52 | 52/52 |
| export-viewport refined | 52/52 | 52/52 | 52/52 |
| trace-steps | 20/20 | 20/20 | 20/20 |
| aggregate-inspector | 24/25 (known: `calls ×25` badge covered) | 24/25, same | 24/25, same |
| focus-context | 55/56 (known) | 55/56, same | 55/56, same |
| trace-exit | 18/19 (known: `no folder /src/app`) | 18/19, same | 18/19, same |

**Regressions found and fixed during this work:**

| build | E2E result | cause | fix |
|---|---|---|---|
| the first follow-up | aggregate-inspector 18/19 | overview CSS hid React Flow badges | WebGL-only rule |
| the first P18-E build | aggregate-inspector 15/16, focus-context 15/16 | React Flow edge interaction paths took node clicks under elevated edges | pane / group-body hit testing |

Both reruns are in the table above.

**WebGL live checks.** The WebGL measurements (accuracy, performance, interaction) ran on `cogic-p18e-3`. The later
commit `95cc7c8` changes only React Flow event wiring and CSS. React Flow itself was checked live (`raw/p18e/out-rf-demo.json`:
hover, click, count = members) and by the E2E.

## 9. Open problems and not verified

**Missed criteria**
- **H2.** 10 / 5,290 overlap reports missed at the 1 px boundary.
- **P1 max.** One 4.7 ms pointermove.
- **P2.** Build 39.5 ms on vite Folder.
- **A4.** Ratio missed on 3 large states (follow-up).

**Gaps**
- **Use sites** for non-JSX relations (analyzer contract proposed).
- **React Flow** lacks ambiguity reporting and keyboard edge activation.

**Not verified**
- The light theme (no screenshots).
- The live React Flow interaction (only through E2E).
- Renderer fallback with a selection (by design the selection lives in App; not exercised live).
- The expand-merge rebind (no live case).
- The node ↔ edge checks on 4 of 5 graphs (no clean card point; they passed on demo).
- **GIF.** One short GIF was produced (hono: hover → click → detail).

**Environment.** Free memory hovered around the 2,200 MiB E2E preflight (user applications). Some suites waited or
were retried, and none was forced.

## 10. For P18-F (performance, not started)

- **Index build:** move the whole sync to a worker, or build per visible region, to get below 30 ms. Finish sync
  slices before the first pointer query, so no query pays for one.
- **Transitions:** hover is off during transitions (routes change each frame); a P18-F transition rebuild could keep
  the index valid through them.
- **Placement:** the label placement pass (≤ 6.6 ms) and the index sync both run after a state change; they could
  share one idle schedule.

## 11. PRs, branches and HEADs

| item | branch | HEAD | PR |
|---|---|---|---|
| P18-D + follow-up | `feat/p18d-edge-labels` | `fce0d1f` | #100 (draft; follow-up summarised in a PR comment) |
| P18-E | `feat/p18e-edge-interaction` (from `fce0d1f`) | `7ba0009` (this commit's parent; see the PR) | #102 (draft) |
| P19-A | `feat/p19a-architecture-health` | `1c7a66c` | #101 (draft, **unchanged**) |

**Changed files**

| change | files |
|---|---|
| P18-D follow-up | `src/shared/edgeLabel.ts`, `edgeDetail.ts`, `focusNeighborhood.ts`, `src/test/p18dFollowup.test.ts`, `webview-ui/src/webgl/scene.ts`, `components/CanvasPane.tsx` |
| P18-E | `src/shared/edgeHitIndex.ts` (new), `src/test/edgeHitIndex.test.ts` (new), `webview-ui/src/edgeHoverTip.ts` (new), `webgl/scene.ts`, `webgl/PixiGraphCanvas.tsx`, `components/CanvasPane.tsx` (+ .css), `AggregateEdge.tsx`, `AggregatePanel.tsx`, `Inspector.tsx` (+ .css), `App.tsx` |
| docs | `docs/p18/p18e/*`, `docs/p21/BACKLOG.md` |

## 12. Review files

**Folder:** `Desktop/Cogic-Edge-System/P18-E/`
- `HOW-TO-TEST.md`
- `cogic-p18e.vsix`
- `screenshots/before`, `screenshots/after`, `screenshots/interaction`
- `raw/`
- `docs/`

**Install** into the review profile with the command in HOW-TO-TEST.md.

**Constraints kept**
- No merge, no deploy, no Marketplace.
- No version change.
- `canonical` stays the default.
- P19-A (#101) was not changed.
