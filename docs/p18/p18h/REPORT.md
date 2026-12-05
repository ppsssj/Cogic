# P18-H — experimental A1 checkpoint

## Final regression decision

**A1 is rejected for adoption; Fixed remains the default.** A2 research and additional algorithm work are out of scope. PR #107 remains a draft research record.

The baseline review VSIX was packaged at P18-G commit `1c5d6a8` (SHA-256 `6edc3db9af4de1247505dac69710765d1879e925fcf2b660def66b1e8744da6e`); `git diff 656c092 1c5d6a8 -- src webview-ui package.json package-lock.json scripts/package-vsix.mjs` is empty. The P18-H VSIX is from `94f835e`, whose product source is unchanged at `9650457`. Both were tested sequentially with the same 650-node fixture, renderer and harness. The in-run 500 MiB guard was kept.

| Check | Baseline main | #107 Fixed | Finding |
| --- | --- | --- | --- |
| 48 Auto/search, independently run | Pass | Pass | Same six recorded levels/zooms and two transitions per hysteresis band; `main` search hit and selection succeeded in both. The earlier #107 failure followed an Inspector test in the same session. Its exact cause is not established; it was not reproduced in isolated comparison. |
| Focus replacement | `no second card` | Same error in earlier #107 run | The collapsed fixture had one displayed code card. An equivalent P18-G theme run also recorded no second card. This test cannot exercise replacement in that state; no evidence of an A1 regression. |
| Multi-Focus | null ID | Same error in earlier #107 run | The test dereferences `B.id` after replacement failed to produce B: a cascading harness failure. Multi-Focus behavior itself remains unverified. |
| Focus clear | Fails after empty-canvas click | Failed in earlier #107 run | Baseline diagnostics show Clear button restored all edges and cleared focus. The supposed empty click selected the `src` folder and the following Esc check still had folder focus; the helper excludes group headers but not group bodies. The previous #107 run had intervening tests, so the failures are not an identical-state proof; separate empty-background and Esc behavior remains unverified. |

Baseline and #107 check 48 results: [main](raw/final-base-48.json), [#107](raw/final-pr-48.json). Focus diagnostics: [main](raw/final-base-focus.json), [earlier #107](raw/focus-1.json). Initial comparable #107 check 48 and Focus reruns, plus a baseline Focus attempt, were interrupted by the in-run memory guard; they are not product failures or passes. The successful baseline and #107 check 48 reruns reached minima of 532 and 569 MiB respectively. Targeted #107 Focus reruns were also guard-interrupted before the checks; no claim of a fully controlled Focus regression comparison is made.

## Live validation continuation

The user authorized attempting P18-H tests below the prior start preflight. The existing 500 MiB in-run guard remained active. All sessions ran sequentially on the packaged review VSIX; Chrome and Edge were not closed. The capture harness writes VS Code's actual `cogic.experimental.semanticZoomPolicy` setting and waits for the canvas to report it. It then records Fit, 12 wheel-in and 12 wheel-out inputs. Its `ok` only means that capture completed, not that an equal-camera comparison or a UX test passed.

Demo depth 1 completed both policies in a 703×784 canvas: 18 analyzed nodes/42 edges. On the return path both reached zoom **0.416822**, with B0 showing Symbol (12 displayed nodes/30 edges) and A1 File (10/17). [B0 screenshot](screenshots/demo-fixed-out10.png), [A1 screenshot](screenshots/demo-adaptive-out10.png). Pan positions differ (B0 x=42.62, y=91.41; A1 x=147.39, y=65.51), so these are equal-zoom, equal-size views, not identical camera/scene views. On the independent Fit captures B0 was Symbol at .4218 and A1 File at .4516; different projections and camera history make this an observed outcome, not a controlled same-camera causal comparison. On the sampled wheel path the small example is more abstract with A1, contrary to the requested direction; no visual UX improvement is established.

