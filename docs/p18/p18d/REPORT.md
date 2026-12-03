# P18-D — edge labels, aggregation badges and semantic readability

## Verdict: **LABELS_READY** (placement adopted by the pre-registered criteria; user visual review pending)

- **Default routing:** `canonical`, unchanged. `refined` stays opt-in.
- **Not touched:**
  - relation ids, kinds, direction and members;
  - aggregation and counts;
  - routes and node positions;
  - Analyzer, Semantic Contract, GT and Scorer.
- No merge, no Marketplace. #93, #98 and #99 are not included.

## Base

- **Product branch:** `feat/p18d-edge-labels` from #97 `7926e64`, per spec §0. Draft PR onto
  `feat/p18c3c-congestion-geometry`.
- **#99's conclusion** (orientation research closed, port sides on the product policy) is recorded in the handoff.
  None of #98 / #99's code is included.

## What changed (product)

| file | change |
|---|---|
| `src/shared/edgeLabel.ts` (new) | `labelPointOnPath`: the label point on the **drawn** route, by arc length, exactly on the curve, with slots, candidates, end clearance and obstacle avoidance. `placeLabels`: one deterministic pass per state, with badges also avoiding earlier badges. Also `badgeSize` and `labelPairKey`. |
| `webview-ui/src/labelPlacementStore.ts` (new) | shared obstacles (per layout state); React Flow modes: **global** (export, the state pass) and **edge** (interactive: the siblings of a node pair placed together) |
| `webview-ui/src/webgl/scene.ts` | at rest, every badge and label placed by `placeLabels` and cached by key. Hover, focus, zoom and pan never re-place. The fixed 26 px lift of dataflow badges is removed. New `debugLabels()`, and `stats.labelPlacement`. |
| `webview-ui/src/components/routedEdge.ts`, `AggregateEdge.tsx`, `CanvasPane.tsx` | the drawn route's commands reach the badge or label (`useLabelPoint`); CanvasPane builds the label obstacles (drawn header widths) and the sibling slots (badges first) |
| `webview-ui/src/webgl/PixiGraphCanvas.tsx` | `__cogicWebglDebug.labels()` |
| `src/test/p18dLabels.test.ts` (new) | 5 tests |

## Answers to the spec

**1. The current implementation** (CURRENT-LABEL-AUDIT.md)
- **What is shown:**
  - control relations carry no label;
  - dataflow labels appear only on focus or selection;
  - aggregates show one badge per kind, `<kind> ×<n>` (distinct relation ids).
- **Where it goes:** the route function's point. Under refined routing that was the **canonical** point (a defect
  since C3A).
- **Declutter** hides badges covering headers or bigger badges.
- **React Flow and WebGL scale badges differently** when zoomed out.

**2. The policy** (LABEL-POLICY.md): per level and per case.
- No label on single relations.
- One badge per kind, never a mixed badge, so that relation count and kind count are not confused.
- Focus and Trace rules unchanged.

**3. Route-based placement vs the midpoint** (BENCHMARK-RESULTS.md)
- **Live, 7 graphs × 2 routings × 3 levels:**
  - node collisions 910 → 182;
  - badge overlaps 2,042 → 168;
  - declutter-hidden 1,346 → 171;
  - badges off their drawn route 830 → 13 by the coarse live check. All 13 are on vite canonical, and a fine
    re-check of vite Symbol / File finds 0. Before, badges were up to 1,891 px off.
- **The lab agrees** and meets every pre-registered criterion state by state.

**4. Stability and cost**
- One pass per drawn state: ≤ 8.4 ms live (vite 3–7 ms), ≤ 4.9 ms in the lab.
- Positions are identical after zoom / pan in every view, with no extra pass.
- Transitions keep the old point and place on the final frame.
- The refined swap moves the badges with their routes.

**5. Hidden information**
- Badges still hidden by declutter stay in the Inspector (and keyboard-reachable in React Flow).
- 171 remain hidden over 42 live views, against 1,346 before.

## Verification

| check | result |
|---|---|
| Unit tests | **350 passing** (345 + 5 new); lint and typecheck clean; strict build passes |
| Lab | 8 graphs × 3 levels × 2 routings; P2 meets every criterion against P0 on every state |
| Live | 7 graphs × 2 routings × 3 levels; stability under zoom / pan in every view |
| E2E export-viewport | **52 / 52** (canonical and refined) |
| E2E trace-steps | **20 / 20** |
| E2E focus-context (SZ off) | 55 / 56, same as #97 (a stale `external:` expectation; C3C) |
| E2E trace-exit (SZ off) | 18 / 19, same as #97 (`/src/app` folder not found; C3C) |
| E2E aggregate-inspector (SZ off, React Flow) | **24 / 25**, against **18 / 19 on #97** (rebuilt and run in a separate worktree) |

**aggregate-inspector**
- **#97** stops at clicking the `dataflow ×25` badge: covered by its sibling.
- **P18-D** passes that and the following steps, and stops at clicking `calls ×25` while `dataflow ×25` is selected.
- **Cause:** at the suite's zoom (≈ 0.2) React Flow badges are drawn ×1/zoom (≈ 5×), and the selected badge carries
  its focus text. That wide badge covers its sibling, and declutter hides the sibling. World-space placement cannot
  prevent a 5× screen-size floor.
- **Not a new regression** (the suite fails earlier on #97). The fix belongs with unifying badge scale between the
  renderers (open item).

## Unresolved, carried forward

- **Badge scale differs:** React Flow `max(1, 1/zoom)` vs WebGL world-space. It causes the remaining
  aggregate-inspector failure. Proposed for P18-G / P18-E: one badge scale policy for both renderers.
- **Interactive React Flow places per node pair, not state-wide.** Badges of different pairs may still overlap there;
  declutter applies.
- **From C3C, unchanged:**
  - the E2E suite updates (Auto Semantic Zoom, the stale `external:` expectation);
  - the 650-node transition p95 (P18-F);
  - the swap-frame GPU raster;
  - WebGL edge hit testing (P18-E).
- **Usability** is to be judged by the user from the screenshots (VISUAL-VERIFICATION.md).

## Documents

| file | content |
|---|---|
| CURRENT-LABEL-AUDIT.md | the implementation before P18-D, and measured problems |
| LABEL-POLICY.md | display policy, placement, stability |
| EXPERIMENT-PROTOCOL.md | commands, metrics, the pre-registration and its addendum |
| BENCHMARK-RESULTS.md | lab and live tables |
| VISUAL-VERIFICATION.md | screenshots and what to look for |
| raw/ | lab JSON, live JSON |
