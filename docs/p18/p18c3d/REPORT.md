# P18-C3D — node port orientation (lab)

## Verdict: **ORIENTATION_PARTIAL**

**Decided by the rule written before the experiment** (EXPERIMENT-PROTOCOL.md):
- The cheap policies O1 / O2 / O3 (and their member-row variants) **fail the screening**. They shorten edges but each
  breaks a bound on some tuning graph.
- The bounded route-aware policy **O4 qualifies** and **passes the new holdout** in canonical routing, but its
  **combination with refined routing fails on 3 of 5 tuning graphs**.

**Class two-column reassessment (§9):** run as pre-registered; **GEOMETRY_NOT_ADOPTED stands** (4 of 16 runs
improve).

**Product:**
- nothing integrated; no hidden option, no live run;
- default `canonical`;
- C3C's results and adoption criteria untouched;
- no merge, no Marketplace.

## Base

Branch `feat/p18c3d-port-orientation` from #97 (`7926e64`). Draft PR onto `feat/p18c3c-congestion-geometry`.

## Findings

1. **The fixed port side does cause detours.**
   - The fixture reproduces the reported case. Once switched, nodes entered from the far side lose their long
     wrap-arounds.
   - Canonical length falls 0.1–2.6 % on the tuning set and up to 10.7 % on the small anchor fixture.
   - 74–100 % of switched units really gain.
2. **The route engine already supports four sides; the port policy does not** (PORT-CONSTRAINTS.md).
   - Nodes have one side per (kind, direction).
   - Member rows can only use left / right without crossing other rows.
   - Expanded groups and class headers cannot use the bottom.
3. **The cheap estimate predicts a unit's own gain but not its side effects.** Through-node edges, own-row
   intersections or unrelated overlap rise on some graphs. That is why every cheap policy fails the screening.
4. **Route-aware verification (O4) removes the side effects and most of the gain.**
   - Length −0 … −1.5 %; refined through-node and crossings within ±1–3 %.
   - Cost 0.3–234 s per state in the lab.
   - On vite it fell back to O0 within budget.
5. **Refined routing absorbs most of what orientation achieves** in canonical routing. The refiner already reroutes
   those wrap-arounds.
6. **Member-row sides are the one strong lever** (post-hoc sensitivity, not used for the verdict).
   - On class-heavy graphs with refined routing:
     - through-node −4 … −25 %;
     - crossings −4 … −43 %;
     - own-row intersections −37 … −100 %.
   - The same policy hurts small graphs: through-node +14–24 %, unrelated overlap +25–87 %.
   - It is a candidate for a separate, pre-registered phase (INTEGRATION-RECOMMENDATION.md).

## Trade-offs

| policy | gain | cost / risk |
|---|---|---|
| O1 (card left / right swap) | length −0.0 … −3.8 % | own-row intersections can rise (hono); through-node edges rise on demo-d2 and typeorm-em |
| O2 / O3 (top / bottom, perpendicular) | slightly more length gain than O1 | more through-node edges (O3m datefns crossings +9.6 %); the top side is shared with dataflow ports |
| member swap (m) | own-row intersections −19 … −100 % | through-node +7 … +13 % on class graphs in canonical; unrelated overlap +20 % on query |
| O4 | strictly no regression in canonical | tiny gains; minutes per state in the lab; fails with refined |
| any orientation | — | IN / OUT side differs per node; readers depend on arrowheads (not measured) |

## Answers to the spec's questions

**Can a cheap orientation layer remove unnecessary detours?**
- In canonical routing, a little: −0.1 … −2.6 % length. Not without side effects unless each switch is verified,
  and verification is expensive.

**Four directions vs left / right only?**
- O2 / O3 add little over O1: 0–0.9 points more length reduction on the tuning set.
- They put more relations on the top / bottom borders that dataflow already uses.

**Node-level vs member-level?**
- Member-level matters far more on class-heavy graphs (own-row intersections), and is double-edged elsewhere.

**Is the cost bounded?**
- The cheap decision: yes (0.6–54 ms per state).
- The safe policy: no, as built (0.3–234 s).

**Does it fix C3C's two-column problem?**
- No. A right-column member still cannot reach the left legally, and orientation found 0–2 useful switches on the
  big classes.

## Verification

- **Hard constraints in every arm:**
  - positions and sizes unchanged (the same boxes object);
  - relation ids, kind, source / target and members unchanged (only the drawn side differs);
  - IN ≠ OUT for every unit;
  - same-card, dataflow-only and module handles untouched.
- **O0 reproduces the product routes exactly.** The orientation argument is a no-op when empty.
- **C3C's `c3c-shape` reproduces its stored results exactly** after the helper export, timings excepted.
- **No product code changed, so the 345 unit tests are unchanged.**

## Not done (by design or carried forward)

- **Not built:** a product prototype and live verification (§10), because the improvement is not meaningful.
- **Not measured:** readability with mixed sides.
- **Carried forward from C3C, not addressed (spec §10):**
  - the E2E suite updates;
  - the 650-node transition p95;
  - the swap frame GPU raster.

## Documents

| file | content |
|---|---|
| ORIENTATION-MODEL.md | layering, units, candidates, cost, decision, O4 |
| PORT-CONSTRAINTS.md | the current policy per node type, and the allowed sides |
| EXPERIMENT-PROTOCOL.md | reproduction commands, fixture, metrics, the full pre-registration |
| BENCHMARK-RESULTS.md | all arms on tuning, validation and holdout, the refined combination, readings |
| PERFORMANCE-ANALYSIS.md | decision and O4 cost, viability |
| CLASS-GEOMETRY-REASSESSMENT.md | §9 2×2 at four profiles |
| INTEGRATION-RECOMMENDATION.md | recommendation, the follow-up candidate, the integration plan if pursued |
| raw/ | every JSON run |
| (desktop) layout-playground/, screenshots/ | debug views (IN green / OUT orange, switched nodes teal), before / after |