Synthetic 650 depth 3 captured B0's full input path and A1 through eight zoom-in inputs before the 500 MiB guard closed VS Code at 498 MiB. Fit captures show B0 Symbol at .4119 with 11 displayed nodes/130 edges, A1 File at .4005 with 10/128, from 650 analyzed nodes/1,266 edges. [B0 screenshot](screenshots/s650-fixed-fit.png), [A1 screenshot](screenshots/s650-adaptive-fit.png). These are collapsed representations, not a fully expanded 650-node rendering, and their camera positions differ. A1 entered Symbol on the third recorded zoom-in (.660); its return path was not captured.

Hono depth 2 was attempted twice; the guard closed the session during Generate at 493 and 476 MiB respectively. Neither attempt produced comparable screenshots. A subsequent Demo interaction run was similarly stopped at 482 MiB. These are harness guard stops, not observed product OOMs; no Hono, Inspector-resize or A1 recovery pass can be inferred from them.

A separate targeted Demo A1 session completed. At the File/Symbol hysteresis band (.4552–.5690), 12 alternating wheel inputs between .51218 and .51789 produced zero level changes from Symbol. Opening Inspector reduced canvas width from 703 to 365 px with the same reference, thresholds, zoom and Symbol level; this tests opening, not dragging the divider. After a filter click the reference changed as expected for a changed graph, while camera zoom also moved from .51218 to .42525 and the level changed to File; this observation cannot isolate the cause. Subsequent WebGL → React Flow → WebGL switches retained the same adaptive reference, thresholds, zoom and File level. This is a single sampled sequence, not forced context-loss recovery under A1.

Existing packaged-product WebGL check 43 passed its 10 level round trips, group toggles, selection, renderer switch and forced context-loss recovery with a minimum of 648 MiB. Its analyzed 650 nodes produced only 10–11 displayed nodes. Existing checks 98 and 99 passed sampled filter/edge Inspector consistency and selected-relation fallback/retry, respectively. These ran the fixed default and do not establish adaptive behavior, Multi-Focus, complete transient-hit correctness or expanded-graph behavior. The captured result JSON files are in [raw](raw/).

In the existing Fixed-policy checks, Inspector check 31 passed including divider resize and stable layout. Auto/hysteresis/search check 48 **failed** at its search step with `no clickable card in view for the search step`; its overall assertion did not pass. The reason is not established as a product defect or a test-fixture limitation.

The existing Fixed-policy Focus suite completed with 10 checks passing and three failing. Single-node focus, preservation across semantic levels, and Trace suspension/resumption passed. Replacement failed with `no second card`; the following Multi-Focus check failed with a null ID, and the clear check also failed (`empty canvas click: 130/130; Esc: 2/2`). The graph was largely collapsed and the checks share state, so the evidence does not isolate product defects from fixture or cascading failures. Multi-Focus remains unverified. See [raw/focus-1.json](raw/focus-1.json).

Decision: keep B0 as default. Live small-graph evidence and the large-graph partial capture do not show that the fixed 20% global correction meets the requested UX; its graph-wide reference cannot distinguish a zoomed local region. A2 may be worth investigating only after controlled local-view and density evidence; it is not yet justified or designed. Remaining: Hono live comparison, equal camera positions and paths, divider dragging under A1, collapse/expand, Focus/Multi-Focus and forced fallback under A1, investigation of check 48, plus broader affected E2E. The low-memory guard failures must not be counted as passes.

**Status: incomplete. B0 remains the product default; A1 is an opt-in comparison candidate, not an adopted improvement.** The partial live comparison and affected E2E have not established the requested UX improvement. A2 was not implemented.

A1 computes a reference from the fully expanded filtered graph and a viewport snapshot, independent of current semantic projection, focus and user collapse state. A fit below 0.5 gradually increases the two coarse hysteresis bands, up to 20%; Symbol/Detail remains 1.40/1.60. The fixed thresholds are lower bounds, preserving their existing pixel-size floors, though those floors do not establish real text legibility. Thresholds remain ordered inside the 0.1–2.2 camera range. The shared controller evaluates a cached policy in constant time per zoom; changing its reference does not directly change level or camera. The existing WebGL anchor compensation remains in place.

