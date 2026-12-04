# P18-G integration checkpoint

**INTEGRATION_PARTIAL** ? aggregate-inspector and trace-exit pass their focused reruns; focus-context passed its latest rerun, with an earlier intermittent Trace assertion failure unresolved and full product verification is incomplete. This is not a release or merge decision.

The product branch starts from #103 (`e0a098d`); included and excluded PR head ancestry is documented in `INTEGRATION-AUDIT.md`. No production routing default changed, no research algorithms were adopted, and no separate P19/P21 work was merged. Canonical remains the proposed default; refined and hybrid remain hidden review settings. The existing review VSIX has identical uncompressed entries to F1, and contains no layout-lab assets or libraries.

The covered badge keyboard path passes 47/47 aggregate checks, with a separate pointer check retained. Expanding a collapsed ancestor allows trace-exit to pass 21/21, including its folder-root checks. The corrected Focus oracle passes both method-row checks; the latest full rerun is 57/57. The previous run was 56/57 because a Trace selection check reported idle instead of paused; its intermittent cause remains unverified. See `E2E-FAILURE-ANALYSIS.md` and raw results. The H2 ambiguity misses and 26ms-class transition rebuild remain known limitations.

P18-G-specific light/dark, selection/revision, fallback/recovery, mixed-operation stress, actual WebGL regression and final full E2E are not complete. Existing P18-E/F1 evidence is linked in `INTERACTION-VERIFICATION.md`, `RENDERER-THEME-VERIFICATION.md` and `STRESS-RESULTS.md`; it is not treated as a new P18-G pass. The proposed merge sequence in `MERGE-PLAN.md` is for later review, not permission to merge.
