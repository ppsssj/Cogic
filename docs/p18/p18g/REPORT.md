# P18-G integration checkpoint

**INTEGRATION_PARTIAL** ? aggregate-inspector and trace-exit pass their focused reruns; focus-context passed its latest rerun, with an earlier intermittent Trace assertion failure unresolved and full product verification is incomplete. This is not a release or merge decision.

The product branch starts from #103 (`e0a098d`); included and excluded PR head ancestry is documented in `INTEGRATION-AUDIT.md`. No production routing default changed, no research algorithms were adopted, and no separate P19/P21 work was merged. Canonical remains the proposed default; refined and hybrid remain hidden review settings. The existing review VSIX has identical uncompressed entries to F1, and contains no layout-lab assets or libraries.

The covered badge keyboard path passes 47/47 aggregate checks, with a separate pointer check retained. Expanding a collapsed ancestor allows trace-exit to pass 21/21, including its folder-root checks. The corrected Focus oracle passes both method-row checks; the latest full rerun is 57/57. The previous run was 56/57 because a Trace selection check reported idle instead of paused; its intermittent cause remains unverified. See `E2E-FAILURE-ANALYSIS.md` and raw results. The H2 ambiguity misses and 26ms-class transition rebuild remain known limitations.

P18-G-specific light/dark, selection/revision, fallback/recovery, mixed-operation stress, actual WebGL regression and final full E2E are not complete. Existing P18-E/F1 evidence is linked in `INTERACTION-VERIFICATION.md`, `RENDERER-THEME-VERIFICATION.md` and `STRESS-RESULTS.md`; it is not treated as a new P18-G pass. The proposed merge sequence in `MERGE-PLAN.md` is for later review, not permission to merge.

## Final closure evidence

**INTEGRATION_PARTIAL** remains: full React Flow E2E passed 249/249 (52/52 canonical export, 52/52 refined export, 20/20 trace steps, 47/47 aggregate, 57/57 focus, 21/21 trace exit). Focus has two consecutive passing runs after an earlier intermittent `idle` result; the cause of that observation is not established. Earlier unit tests passed 363/363, lint and strict build passed.

A keyboard-selected WebGL relation and its Inspector were preserved across context-loss fallback to React Flow and recovery. Expanded synthetic 650 displayed 363 nodes and 1,266 edges; ten level round trips and renderer recovery passed. Rapid level changes, group toggles, Focus, node hit and Generate checks passed. A sampled canonical/refined/filter check found no stale IDs among 18 initial and 292 restored hits, but had no hits during the filtered intermediate state and did not prove transient revision correctness. See `INTERACTION-VERIFICATION.md` and `STRESS-RESULTS.md`.

Still required for readiness: selected-edge hit/Inspector correctness throughout concurrent route refinement, filter, Generate and collapse changes; wider lifecycle, event listener, cancellation, webview disposal and retained-memory evidence; and the remaining live feature regression. Limited unforced-GC samples cannot establish leak freedom. Product source and VSIX remain unchanged. H2 boundary errors and the 26ms transition cost remain known limitations. No merge or deployment is authorized.
