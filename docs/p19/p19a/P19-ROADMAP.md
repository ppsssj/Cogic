# P19 — roadmap after P19-A (proposals; nothing here is approved or started)

**P19-A delivered:**
- a standalone metric engine with tests;
- definitions fixed before measurement;
- validation on 5 OSS projects.

**Findings that shape what comes next:**
1. **Cogic's File graph is a use graph, not an import graph.**
   - Precision against imports is 0.92 – 0.99.
   - Every extra edge is a real call through a value from another file's API.
   - No false dependency was found.
2. **Value reads are not recorded** (constants, singletons read as values). Fan-in of such files is undercounted and
   a few cycles are missed.
3. **Type relations dominate cycle counts.** A cycle report without a stated policy is misleading.
4. **The analyzer is the cost** (typeorm 299 s for the whole project). The metrics themselves cost ≤ 150 ms.

## Proposed next steps (each needs the user's go-ahead)

| id | proposal | depends on | risk / conflict |
|---|---|---|---|
| **P19-B** | **Whole-project graph source.** Decide how the extension obtains a whole-project graph: a background pass with the existing analyzer and cache; incremental per changed file. Measure memory and time in the extension host. | — | Touches the extension host (not the analyzer logic). Must not collide with P18-E/F/G canvas work. |
| **P19-C** | **Analyzer coverage for value reads** (an optional `reads` relation, or folding into `references`), validated by R2 "other" going to ≈ 0. | user approval to change the analyzer | Changes graph output: snapshot tests and E2E counts move. Separate PR. |
| **P19-D** | **Read-only report** (an Inspector tab or a separate panel): per-unit fan-in / fan-out, relations, externals, SCC membership with the example cycle, with the policy shown. No colour scale, score or threshold. | P19-B | UI. Schedule after P18-E/F/G to avoid conflicts. |
| **P19-E** | **Import-graph view next to the use graph,** to show the difference: barrels, type-only imports. | P19-B | — |
| **P19-F** | **Further metrics, each pre-registered:** Lakos levelization / CCD; propagation cost (MacCormack et al.); per-SCC "edges to cut" candidates (minimum feedback arc set is NP-hard, so heuristics, labelled as such). | P19-A engine | Must state what each does **not** say. |

## Not planned (by constraint)

- A composite "architecture health" score.
- Risk thresholds or red / green colouring of metric values.
- Abstractness / distance-from-main-sequence until the input supports them.
