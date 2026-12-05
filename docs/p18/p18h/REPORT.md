# P18-H — experimental A1 checkpoint

**Status: incomplete. B0 remains the product default; A1 is an opt-in comparison candidate, not an adopted improvement.** No real-screen comparison or affected E2E has established the requested UX improvement. A2 was not implemented.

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
- E2E not run: free memory measured 1,716 MiB after packaging, below the unchanged 2,250 MiB preflight. No Chrome, Edge, system, remote, terminal or Codex processes were terminated; no prior test process was positively identified as safe to stop.
- No actual B0/A1 screenshots, visual review or live regression; no claim of improvement. Fixed is the Auto default until that evidence exists.
- The review setting `cogic.experimental.semanticZoomPolicy` selects `fixed` or `adaptive`, defaulting to `fixed`; the new setting's live behavior remains unverified. After switching, change the camera zoom to apply the new policy.
- Validation continuation: regenerated demo-d1, hono-context and synthetic-650 graphs with the existing analyzer; ran the offline graph policy probe above. After adding the review setting, `npm run lint:all`, `npm run build:all`, the 19 Semantic Zoom unit tests, and `npm run package:vsix` passed. The VSIX was rebuilt with the new setting. During this continuation available memory was 1,267 MiB at preflight, below 2,250 MiB; actual screenshots, renderer/Inspector checks and E2E remain outstanding.
