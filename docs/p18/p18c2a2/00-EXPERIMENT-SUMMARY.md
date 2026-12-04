# P18-C2A2 — Direct coordinate compound layout and semantic force validation: summary

## Verdict: **LAYOUT_SELECTION_PARTIAL**

A candidate is selected: **Option A, guarded C5-lite**.

The verdict is PARTIAL rather than READY because these items are not verified:
- vite-scale runs of C4-Direct (out of memory) and ELK (timeout) failed;
- no live VS Code re-measure was done;
- Focus / Multi-Focus / Inspector / Auto SZ / root change were not scripted;
- timings are contaminated by a concurrent duplicate batch.

## Basis and scope

- **Base:** `research/p18c2a-layout-lab` @ `6cbe43f` (PR #91; P18-C1 = PR #90).
- **Branch:** `research/p18c2a2-direct-layout`. A draft PR goes onto #91's branch.
- **Product code, product `package.json` / lock, VSIX: unchanged.** Lab files only: `docs/p18/layout-lab`, plus
  `docs/p18/p18c2a2` and `P18_HANDOFF.md`.
- No merge, deploy, version change, telemetry, analyzer / contract / GT / scorer / relation-ID / trace change.
- **No user process was killed.**
- C2A materials are not overwritten. The C2A doc 03 erratum is recorded in 04 only.

## Report-head items

| item | result |
|---|---|
| **Packing loss** | Partly real. The raw simulation beats C0 on 5 / 6 graphs; most of it is lost at **group containment** (S3: +54 % / +77 % crossings on 650 / Hono), not at the row-major packer. (01) |
| **Direct-force effect** | C4-Direct beats C4-Order on crossings on 4 / 6 graphs per level. Area ×37–88 on 255+ node graphs. Compaction fixes the area but gives the crossing gain back on 4 / 6. Out of memory on vite. (02) |
| **fCoSE and ELK actually run?** | **Yes, both:** cytoscape 3.35.0 + cytoscape-fcose 2.2.0 (MIT); elkjs 0.12.2 (EPL-2.0). Separate lab package; product untouched; reproducibility 0 px. ELK routing never used. (03) |
| **Independent semantic-weight effect** | **None found.** Presets differ ≤ 14 pp, inside seed noise; none beats uniform on the holdout. Degree normalization (a count effect) is the strongest factor, with a length cost. (04) |
| **Best candidate** | **C5-lite (guarded hybrid).** Holdout query-client: Symbol −9.3 % crossings, −10.7 % through, −12.7 % length (area +24 %); File −33.8 % crossings, −26.5 % length. Never worse than C0 on crossings or through. ≤ 0.3 s up to 650 nodes. |
| **Best single result, 255+ nodes** | ELK RIGHT on Hono Symbol: −38 % crossings, −30 % through, −75 % bends, but +86 % area. |
| **Failures** | C4-Direct OOM on vite; ELK timeout on vite; fCoSE / C4-Direct seed instability (Hono fCoSE +7 … +192 %); C8 gap-gate float artefact (31.99 px); C8 cost bug, fixed; playground TypeError, fixed; timing contamination. (07) |
| **Recommendation** | **Option A** for P18-C2B: guarded C5-lite with new bends / area gates, sticky per-container orders, per-state cache, off the frame path, fallback B → C0. Option F (C5-lite + ELK) and an ELK-based Re-layout are follow-up research only. (07, 08) |
| **Integration risk and scope** | Small scope: an orders argument to `computeCanvasLayout`, a pure `relationOrder.ts`, no new dependency. Risks: modest gain; area / bends (new gates); alphabetical mental map; cost on vite-size graphs (budget → C0). |
| **Unverified** | See the list below. |

## Unverified items

1. **Live VS Code baseline** not re-measured. All numbers are from the lab, using the product layout and the P18-C1
   metric definition.
2. **Edge Focus, Multi-Focus, Inspector resize, Auto SZ, root change:** not scripted; argued from code (C2A 05).
3. **vite:**
   - C4-Direct and the weight factorial were not measured (OOM; the factorial was excluded before the run);
   - ELK DOWN / File / reproducibility not measured (timeout).
4. **Timings:** a duplicate earlier batch ran concurrently (my process; stopping it was refused by the permission
   classifier). Times may be inflated up to about 2×. Peak RSS and all layout metrics are unaffected (deterministic,
   checked).
5. **Quality after sticky steps** is not measured; only displacement and order are.
6. **The C2B bends / area thresholds** are proposals made after seeing the results; verify them on a new holdout.
7. **MSAGL** not run; no specific problem needed it.
8. **Carried over from C2A:**
   - the 47 vs 98 definitions were explained, not re-measured live;
   - the user's visual review of candidates has not happened.

**Open item kept:** P18-C1 650-node p95 frame time 25.8 ms vs the 10 ms target. Layout work must add no frame-path
cost.

## Experiment size

**1,064 layout rows**, all with hard constraints OK and the relation set equal, plus 26 reproducibility checks:
- 7 graphs:
  - tuning: demo-d1, demo-d2, synthetic-650;
  - validation: anchor-fixture, hono-context, vite-server;
  - **new holdout:** query-client, 429 nodes, fixed before any run;
- 7 candidate families: C0, C5-lite, C4-Order, C4-Direct, the weight factorial, fCoSE, ELK;
- Symbol and File levels;
- seeds 1–5 (1–3 on large graphs and at File level).

Plus:
- 130 stability rows (5 scenarios, 2 modes);
- 12 playground screenshots.

## Documents

| file | content |
|---|---|
| 01-PACKING-LIMITATION-ANALYSIS | RQ2, stage table S1–S5 |
| 02-DIRECT-COORDINATE-LAYOUT | RQ1, method, constraints |
| 03-LIBRARY-COMPARISON | RQ3, fCoSE / ELK setup and results, MSAGL |
| 04-SEMANTIC-WEIGHT-VALIDATION | RQ4, factorial, C2A erratum |
| 05-SEED-AND-GUARD-RESULTS | seeds, C5-lite guard, C8 selection (pre-declared + post-hoc) |
| 06-STABILITY-AND-SCALABILITY | RQ6, stability, peak RSS / time, timing caveat |
| 07-FINAL-CANDIDATE-SELECTION | 8 questions, options A–F, failures, scope split |
| 08-P18-C2B-IMPLEMENTATION-PLAN | Option A plan |
| `layout-playground/` | `index.html`, `playground2.js`, `data.js`: open `index.html` in a browser |
| `screenshots/` | 12 comparisons |
| `raw/` | `raw2/` JSON per (graph, family), `tables.md`, `stability2.json`, logs |

## Reproduce

From `docs/p18/layout-lab`:
1. `npm ci` (lab package only).
2. `node make-graphs.mjs` (needs the source repos).
3. esbuild `src/run2.ts`, `src/stability2.ts` and `src/playground2.ts`.
4. `./run2-all.sh`, then `node build/stability2.mjs`.
5. `PYTHONIOENCODING=utf-8 python analyze2.py`.
