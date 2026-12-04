# Geometry validation

Before running, `EXPERIMENT-PROTOCOL.md` fixed progress samples 0, .1, .25, .5, .75, .9, 1 and a 0.5 screen-px centreline and 1° arrow-angle limit. `s1-bezier-check.ts` tests only same-ID, M/C routes whose inferred endpoint sides and both endpoint routes match the existing cubic route function; it samples 129 points per curve at each progress. Fixed zoom is taken from the Symbol snapshot. It linearly interpolates the endpoint controls and compares against recomputing the CPU cubic at linearly interpolated anchors. This is neither a capture of actual transition timing nor an independent port/anchor oracle.

| Graph | Cubics checked | Over 0.5px or 1° | Max centreline discrepancy | p95 discrepancy |
|---|---:|---:|---:|---:|
| synthetic-650 | 632 | 14 | 3.98px | 0.127px |
| demo | 9 | 4 | 30.12px | 30.12px |
| vite | 386 | 129 | 24.30px | 10.16px |

Sampled arrow tangent-angle discrepancy was zero for these side-matched cubics. Endpoint controls exactly matched the baseline cubic model before testing; centreline differences arise at intermediate points. No inference is made about actual stroke width, dashes, labels, card crossings, same-card routes, aggregation changes, NaN cases, or post-transition restore. The test supplies concrete counterexamples to naive index-wise interpolation; it does not show all more selective approaches fail. Raw examples and complete counts are in `raw/s1-*.json`.
