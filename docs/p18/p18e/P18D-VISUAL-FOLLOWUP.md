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

(appended after the measurements; see below)
