# P18-G integration checkpoint

**INTEGRATION_PARTIAL** — integration ancestry and packaging were audited; full product verification and the three E2E fixes remain unverified. This is a checkpoint, not a final release or merge decision.

The product branch starts from #103 (`e0a098d`); included and excluded PR head ancestry is documented in `INTEGRATION-AUDIT.md`. No production routing default changed, no research algorithms were adopted, and no separate P19/P21 work was merged. Canonical remains the proposed default; refined and hybrid remain hidden review settings. The existing review VSIX has identical uncompressed entries to F1, and contains no layout-lab assets or libraries.

Three E2E harness changes address a covered but keyboard-accessible badge, P18-B external endpoint resolution in the Focus oracle, and a potentially collapsed parent hiding the trace-exit folder. Their targeted runs have not passed yet and their hypotheses must not be presented as resolved. The memory preflight prevented them from starting; the agent stopped its own waiting wrapper after free RAM stayed below threshold. The prior baseline's H2 ambiguity misses, 26ms-class transition rebuild and unverified light theme/fallback selection remain visible in the associated documents.

P18-G-specific light/dark, selection/revision, fallback/recovery, mixed-operation stress, actual WebGL regression and final full E2E are not complete. Existing P18-E/F1 evidence is linked in `INTERACTION-VERIFICATION.md`, `RENDERER-THEME-VERIFICATION.md` and `STRESS-RESULTS.md`; it is not treated as a new P18-G pass. The proposed merge sequence in `MERGE-PLAN.md` is for later review, not permission to merge.