The reference is recomputed for filtered graph or layout-profile changes; Root, Depth, Filter and Generate change the filtered graph as applicable, while Re-layout changes the profile. The viewport snapshot is renewed when graph identity (IDs/counts), workspace root or profile changes. Ordinary resize, Inspector resize, focus, collapse/expand and renderer switching leave it alone. A same-ID Generate recomputes geometry but keeps the viewport snapshot; suspended Trace/Runtime/Export retain the previous reference until normal view resumes. These integration behaviors are code-level expectations, not live verified contracts. Reference geometry is computed when A1 or pipeline profiling is enabled.

## Analyzer-graph policy comparison

The existing analyzer generated the three graphs and `graph-policy-probe.cjs` computed their fully expanded reference layouts at 1200×800. The same reference-fit zoom followed by the same zoom ladder was evaluated for B0 and A1. This is an offline policy calculation, not a rendered view; reference fit is not a measurement of the actual projected view's Fit command. Reference boxes include groups and are not rendered node counts.

| Graph | Analyzed nodes / edges | Resolved nodes / reference boxes | Reference bounds | Reference fit | A1 folder down/up | A1 file down/up | B0/A1 changes |
| --- | --- | --- | --- | ---: | --- | --- | --- |
| Demo depth 1 | 18 / 42 | 18 / 35 | 3748×2376 | .256 | .224/.292 | .449/.561 | 7/7 |
| Hono context depth 2 | 255 / 675 | 224 / 205 | 8960×6168 | .104 | .240/.312 | .479/.599 | 6/6 |
| Synthetic 650 depth 3 | 650 / 1266 | 354 / 363 | 10520×5856 | .100 (clamped) | .240/.312 | .480/.600 | 6/6 |

For the small demo, both policies start at File at reference fit, yet A1 raises the coarse boundaries, which can make abstraction occur earlier when zooming out. On the large graph both start at Folder and A1 delays entry to File and Symbol; at zoom 0.5 on the ascending ladder B0 has reached Symbol while A1 is still File. A global fit alone cannot distinguish a large graph overview from a locally enlarged region, and this candidate has no mechanism to reduce abstraction for small graphs. These observations do not establish whether the change is visually helpful or harmful. They are insufficient to adopt A1. A2 might distinguish local density, but actual visual evidence is needed before deciding that it is necessary or designing another formula.

## Arithmetic probe, not rendered fixtures

`node docs/p18/p18h/policy-probe.cjs` compares identical synthetic bounds and 1200×800 viewport under a fixed zoom sequence. It does not analyze a project, measure rendered node counts or validate UX.

| Reference bounds | Fit | A1 Folder down/up | A1 File down/up | B0/A1 round-trip transitions |
| --- | ---: | --- | --- | --- |
| 500×400 | 1.600 | .200/.260 | .400/.500 | 6/6 |
| 2400×1800 | .356 | .214/.279 | .429/.536 | 6/6 |
| 6000×6000 | .107 | .239/.311 | .479/.598 | 6/6 |

All four levels appear in this discrete walk. Hysteresis, invalid inputs, controller manual/suspension and renderer attach history are covered by unit tests, but this probe cannot establish that switching looks better or that local exploration is comfortable. Rendered card/text sizes, viewport resize behavior, transition cost, real fixtures and screen comparison are unmeasured. Existing P18-G synthetic results are historical and do not count as P18-H validation.

## Validation

- Semantic Zoom and projection unit tests: 36 passing.
- `npm run lint:all`, `npm run compile`, `npm run build:all`: passed. Vite emitted its large-chunk warning.
- `npm run package:vsix`: passed its lint/build and VSIX dependency verification.
- In the earlier continuation E2E was not run because free memory was 1,716 MiB. The later user-authorized live runs and their results are described above.
- The review setting `cogic.experimental.semanticZoomPolicy` selects `fixed` or `adaptive`, defaulting to `fixed`. The live harness observed both setting values. After switching, change the camera zoom to apply the new policy.
- Validation continuation: regenerated demo-d1, hono-context and synthetic-650 graphs with the existing analyzer; ran the offline graph policy probe above. After adding the review setting, `npm run lint:all`, `npm run build:all`, the 19 Semantic Zoom unit tests, and `npm run package:vsix` passed. The VSIX was rebuilt with the new setting. During this continuation available memory was 1,267 MiB at preflight, below 2,250 MiB; actual screenshots, renderer/Inspector checks and E2E remain outstanding.
