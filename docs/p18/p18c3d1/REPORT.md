# P18-C3D.1 — targeted member port optimization

## Verdict: **MEMBER_PORTS_NOT_RECOMMENDED** (M1 and M2) → orientation research ends

Decided mechanically by the rule written before the run (`raw/PREREGISTRATION.md`, applied by
`docs/p18/layout-lab/judge-c3d1.py`).
- **C3D's ORIENTATION_PARTIAL is unchanged.**
- Nothing is integrated; the default stays `canonical`.
- No merge.

**In one paragraph.** Only member rows changed side; every other port kept the product policy.
- **The safe variant (M2) helps the class-heavy graphs a lot.** EntityManager: through-node −40 %, crossings −6.5 %,
  own-row 685 → 235. It improves 4 of 5 class-heavy graphs, within the 50 ms budget.
- **It still fails the safety bounds on one graph,** the orientation fixture: one more through-node edge (17 → 18,
  +5.9 %) and +2,574 px of unrelated overlap (bound 2,000 px).
- **The new holdout (pixi.js GraphicsContext) gave no evidence.** Its member relations never favoured the other side,
  so no row switched.

By the rule this ends the orientation research. The lead stays a documented backlog item.

## Base

Branch `feat/p18c3d1-member-ports` from #98 (`0805756`). Draft PR onto `feat/p18c3d-port-orientation`. Lab only.

## Arms (refined routing, product config)

| arm | definition |
|---|---|
| M0 | product sides |
| M1 | every member row takes its cheaper side (C3D cost model: stub-to-stub distance plus a wrap penalty; partners at their current side; ≤ 3 sweeps; hysteresis 40 px / 5 %). Free cards, class headers, files, folders and groups never change. |
| M2 | M1 plus cheap safety checks |

**M2 safety checks** (no routing runs):
- (a) a minimum estimated gain of max(80 px, 15 %);
- (b) foreign-obstacle crossings must not rise, and (c) own-card re-entries must not rise. Both are tested on the
  straight stub-to-stub segments of the row's relations against the routing obstacle index;
- (d) a 50 ms budget per state, with fallback to M0.

## Results (refined, against M0)

| graph | arm | rows switched | decide ms | through | crossings | own-row | unrelated overlap | length | bounds | improvement |
|---|---|---|---|---|---|---|---|---|---|---|
| typeorm-entity-manager | M1 | 32 | 3.74 | -54.5 % | -14.8 % | 685 → 85 | +0 px (+0 %) | +3.1 % | **no** | yes |
| typeorm-select-qb | M1 | 48 | 4.85 | +1.9 % | -16.3 % | 990 → 305 | +0 px (+0 %) | +0.7 % | yes | yes |
| excalidraw-scene | M1 | 12 | 0.84 | -2.2 % | -2.2 % | 70 → 33 | +41,435 px (+5 %) | -0.2 % | yes | yes |
| query-client | M1 | 25 | 3.95 | -4.2 % | -3.6 % | 444 → 280 | +29,521 px (+13 %) | +0.5 % | **no** | yes |
| anchor-fixture | M1 | 5 | 0.32 | -25.0 % | -24.7 % | 17 → 9 | +0 px (+0 %) | -6.7 % | yes | yes |
| orientation-fixture | M1 | 3 | 0.11 | +23.5 % | +4.2 % | 0 → 0 | +4,020 px (+25 %) | -0.9 % | **no** | no |
| demo-d2 | M1 | 1 | 0.34 | +0.0 % | +0.0 % | 0 → 0 | +0 px (+0 %) | -0.4 % | yes | no |
| hono-context | M1 | 10 | 0.92 | +0.4 % | +2.7 % | 58 → 47 | -23,386 px (-12 %) | -0.8 % | **no** | no |
| datefns-format | M1 | 0 | 0.1 | +0.0 % | +0.0 % | 0 → 0 | +0 px (+0 %) | +0.0 % | yes | no |
| vite-server | M1 | 40 | 7.41 | -0.4 % | +0.3 % | 815 → 635 | +95,570 px (+0 %) | -0.0 % | yes | yes |
| pixi-graphics | M1 | 0 | 0.06 | +0.0 % | +0.0 % | 0 → 0 | +0 px (+0 %) | +0.0 % | yes | no |
| typeorm-entity-manager | M2 | 19 | 20.03 | -39.7 % | -6.5 % | 685 → 235 | +0 px (+0 %) | +2.1 % | yes | yes |
| typeorm-select-qb | M2 | 28 | 26.03 | -4.3 % | -4.3 % | 990 → 657 | +0 px (+0 %) | +0.4 % | yes | yes |
| excalidraw-scene | M2 | 1 | 6.94 | -0.9 % | +0.2 % | 70 → 66 | -30 px (-0 %) | -0.1 % | yes | no |
| query-client | M2 | 10 | 12.54 | -2.3 % | -1.0 % | 444 → 353 | +913 px (+0 %) | +0.1 % | yes | yes |
| anchor-fixture | M2 | 5 | 0.55 | -25.0 % | -24.7 % | 17 → 9 | +0 px (+0 %) | -6.7 % | yes | yes |
| orientation-fixture | M2 | 1 | 0.29 | +5.9 % | +3.0 % | 0 → 0 | +2,574 px (+16 %) | -0.2 % | **no** | no |
| demo-d2 | M2 | 1 | 0.26 | +0.0 % | +0.0 % | 0 → 0 | +0 px (+0 %) | -0.4 % | yes | no |
| hono-context | M2 | 3 | 2.82 | -2.7 % | -0.6 % | 58 → 48 | -730 px (-0 %) | -0.1 % | yes | no |
| datefns-format | M2 | 0 | 0.15 | +0.0 % | +0.0 % | 0 → 0 | +0 px (+0 %) | +0.0 % | yes | no |
| vite-server | M2 | 9 | 41.75 | -0.5 % | -0.1 % | 815 → 776 | -2,457 px (-0 %) | -0.0 % | yes | no |
| pixi-graphics | M2 | 0 | 0.06 | +0.0 % | +0.0 % | 0 → 0 | +0 px (+0 %) | +0.0 % | yes | no |

