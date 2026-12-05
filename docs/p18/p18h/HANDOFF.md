# P18-H final handoff

A1 is not adopted. Keep Fixed as the default; do not start A2 or change unrelated product behavior. PR #107 remains a draft research record and must not be merged or deployed as a product change.

`REPORT.md` records the final targeted comparison and live evidence. In isolated Fixed-policy check 48, main and #107 both passed with identical level/zoom and hysteresis results. A previous #107 failure after an Inspector test was not reproduced in the isolated run; its exact cause remains open.

The baseline Focus test reproduced the prior #107 `no second card` and dependent null-ID failures on the collapsed fixture. Baseline clear diagnostics show the Clear button worked, while the test's supposed empty-background click focused a folder; the subsequent Esc check was not isolated. A targeted #107 Focus rerun was stopped by the existing in-run memory guard before the checks. Multi-Focus and independent empty-background/Esc behavior remain unverified; do not mark them passed or attribute a product regression without a controlled comparison.

Raw outputs and screenshots are in this directory. The user authorized starting P18-H tests below the prior start preflight for the live continuation; the 500 MiB in-run guard remained enabled. Chrome, Edge and required processes were preserved.
