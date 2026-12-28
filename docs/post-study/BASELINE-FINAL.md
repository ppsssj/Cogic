# Development baseline before the survey-based redesign (HEAD of `feat/post-study-preparation`)

Purpose of this stretch: a stable, documented baseline - not a release candidate. No main merge, no default-policy change, no version change, no Marketplace, frozen v0.3.0 and research results untouched. Machine for every number: the development PC (Windows 11, RTX 2060, 1900x1040 window); no claim against the lab PC numbers.

## 1. Large graph: what the "659 nodes" are, and where a D2 layer switch spends its time
**State.** The earlier "659 drawn nodes" figure (`docs/p18/audit`) is an older loose count. The recorded split for the 650-node project (`docs/p18/p18g/HANDOFF.md`, and this branch's formal run): **analysed 650 nodes / 1,266 relations; drawn all-open 363 nodes (297 cards + 66 groups) / 1,266 relations; File layer 66 nodes / 1,264 edges; Folder layer 10 nodes / 128 edges.** The 363-node results (`LARGE-GRAPH-FORMAL.md`) are kept as they were; they are the actual all-open state.

**Layer switch, 650 all-open, 3 repetitions per layer, same PC, same window** (`e2e/b7-adaptive/layer-switch-cost-split.mjs`; scene counters, per switch):

| switch to | worst frame fixed / D2 (ms) | long tasks fixed / D2 (ms) | edge rebuilds fixed / D2 | rebuild ms fixed / D2 | rest-state refines D2 (n, ms) |
|---|---|---|---|---|---|
| File | 83 / 116 (max 133) | 67 / 94 | 2 / 19 | 5 / 72 | 8, 69 |
| Folder | 55 / 89 | 57 / 86 | 3 / 22 | 19 / 115 | 1, 7 |
| Symbol | 58 / 81 | 51 / 65 | 2 / 21 | 4 / 114 | 8, 87 |
| Auto | 67 / 89 | 60 / 82 | 2 / 20 | 5 / 91 | 1, 6 |

**Where the time goes.** Fixed changes the level in two edge rebuilds (about 5 ms). D2 runs the level change as a transition: about 20 edge rebuilds of about 4-6 ms each (anchor 22-31 ms, mesh 8-39 ms, tessellation 8-9 ms, routing about 1 ms in total, the rest is graphics clearing/labels), and at the end 1-8 rest-state refine passes of 7-12 ms each (route refiner and label placement). Routing itself is not the cost (about 1 ms). Per-frame trace (`layer-switch-frame-trace.mjs`): the long frames are the first one or two frames of the transition (117 + 50-67 ms), where the data swap (build total 31-35 ms) and the first two rebuilds meet; the later transition frames and the refine passes are below 33 ms. Frame traces of the same switch on fixed also show 83 ms for File: the D2 extra is about 30 ms on a 7-frame event, not a sustained cost.
**Decision: no optimisation applied.** The extra is one transition-start hitch of about 30-50 ms above fixed per layer change; removing it would mean splitting the data swap from the first rebuilds or moving the rest-state refine to idle time - a change of the transition pipeline, and a profile of the webview process (this harness only reaches the workbench process, so the CPU profile was blind) would be needed first. Recorded as a known limit and a post-baseline candidate.
Not measured: texture/GPU memory; the layout versus projection split inside the data-swap frame.

## 2. Graph Debugger
- **Compare with a real observation** (`e2e/b7-adaptive/observe-compare-d2.mjs`; fixture `e2e/p22-runtime-observation/fixture.cjs`: begin -> middle -> finish, Start = begin(), End = finish(), stopOnEntry): "Observe Start-End", continue to Start, step and sample, Compare. Result on all three configurations (WebGL D2, WebGL fixed, React Flow D2): **Static + Runtime 2, Static Only 0, Runtime Only 0** - equal to the expected values (both static relations observed) - Unresolved observation relations 3, Candidate static edges 0, 3 stack samples, status Completed. Screenshot checked: the panel text and counts agree with the script reading.
- **Repo suites.** `MODE=graphDebugger` passes under D2 and fixed. `MODE=runtime`: both policies stop at the same step (waiting for a selected node after F5): the suite needs its own launch workspace and a code card at start - harness. `MODE=switch`: it hard-codes a Hono `getCookie()` card in React Flow Auto at start; under the current Auto the graph starts at File layer (no code card) - harness. `MODE=dapCanvas` fails in `pick` ("Missing node begin") on fixed too - harness (expects cards drawn at start). Equivalent checks written instead: `debugger-runtime-d2.mjs` (8/8, 3 configurations), `observe-compare-d2.mjs`, `renderer-switch-d2-smoke.mjs` (4/4), `MODE=fault` (3/3 fall back to React Flow).

## 3. Analysis, Cold / Warm, before and after COMP-S3
Same PC, same projects, v0.3.0 analyzer against HEAD, fresh process per series, 6 alternating repetitions, median [min-max] ms; warm = mean of calls 2-4 in the same process (`comp-s3-tools/coldwarm.cjs`, raw `coldwarm-runs.jsonl`):

| project | cold v0.3.0 | cold HEAD | warm v0.3.0 | warm HEAD | edges | payload |
|---|---|---|---|---|---|---|
| Hono cookie | 1521 [1484-1540] | 1491 [1466-1569] | 158 | 160 | 64 = 64 | 29.7 -> 35.0 KB (+18 %) |
| Hono hono-base | 1976 [1945-2077] | 1946 [1931-1962] | 526 | 531 | 166 = 166 | 70.0 -> 80.2 KB (+15 %) |
| demo checkout | 1002 [956-1018] | 968 [921-1098] | 82 | 80 | 42 = 42 | 21.2 -> 24.6 KB (+16 %) |

Cold and warm time are the same within the run-to-run range; relation sets and cache results were already shown identical (`COMP-S3-POST-STUDY.md`, ACC-02 12/12). The payload growth is 3.4-10 KB per graph, not measurable in time. **`sites[]` is not compressed** (no bottleneck).

## 4. React Flow, remaining items
- **Rapid repeated Wipe clicks: a real defect found and fixed** (commit 2b72971). A wipe taken over by a newer click of the same group was stopped without its cleanup, leaving the Hide clones in the DOM (4-11 ghosts after 8 clicks). The superseded wipe now clears its clips and runs its cleanup. After the fix: 8 rapid clicks -> same state as before, 7 more -> flipped, **0 ghosts**, canvas responsive (`reactflow-d2-rapid-reduced-smoke.mjs` 5/5); wipe smoke 4/4 and focus smoke 4/4 unchanged.
- **Reduced Motion** (the webview's `matchMedia('(prefers-reduced-motion: reduce)')` answered true by a page-script stub, because the Electron flag and the CDP emulation did not reach the webview frame): the wipe is skipped (0 clipped samples against 10 in normal mode), same parity and 0 ghosts.
- **Long class signature, real screen** (`long-class-signature-smoke.mjs`, fixture with a 60-character generic class and a long member): both renderers draw the card 312 x 361 world units, names end in an ellipsis, nothing overflows the card or the group (screenshots checked). Difference: the long member name is cut at "replaceAllEntitiesMatchingPred..." on WebGL and at "replaceAllEntitiesMat..." on React Flow.
- **Edge labels on React Flow:** two shown groups with Multi-Focus: 5 labels, 0 overlapping pairs. React Flow has no leader lines or tiered placement (WebGL only): recorded as a known visual difference.
- **State after renderer switch:** WebGL -> React Flow -> WebGL under D2: nodes and shown cards kept (4/4).
- **Edge fade during the wipe** is not implemented; functionally harmless: recorded as a known visual difference.

## 5. Checks at this HEAD
Host tests 665 passing, 0 failing; lint 0 errors (93 / 7 warnings = baseline). WebGL regression suites were not re-run after the React Flow only edits (`rfWipe.ts`, React Flow click zoom); those files are not on the WebGL path.
