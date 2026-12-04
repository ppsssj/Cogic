# P18-F verification checkpoint

The fixed protocol is in [EXPERIMENT-PROTOCOL.md](EXPERIMENT-PROTOCOL.md). These are interim results, not a final selection or release verdict.

On the same 650-node fixture and review window, three warm B0 transition rebuild p95 values were 30.7, 28.3 and 26.4 ms; FINAL (A1 + E1 + C1 + C2 + C3) was 26.6, 29.2 and 27.4 ms. The 10 ms criterion was missed. Frame-gap p95 was 41.6–41.7 ms in both, and long-task counts were 23/20/19 versus 19/17/23; the latter is not a consistent improvement. These are CPU timings and frame gaps, not GPU execution times. The settled routes were exact by the debug route-mode count, but that does not establish endpoint correctness on every transition frame. Raw: `raw/out-final-tr-650.json`.

On vite Symbol↔File, FINAL pointermove p99 was 2.7/2.2 ms and max 4.8/3.5 ms versus B0 14.3/13.2 and 17.6/20.4 ms. FINAL improves this workload but misses the registered p99 ≤1 ms and one max ≤4 ms. No stale entry was reported after settling. Raw: `raw/out-final-hit-vite.json`.

In the demo's six fit/zoom states, FINAL achieved the measured H1, H2 and H3 samples. For oracle distance gaps greater than 1 px, FINAL reported 59 ambiguous hits out of 1,417 eligible samples, versus 6 in the paired B0 run with the same sample counts. C3 widens the indexed-polyline ambiguity threshold by 0.4 world units and produces additional false ambiguity; it cannot be adopted on this evidence. Raw: `raw/out-final-acc-demo.json` and `raw/out-b0-acc-demo-paired.json`.

All seven accuracy fixtures completed: H1 and H3 passed in all 42 fit/zoom states; H2 passed wherever samples were present, while two Query Folder states had none. An extended H4 probe verified both group state changes and restoration on demo, Hono and vite; H1 passed before/after swap and both toggles. False ambiguity appeared in multiple fixtures. See the raw JSON and `probes/accuracy-summary.py`.

FINAL holdouts: TypeORM SelectQueryBuilder depth 1 rebuild p95 21.7 ms and gap p95 33.4 ms (three long tasks); Hono context depth 1 3.3 ms and 8.5 ms (no long tasks). These are single warm samples, with no paired warm B0 comparison.

The 650-node 30-round-trip soak returned to 1,266 exact routes and zero stale entries in every sample. Live heap varied from 98.0 to 219.8 MiB, without forced GC; this does not establish leak freedom or the index-only memory criterion. A rapid retarget probe observed no clean-but-stale index in 35 sampled states, but did not verify actual hover results while dirty. Full hit build accounting, index-only memory, per-frame geometry, scheduler/revision and transient hover correctness remain open.

Build, lint and 363 unit tests passed with experimental defaults disabled. React Flow E2E: export canonical/refined 52/52 each, trace-steps 20/20; aggregate-inspector 24/25, focus-context 55/56 and trace-exit 18/19, each with the same respective failure recorded in a P18-E comparison. The test wrapper masks failures in its exit codes; raw log is included. No candidate is selected for default use. See [HANDOFF.md](HANDOFF.md) for the current checkpoint and execution paths.
