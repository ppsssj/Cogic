# P19-A — Architecture Health Foundation: report

**Status: FOUNDATION_PARTIAL.**
- The engine, its definitions, its tests and its cost are in place: F1 (with one recorded expectation correction),
  R4 and P1 pass.
- The pre-registered precision bar **R1 ≥ 0.95 was missed on 4 of 5 projects** (0.916 – 0.933). The reason is fully
  categorised: every unexplained edge is a real use dependency outside the import graph (below).

## Branch and base

| item | value |
|---|---|
| base | P18-D, PR #100, branch `feat/p18d-edge-labels`, HEAD `e01b85876082455ed7c539aa80d017078a435212` |
| P18-D result recorded | LABELS_READY; draft, not merged, awaiting user review |
| branch | `feat/p19a-architecture-health` |

## What was built

**`src/architecture/architectureMetrics.ts`** is standalone and pure. Its input is a `GraphPayload` plus the
workspace root. It computes, per Symbol / File / Folder level:
- units and unit edges with relation counts;
- fan-in / fan-out (distinct units) and relIn / relOut (relations);
- internal relations and self-loops;
- external dependencies;
- Martin's instability (File / Folder only; null without edges);
- SCCs (iterative Tarjan) with one shortest example cycle;
- distributions;
- policies: default, value, type, withDataflow.

It has **no score and no thresholds.** It is not imported by any product code.

**Unchanged:** the analyzer, graph generation, WebGL, React Flow, Canvas, Inspector, Semantic Zoom. The diff adds
only `src/architecture/`, one test file and `docs/p19/`.

**Tests**
- `src/test/architectureMetrics.test.ts`: 4 tests (synthetic graphs; a 200,000-node ring; determinism);
- the hand-built fixture `fixtures/arch-fixture` with EXPECTED.json, written before the run.

**Lab** (`docs/p19/p19a/lab/`)
- `build-graph.mjs`: whole-project graph with the existing analyzer;
- `check-fixture.mjs`: F1;
- `validate.mjs`: R1 – R4, P1, policy variants, with a TypeScript import-graph oracle.

## Results (VALIDATION-RESULTS.md)

| project | files | R1 precision | R2 recall | R3 Jaccard | Cogic-only cyclic files | metric ms | heap MB |
|---|---|---|---|---|---|---|---|
| arch-fixture | 19 | 1.000 | 0.909 | 1.000 | 0 | 4 | 0.5 |
| hono | 189 | 0.925 | 0.796 | 0.516 | 0 | 42 | 4.2 |
| query-core | 23 | 0.924 | 0.822 | 0.929 | 0 | 17 | 7.5 |
| excalidraw element | 55 | 0.994 | 0.856 | 0.565 | 0 | 57 | 10.6 |
| vite (node) | 102 | 0.933 | 0.835 | 0.978 | 0 | 75 | 30.3 |
| typeorm | 496 | 0.916 | 0.900 | 0.952 | 0 | 147 | 15.9 |

## Key findings

- **R1 misses.** Every listed unexplained edge is a **method call through a value obtained from another file's
  API**, for example `client.getMutationCache().getAll()`.
  - 100 % of them are reachable through imports transitively.
  - No false dependency was found.
  - Cogic's File graph is a **use graph**, not an import graph.
- **R2 misses.**
  - Mostly barrels (re-exports), as expected.
  - The rest are imported **values that are read, not called.** The analyzer does not record those, so fan-in of
    constant / singleton files is undercounted.
- **R3.** Cogic never reports a cycle the import graph lacks. Import cycles Cogic misses run mostly through barrels or
  type-only imports.
- **Policy matters.** Type relations double or quadruple cycle membership (typeorm 218 vs 102 value-only; hono 16 vs
  4).
- **Large SCCs exist in mature projects** (vite 88 / 126 files, typeorm 216 / 496). That is structure, not a verdict.
- **Cost.** The metrics take ≤ 150 ms; the analyzer pass is the cost (typeorm 299 s).

## Metric accuracy vs code quality

Everything above concerns **accuracy**: does the metric reflect the code's dependency structure? Nothing in P19-A
says whether any project's architecture is good or bad. High fan-in, large SCCs and instability values are reported as
facts. METRIC-DEFINITIONS.md §7 lists what they do not mean.

## Deviations (VALIDATION-RESULTS.md)

1. The vite oracle scope was widened to `.d.ts` files in the workspace; type-test folders were excluded; everything
   was re-run.
2. One EXPECTED.json value was corrected (barrel unit).
3. Post-hoc categorisations are labelled as such.

## Open questions for the user

1. Should a future product view show the **use graph** (current), an **import graph**, or both side by side?
2. May P19-C change the analyzer to record **value reads**? It would move graph outputs and E2E counts.
3. Which **default policy** should a report use: all relations, or value relations only, with types as an option?

**Next:** P19-ROADMAP.md (proposals only; nothing started). No product integration, merge or deploy without your
approval.
