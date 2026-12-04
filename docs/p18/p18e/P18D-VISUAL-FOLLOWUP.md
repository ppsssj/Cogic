# P18-D follow-up — visual defects found in the review screenshots

**Branch:** `feat/p18d-edge-labels` (PR #100), base HEAD `e01b858`.

**Method.**
- Every candidate was first reproduced in the live webview: the review profile with the P18-D VSIX, through
  `docs/p18/tools/p18e-probe.mjs` plus a probe script.
- A cause was then located in the code.
- Fixes are recorded only for reproduced defects.

## 1. Reproduction and cause (before any change)

### A. A badge inside the `orders` card (demo-d2, Folder, canonical)

**Reproduced.** `labels-in-nodes` probe; the live scene dump is in `raw/followup/`.

| item | value |
|---|---|
| labels whose box overlaps a drawn node body | 1 of 10 |
| that label | the `dataflow ×2` aggregate badge, **app → shipping** |
| its centre | (744, 563), inside the collapsed group `src/orders` (564–924 × 476–650) |

**Why the badge is inside the card.**
- The canonical route of app → shipping (`M214,299 … L214,545 Q… L1256,563 Q… L1274,827`) runs horizontally along
  y = 563 **through three collapsed folder cards in one row**: notifications, orders, payments. This is canonical
  routing; refined routing avoids it. Routes are not changed by this work.
- The label rule (`labelPointOnPath`) tries 7 candidate fractions: 0.5, then ±0.1 / ±0.2 / ±0.3.
- The gaps between the cards are 170 px wide, enough for the 84 px badge box. They lie at fractions ≈ 0.33 and ≈ 0.67.
- Every coarse candidate overlaps a card. The nearest ones, t = 0.3 and 0.7, miss the gaps by 8 px and 3 px.
- **The fallback** (no clear candidate → the one touching the fewest obstacles, nearest to 0.5) then chose t = 0.5:
  inside `orders`.

**Checked and found consistent:**
- **Obstacle boxes.** The collapsed group box equals the drawn rect.
- **Bounding box.** The whole label box, not only its centre, is tested, with a 3 px pad.
- **Open groups.** Expanded groups are not obstacles (`group-open` is skipped), but collapsed groups and cards are.
  The same model is used at every level.
- **Renderers.** WebGL and React Flow call the same function, so both are affected.

**Cause:** the coarse candidate set plus the "fewest obstacles" fallback.

### B. Dark dataflow badges inside a Focus (vite, File, `config.ts` focused)

**Reproduced in the code path.** The badges read "N in focus" (Edge Focus counts them as related) yet are drawn at
alpha 0.45, with their lines at 0.16.

**Two emphasis rules meet:**
- **Edge Focus / Focus mode** (`activeFocus`, `classifyFocusEdge`): related or context, by member relation id.
- **The older "selected node" dataflow rule** (`toReactFlowEdges`):
  - `muted = dataflow && a node is selected && no member's source or target IS a selected id`.
  - Focusing a collapsed **file group** selects the group id.
  - Most dataflow members start or end at symbols **inside** that file, not at the group id.
  - So they are muted although Focus counts them as related.
  - Members from module-level code start at the file node itself, so they match. That is why some dataflow badges of
    the same focus were bright (`dataflow ×61`) and others dark (`×38`, `×12`, `×3`).

**Cause:** the selection rule does not know about Focus. Only the dataflow kind is affected (control and aggregate
badges of other kinds have no selection mute).

**Theme.** Both the dark and the light theme apply the same alpha; the mismatch is theme-independent.

**Single vs Multi-Focus.** Both go through `activeFocus`, so both are affected the same way.

### C. Label density on whole graphs

**Audit of the current policy (both renderers):**
- Badges are drawn at **every** zoom.
- At zoom ≤ 0.2 they shrink to the count only (low-detail, hysteresis 0.2 / 0.25).
- Declutter hides a badge that covers a group header or a badge with more members; nothing else is hidden.
- Dataflow edge labels (not aggregates) appear only for selected or focused flows.
- WebGL badges scale with the world (10 px text at zoom 1). React Flow badges keep at least their screen size (the
  open item from P18-D).

**Fit-to-view zooms (P18-D live data):**

| graph | Symbol | File | Folder |
|---|---|---|---|
| demo-d2 | 0.42 | 0.50 | 0.52 |
| hono | 0.22 | 0.53 | — |
| query | 0.20 | 0.35 | — |
| typeorm | 0.18 | 0.49 | — |
| vite | 0.12 | 0.13 | — |

At these zooms the WebGL badge text is 1.2 – 5.3 px on screen: **not legible**. Yet vite File draws 449 badges and
Synthetic 650 File draws dozens across the cards.

**Collision-free does not mean readable.** These badges add visual weight without information the user can read.

**Siblings.** Labelled siblings between one node pair are spread by **fractions** of the route (slots 0, ∓0.14,
±0.28). On a 1,500 px route that is up to ±420 px apart, so related badges of one pair end up far from each other.

## 2. Pre-registration (written 2026-12-04T11:32+09:00, before any variant was measured)

### Placement variants (lab: `docs/p18/layout-lab/src/p18e-followup.ts`; the same states as P18-D)

| id | rule |
|---|---|
| **V0** | as shipped in P18-D |
| **V1** | V0, but when no coarse candidate is clear, a **fine scan** along the route (every 8 px of arc length over the range that keeps ENDPOINT_CLEAR from both ends) takes the clear position nearest to the preferred point. Only if none is clear does the old fallback apply. |
| **V2** | V1, with sibling slots as **arc-length offsets** (slot k → ±⌈k/2⌉ × 48 px around the preferred point) instead of fractions |

**Amendment (11:40, still before any measurement).** As first written, V2 could not keep siblings together. Its
coarse candidates still step by 0.1 of the route, so a sibling blocked by the badge before it jumps hundreds of px.

V2 is therefore defined as:
- slot offsets in px, as above;
- **for every label**, the nearest clear position by arc length: 8 px steps outward from the preferred point, within
  ±0.3 of the route length and the endpoint range;
- the old fallback when none is clear.

**Metrics per state** (world space; as P18-D):
- node collisions;
- badge-badge overlaps;
- declutter-hidden;
- off-path (> 2 px);
- not clear;
- pass time (ms);
- **sibling dispersion**: the distance between the centres of sibling badges of one pair (median, p90).

**Criteria**

| id | criterion |
|---|---|
| **A1** | V1 total node collisions < V0, and in no state more than V0 |
| **A2** | V1 overlaps and hidden: totals not more than V0 + 5 % |
| **A3** | off-path = 0 |
| **A4** | V1 pass time ≤ 16 ms per state and ≤ 2 × V0 on the largest states (vite, synthetic-650) |
| **S1** | V2 is adopted only if sibling dispersion (median over pairs) falls by ≥ 30 % vs V1, and node collisions, overlaps and hidden stay within V1 + 5 % (totals), off-path 0 |

### Badge visibility by zoom (density)

**Variants**

| id | rule |
|---|---|
| **D0** | as shipped |
| **D1** | below the legibility zoom, badges are drawn count-only (compact) |
| **D2** | below the legibility zoom, badges are **not drawn** unless they are selected, hovered, or related to the active Focus. At or above it: unchanged (D0). Export is unchanged (always every badge). |

**Legibility zoom.**
- The badge text is 10 px at zoom 1. A text below 6 px on screen is treated as not legible.
- So the threshold is **zoom 0.6**, with hysteresis: hide below 0.55, show again at ≥ 0.6.
- This is a policy value with a stated reason, not a tuned optimum.

**Metrics** (from the live scene at the fit zoom and at zoom 0.6 / 1.0, all 7 graphs):
- drawn badges;
- the share of the canvas covered by badge boxes;
- drawn badges with on-screen text < 6 px.

**Criteria**

| id | criterion |
|---|---|
| **C1** | at the fit view, no drawn non-focus badge has text < 6 px |
| **C2** | at zoom ≥ 0.6, exactly the D0 badges are drawn (no information lost when zoomed in) |
| **C3** | Focus-related and selected badges are drawn at every zoom |
| **C4** | placement is unchanged by the visibility rule: no new placement pass on zoom |

**D1 vs D2.** D1 fails C1 by construction: count-only text has the same height. It is listed to make that explicit.

## 3. Results

### A and S: placement search (lab, 7 graphs × 3 levels × 2 routings = 42 states; `raw/followup/lab-V0-V1-V2.json`)

| total over all states | V0 (P18-D) | V1 (fine fallback) | V2 (nearest, px slots) |
|---|---|---|---|
| node collisions | 137 | **48** | 75 |
| badge overlaps | 108 | 60 | 82 |
| declutter-hidden | 104 | 53 | 72 |
| off-path | 0 | 0 | 0 |
| not clear | 245 | 99 | 133 |
| max pass time (ms) | 9.97 | 6.64 | 7.58 |
| sibling dispersion (median of state medians, px) | 296 | 278 | 145 |

**Verdicts**

| id | result | verdict |
|---|---|---|
| A1 | 137 → 48; no state got worse | pass |
| A2 | overlaps 108 → 60, hidden 104 → 53 | pass |
| A3 | off-path 0 | pass |
| A4 | ≤ 16 ms on every state (max 6.64 ms) | pass |
| A4 | ≤ 2 × V0 on the largest states | **missed on 3 of 6**: vite Folder refined 2.58 ×, synthetic-650 Folder 3.5 × and 3.1 × (absolute 1.4 – 4.2 ms) |
| S1 | dispersion −48 % vs V1, but node collisions +56 % (75 vs 48) | **fail** |

**Decision**
- **V1 is adopted, with the A4 deviation recorded.**
  - The pass runs once per drawn state at rest, never per frame.
  - Its absolute cost stays ≤ 6.6 ms, against the 16 ms frame budget.
  - The ratio limit was set to catch a pathological slowdown, which this is not. It is still reported as missed.
  - `LABEL_SEARCH_DEFAULT = "fine"` in src/shared/edgeLabel.ts. Setting it back to "coarse" reverts the change.
- **V2 is not adopted.** Sibling dispersion stays as in P18-D. The details of one pair are reachable through P18-E's
  hover and Inspector instead.

**Live (demo-d2 Folder canonical, the reproduced state).**
- Labels overlapping a node: 1 → **0** of 10.
- The `dataflow ×2` badge now sits in the gap left of `orders` (screenshot `after/demo-d2-folder-canonical-zoom`
  vs before).

### B: Focus-related dataflow (live, vite File canonical, `config.ts` focused)

- **After:** 72 of 72 Focus-related badges are drawn at alpha 1, and 0 are muted.
- **Before:** the P18-D build does not expose label alpha. The review screenshot shows the dim `dataflow ×38`, `×12`,
  `×3`, `×2` and `×4` badges at the same camera.
- The after shot has the same composition (`after/vite-server-file-canonical-focus`).

### C: badge visibility by zoom (live, D2 as built, 7 graphs × 3 levels; `raw/followup/out-dens-*.json`)

D0 is the shipped rule, simulated on the same screen. "Near" is the view after zooming in at the centre to ≥ 0.6.

| graph | level | fit zoom | text px | D0 drawn | D0 ink | D2 drawn | D2 illegible | near zoom | near D0 / D2 | near = D0 | no new pass |
|---|---|---|---|---|---|---|---|---|---|---|---|
| demo-d2 | symbol | 0.421 | 4.2 | 8 | 0.30 % | 0 | 0 | 0.819 | 8 / 8 | yes | yes |
| demo-d2 | file | 0.498 | 5 | 10 | 0.54 % | 0 | 0 | 0.694 | 10 / 10 | yes | yes |
| demo-d2 | folder | 0.518 | 5.2 | 10 | 0.58 % | 0 | 0 | 0.722 | 10 / 10 | yes | yes |
| hono-context | symbol | 0.23 | 2.3 | 54 | 0.63 % | 0 | 0 | 0.623 | 6 / 6 | yes | yes |
| hono-context | file | 0.352 | 3.5 | 37 | 1.01 % | 0 | 0 | 0.685 | 36 / 36 | yes | yes |
| hono-context | folder | 0.352 | 3.5 | 37 | 1.01 % | 0 | 0 | 0.685 | 36 / 36 | yes | yes |
| query-client | symbol | 0.197 | 2 | 94 | 0.30 % | 0 | 0 | 0.746 | 20 / 20 | yes | yes |
| query-client | file | 0.351 | 3.5 | 61 | 1.63 % | 0 | 0 | 0.683 | 44 / 44 | yes | yes |
| query-client | folder | 1.33 | 13.3 | 2 | 0.68 % | 2 | 0 | 1.33 | 2 / 2 | yes | yes |
| typeorm-entity-manager | symbol | 0.182 | 1.8 | 104 | 0.27 % | 0 | 0 | 0.687 | 7 / 7 | yes | yes |
| typeorm-entity-manager | file | 0.487 | 4.9 | 27 | 1.42 % | 0 | 0 | 0.68 | 26 / 26 | yes | yes |
| typeorm-entity-manager | folder | 0.518 | 5.2 | 26 | 1.54 % | 0 | 0 | 0.722 | 25 / 25 | yes | yes |
| vite-server | symbol | 0.117 | 1.2 | 466 | 0.52 % | 0 | 0 | 0.86 | 27 / 27 | yes | yes |
| vite-server | file | 0.125 | 1.3 | 444 | 0.57 % | 0 | 0 | 0.66 | 38 / 38 | yes | yes |
| vite-server | folder | 0.125 | 1.3 | 444 | 0.57 % | 0 | 0 | 0.66 | 38 / 38 | yes | yes |
| excalidraw-scene | symbol | 0.225 | 2.3 | 47 | 0.52 % | 0 | 0 | 0.853 | 14 / 14 | yes | yes |
| excalidraw-scene | file | 0.305 | 3 | 45 | 0.90 % | 0 | 0 | 0.827 | 17 / 17 | yes | yes |
| excalidraw-scene | folder | 0.785 | 7.9 | 11 | 1.44 % | 11 | 0 | 0.785 | 11 / 11 | yes | yes |
| synthetic-650 | symbol | 0.506 | 5.1 | 103 | 5.40 % | 0 | 0 | 0.705 | 103 / 103 | yes | yes |
| synthetic-650 | file | 0.518 | 5.2 | 99 | 5.44 % | 0 | 0 | 0.722 | 99 / 99 | yes | yes |
| synthetic-650 | folder | 0.518 | 5.2 | 99 | 5.44 % | 0 | 0 | 0.722 | 99 / 99 | yes | yes |

**Verdicts**

| id | result | verdict |
|---|---|---|
| C1 | 0 illegible non-focus badges drawn at any fit view | pass |
| C2 | at the zoomed view, D2 draws exactly the D0 set in 21 of 21 states | pass |
| C3 | Focus at overview zoom: vite 72 related, 0 hidden by the zoom rule (3 by the existing declutter); demo 8 related, 0 hidden (2 by declutter) | pass |
| C4 | the placement pass count is unchanged by zooming, 21 of 21 | pass |

**What this changes for the user.**
- At the fit view of every graph except query Folder and excalidraw Folder (their fit zoom is ≥ 0.78), **no badge is
  drawn** unless it is selected or in Focus.
- One zoom step past 0.6 brings them back. Focus brings back the badges it concerns.
- D1 (count-only) was not built: it fails C1 by construction.
- This is a visible policy change, made so the overview shows structure first. If the user prefers badges in the
  overview of small graphs, the threshold is one constant (`BADGE_OVERVIEW_ZOOM` / `BADGE_LEGIBLE_ZOOM`).

### React Flow: the overview rule is not applied (decided after the E2E run)

- **The first build applied D2 in React Flow too**, through a CSS class. The React Flow `aggregate-inspector` E2E then
  could not click the `dataflow ×25` badge at the fit view: 18 / 19. P18-D scored 24 / 25 there.
- **Re-reading the registered reason:**
  - D2 rests on legibility: text below 6 px on screen.
  - React Flow badges keep at least their screen size (`max(1, 1/zoom)`, the P18-D open item), so their text stays
    10 px at every zoom.
  - The reason does not hold in React Flow, so the rule is **WebGL only**. The class was removed (`edgeDetail.ts`
    says why).
- This is a renderer difference, recorded as such. The test assertions were not changed.

### Not verified live

- The React Flow fallback for A / B / C. It uses the same shared functions, and C uses a CSS class, but no live probe
  ran in React Flow for the follow-up.
- The light theme. The changes are alpha / visibility rules, not colours.
