# P18-H — experimental A1 checkpoint

**Status: incomplete. B0 remains the product default; A1 is an internal comparison candidate, not an adopted improvement.** No real-screen comparison or affected E2E has established the requested UX improvement. A2 was not implemented.

A1 computes a reference from the fully expanded filtered graph and a viewport snapshot, independent of current semantic projection, focus and user collapse state. A fit below 0.5 gradually increases the two coarse hysteresis bands, up to 20%; Symbol/Detail remains 1.40/1.60. The fixed thresholds are lower bounds, preserving their existing pixel-size floors, though those floors do not establish real text legibility. Thresholds remain ordered inside the 0.1–2.2 camera range. The shared controller evaluates a cached policy in constant time per zoom; changing its reference does not directly change level or camera. The existing WebGL anchor compensation remains in place.

The reference is recomputed for filtered graph or layout-profile changes; Root, Depth, Filter and Generate change the filtered graph as applicable, while Re-layout changes the profile. The viewport snapshot is renewed when graph identity (IDs/counts), workspace root or profile changes. Ordinary resize, Inspector resize, focus, collapse/expand and renderer switching leave it alone. A same-ID Generate recomputes geometry but keeps the viewport snapshot; suspended Trace/Runtime/Export retain the previous reference until normal view resumes. These integration behaviors are code-level expectations, not live verified contracts. Reference geometry is computed only with pipeline profiling enabled, so regular B0 users incur no new layout computation.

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
- No actual B0/A1 screenshots, fixture experiment, visual review or live regression; no claim of improvement. The candidate remains hidden and fixed is the Auto default until that evidence exists.
