# Maintenance backlog (not release blockers)

Moved here from P24-C2; none of these was rewritten in P25.

| item | state |
|---|---|
| Legacy harnesses `focus-context`, `dataflow-motion`, `dataflow-release`, `wc-csp`, `wc-semantic`, `wc-hsz`, `wc-motion`, keyboard check of `wc-product` | stale or unresolved; CI run 48344129936 reports 8 failing legacy jobs. Classification: `docs/p24/P24-C2_RELEASE_GATE.md`. Not repaired; not claimed as passing |
| React Flow F6 interaction checks (QA-006/008/010/011) | WebGL-only geometry hook; unverified on React Flow |
| Unsaved editor buffer provenance | unit-tested only |
| Multi-root and Git submodule provenance | unit-tested only |
| Windows / macOS | Windows: P25 VSIX smoke (below) on one machine; macOS none; CI is Linux only |
| Large real projects, long-running resource use | not measured |
| Runtime cancellation (single 144-cycle observation) | cause unproven |
| Export button title reads "Exporting SVG" while a report or JSON export waits for the save dialog | pre-existing wording, not changed in P25 |
