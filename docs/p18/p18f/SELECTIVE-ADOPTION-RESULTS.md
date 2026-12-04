# P18-F1 selective candidate decisions

No experimental candidate is enabled in the product candidate; its production sources are restored to P18-E `bfd60cc`. The original experimental implementation is preserved in commit `9434e5e`, with its switches and raw data, and can be inspected without putting it in the product build.

| Candidate | Decision | Evidence |
|---|---|---|
| A1 | Not adopted | In the new paired T650 runs rebuild p95 was 26.7/25.9 ms versus B0 32.0/28.1; an earlier paired run included A1 41.7 ms versus B0 23.2. The direction is not consistent across all runs. Reuse matched fresh tessellation in 1,000 offline changes and 61,946 live transition edge recalculations, but controlled-GC lifecycle and complete port/pixel/dispose verification remain open. |
| E1 | Rejected as written | `sqrt(dx*dx+dy*dy)` overflowed at 1e200 and underflowed at 1e-200 where `hypot` remained finite and nonzero, changing normals and length. The measured ordinary-coordinate CPU improvement does not override that difference. |
| C1+C2 | Not adopted | Vite transition pointer p99 improved, but actual current-edge samples returned no hit while the index was dirty, with no explicit interaction-restriction indication. Large-state p99 also remained above target. Transient click, Inspector and revision scenarios remain incomplete. |
| A2, B1, C3, D1 | Not adopted | Existing A2/B1 results did not justify adoption; C3 increased false ambiguity; D1 alone did not materially improve the Vite Symbol/File pointer p99 (`out-hit-vite2.json`). No new search was performed. |

The S5 combination (A1+E1+C1+C2) is not a product candidate because its constituent safety conditions fail or remain unproven. Performance and correctness details are in the neighboring documents and raw JSON. This is a conservative non-adoption, not a finding that A1 necessarily corrupts geometry.
