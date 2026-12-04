# Edge correspondence at settled endpoints

`snapshot.mjs` records actual Webview Symbol and File route commands, and `classify.py` compares them. These are endpoint snapshots, not per-frame lifecycle traces. Counts overlap; stable ID and command signature are upper bounds on correspondence, not proof that aggregation membership, port side or intermediate geometry is stable.

| Graph | Symbol → File routes | Shared IDs | Same command topology | Different topology among shared | Pure translations among shared compatible | Symbol-only / File-only |
|---|---:|---:|---:|---:|---:|---:|
| synthetic-650, expanded | 1,266 → 1,264 | 1,264 (99.8% of Symbol) | 1,232 (97.3% of Symbol) | 32 | 0 | 2 / 0 |
| demo | 37 → 24 | 16 (43.2%) | 10 (27.0%) | 6 | 2 | 21 / 8 |
| vite | 884 → 663 | 594 (67.2%) | 578 (65.4%) | 16 | 24 | 290 / 69 |

Shared compatible routes that deform: 1,232 synthetic, 8 demo, 554 vite. Stable aggregate IDs: 0, 2, 380 respectively; changed aggregate IDs: 0, 14, 159. ID changes do not distinguish genuine membership changes from changes in aggregate representation. Source and target endpoint movement, anchor-side changes, same-card relationships, entering/exiting ghost lifecycle, and correspondence failures during intermediate frames were not classified independently. Per-class calculation cost and edge-weighted achievable speedup were not measured; multiplying the topology share by the tessellation share would overstate feasibility. Raw snapshots and classifier are retained.