- **M1:** bounds on every graph: False; class-heavy graphs improved: 5 / 5; holdout: True; budget: True → **MEMBER_PORTS_NOT_RECOMMENDED**
- **M2:** bounds on every graph: False; class-heavy graphs improved: 4 / 5; holdout: True; budget: True → **MEMBER_PORTS_NOT_RECOMMENDED**

**M2's filter** (M1 switches → kept):

| graph | M1 switches | kept | dropped for small gain | dropped for foreign crossings | dropped for own-card re-entry |
|---|---|---|---|---|---|
| typeorm-em | 32 | 19 | 6 | 7 | 0 |
| typeorm-select-qb | 48 | 28 | 6 | 14 | 0 |
| excalidraw-scene | 12 | 1 | 10 | 1 | 0 |
| query | 25 | 10 | 12 | 3 | 0 |
| anchor | 5 | 5 | 0 | 0 | 0 |
| fixture | 3 | 1 | 2 | 0 | 0 |
| hono | 10 | 3 | 6 | 1 | 0 |
| vite | 40 | 9 | 28 | 3 | 0 |
| demo-d2, datefns, pixi (holdout) | 1 / 0 / 0 | 1 / 0 / 0 | — | — | — |

## Reading

**1. Member-only switching is the effective part of orientation.** Without card or group switches, M1 improves all
5 class-heavy graphs: EntityManager through-node −54.5 %, select-qb crossings −16 %, own-row −37 … −88 %. It does this
in ≤ 7.4 ms (vite).

**2. Its failures are unrelated overlap and small graphs:**
- query +13 % unrelated overlap;
- the fixture +23.5 % through-node;
- hono crossings +2.7 %;
- typeorm-em length +3.1 %, just over the bound.

**3. M2's checks remove most of these side effects:**
- query and hono pass;
- the gains shrink, but EntityManager, select-qb, query and anchor still improve;
- decisions stay ≤ 42 ms (vite).

**4. One fixture relation still breaks the bound.** The cheap straight-segment check cannot foresee what the refined
router does with the switched row's relation. With refined routing, that relation then crosses one more card and
overlaps an unrelated bundle.

**5. The holdout did not exercise the policy.** GraphicsContext's member relations stay on the side they already use,
so this is "no harm", not evidence of benefit.

**6. Length is the price on the strongest case.** typeorm-em gets 2.1 % longer for −40 % through-node edges (M2):
the rows now leave towards their partners and route around neighbours instead of across the card.

## Cognitive cost (not measured; not part of the verdict)

With member switching, rows of one class leave on both sides, so IN and OUT are no longer readable from the side; only
the arrowheads tell them apart. The before / after images (desktop `screenshots/`) show it on EntityManager. Whether
readers accept this is a user-review question; geometry cannot answer it.

## Final recommendation (for P18-D / E / F / G)

1. **Close the orientation track.**
   - Port sides stay on the product policy: control left → right, dataflow top → bottom, member rows left / right.
   - The routing contract of FINAL-ROUTING-DECISION.md (C3C) is unchanged and is the basis for the next phases.
2. **Backlog, not pursued.** "Member rows leave towards their partners", with M2's cheap checks:
   - **Evidence:** strong gains on class-heavy graphs; one small-graph violation in this run; no holdout evidence.
   - **If ever reopened, it needs:** a class-centric holdout that actually exercises it; a guard on unrelated overlap
     against the refined result; and a user review of mixed-side classes.
3. **Carried forward unchanged from C3C** (not addressed here, per scope):
   - the E2E suite updates (Auto Semantic Zoom);
   - the 650-node transition p95 (27.1 ms);
   - the swap-frame GPU raster;
   - the vite swap frame (39 ms).
4. **Default stays `canonical`.** Refined routing remains ready for the user's visual review (C3C).

## Reproduction

```sh
cd docs/p18/layout-lab
node make-graphs.mjs pixi-graphics          # the holdout (pixi.js ES modules in webview-ui/node_modules)
esbuild src/c3d-orient.ts --bundle --platform=node --format=esm --outfile=build/c3d-orient.mjs
ARMS=M0,M1,M2 REFINE=M0,M1,M2 SVG=1 TAG=c3d1 node build/c3d-orient.mjs typeorm-entity-manager typeorm-select-qb excalidraw-scene query-client anchor-fixture orientation-fixture demo-d2 hono-context datefns-format vite-server pixi-graphics
mv raw-c3d/orient-c3d1.json raw-c3d1/ && python judge-c3d1.py
```
