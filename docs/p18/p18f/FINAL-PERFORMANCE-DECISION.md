# Performance decision

**PERFORMANCE_PARTIAL** remains the research status: some experimental pointer and tessellation measurements improved, but none is selected as a product optimization. The P18-F overall T650 transition target ≤10 ms was missed; the final product candidate is P18-E behavior, not a claim that the target was achieved.

Paired T650: B0 rebuild p95 32.0/28.1 ms, A1 26.7/25.9, E1 28.0/24.6, A1+E1 24.2/24.3, A1+E1+C1+C2 23.4/21.8. Long-task and frame-gap results are in `raw/out-f1-transition-650.json`; these are CPU timing, not GPU execution timing. Experimental combinations are not the shipped candidate.

The cleaned product VSIX was independently re-run on T650: warm rebuild p95 26.0/26.5 ms, frame-gap p95 41.6/33.5 ms, long tasks 18/17. Its production sources are identical to P18-E; environmental variation means this is not an optimization comparison. The experiment-only rest diagnostic was removed, so the product probe recorded null for that diagnostic. `raw/out-f1-product-650.json`.

Vite Symbol/File B0 pointer p99 14.1/16.1 ms, C1+C2 2.1/2.4 ms, max 2.4/7.2 ms. At 1,266 edges and 68,027 segments p99 was B0 39.2/34.8 vs C1+C2 21.0/12.5 ms. Vite Folder historical B0 39.5 ms maximum full sync did not reproduce (17.3 ms on this run). Completed-sync totals in transition probes include multiple syncs and omit interrupted work; they are not equivalent to one complete index build.

The previously fixed TypeORM and Hono holdouts were exercised with the rejected FINAL combination and cannot be treated as independent holdouts for selection. The cleaned product re-run had TypeORM rebuild/gap p95 22.4/41.6 ms (3 long tasks) and Hono 3.0/8.5 ms (0 long tasks); each is one warm sample without paired warm baseline (`raw/out-f1-product-holdout-*.json`). No performance improvement is claimed for the P18-E product candidate. Architectural GPU interpolation and structural renderer work are deferred to a separately authorized P18-F2 feasibility review.
