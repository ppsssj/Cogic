# P19-A — validation results

**Protocol:** EXPERIMENT-PROTOCOL.md, fixed before any measurement.

**Graphs:** whole-project graphs built with the **unchanged** analyzer (`lab/build-graph.mjs`; test files excluded).

**Oracle:** the TypeScript compiler's import graph with a re-export closure (`lab/validate.mjs`).

**Raw data:** `raw/validate-<project>.json`, `raw/metrics-<project>.json`, `raw/fixture-check.json`,
`raw/r1-unexplained-categories.txt`. The graphs themselves (`lab/graphs/*.json`, up to tens of MB) are not committed;
rebuild them with `lab/build-graph.mjs`.

## Verdicts against the pre-registered criteria

| criterion | threshold | result | verdict |
|---|---|---|---|
| **F1** fixture = EXPECTED.json | exact | 14 / 15 as written. The one mismatch is an error in the expectation: the barrel `lib/index.ts` is a unit (fixtures/arch-fixture/EXPECTED-CORRECTIONS.md). Unit tests: 4 / 4. | **PASS with a recorded expectation correction** |
| **R1** precision vs import closure | ≥ 0.95 | fixture 1.00; excalidraw 0.994; hono 0.925; query-core 0.924; vite 0.933; typeorm 0.916 | **FAIL on 4 of 5 projects** (see the categorisation) |
| **R2** recall of direct imports | reported | 0.80 – 0.90 | reported |
| **R3** cyclic-file Jaccard | reported | 0.52 – 0.98 | reported |
| **R4** determinism | identical | identical on all 6 | **PASS** |
| **P1** metric cost, largest project | ≤ 1 s, ≤ 200 MB | typeorm 147 ms; the most heap was vite, 30.3 MB | **PASS** |

## Size and cost

| project | files | nodes | relations | analyzer build ms | metric ms (3 levels) | extra heap MB | deterministic |
|---|---|---|---|---|---|---|---|
| arch-fixture | 19 | 51 | 25 | 1,640 | 4 | 0.5 | True |
| hono | 189 | 1,923 | 4,825 | 11,724 | 42 | 4.2 | True |
| query-core | 23 | 710 | 1,861 | 4,858 | 17 | 7.5 | True |
| excalidraw-element | 55 | 1,719 | 12,021 | 15,445 | 57 | 10.6 | True |
| vite-node | 102 | 2,727 | 12,281 | 44,417 | 75 | 30.3 | True |
| typeorm | 496 | 5,315 | 24,028 | 298,893 | 147 | 15.9 | True |


- **Metric time** covers all three levels on an idle machine.
- **"Extra heap"** is heap after minus heap before (`--expose-gc`). It is approximate.
- **Analyzer build time** (reported, not judged) dominates by orders of magnitude: typeorm takes 299 s. That cost
  already exists in the analyzer; the metrics add milliseconds.

## Accuracy against the import oracle

|---|---|---|---|---|---|---|---|---|---|
| arch-fixture | **1** (10/10) | 0 | 0 | 0.9091 (10/11) | 1 / 0 / 0 | 1 | 5 / 5 | 0 | 0 of 0 |
| hono | **0.9245** (404/437) | 33 | 33 | 0.7964 (403/506) | 54 / 4 / 45 | 0.5161 | 31 / 16 | 0 | 12 of 15 |
| query-core | **0.9238** (97/105) | 8 | 8 | 0.822 (97/118) | 19 / 0 / 2 | 0.9286 | 14 / 13 | 0 | 1 of 1 |
| excalidraw-element | **0.9939** (328/330) | 2 | 2 | 0.856 (315/368) | 51 / 0 / 2 | 0.5652 | 46 / 26 | 0 | 17 of 20 |
| vite-node | **0.9333** (672/720) | 48 | 48 | 0.8352 (654/783) | 58 / 10 / 61 | 0.9778 | 90 / 88 | 0 | 2 of 2 |
| typeorm | **0.9163** (2354/2569) | 215 | 215 | 0.9003 (2339/2598) | 235 / 22 / 2 | 0.952 | 229 / 218 | 0 | 11 of 11 |


### R1: categorising every unexplained edge (required by the protocol)

**Edge counts.** All unexplained file edges were listed for hono (33), query-core (8) and excalidraw (2). For vite
(48) and typeorm (215) the first 40 were listed.

**Every listed edge has the same mechanism:**
- the relations are **`calls`** to a **method** of a class declared in the target file;
- the call is made **through a value obtained from another file's API**, without importing the target file.

**Examples**

| project | source → target | call | how the value is obtained |
|---|---|---|---|
| query-core | hydration.ts → mutationCache.ts | `client.getMutationCache().getAll()` | `client` is a `QueryClient` (imported as a type) |
| hono | adapter/aws-lambda/conninfo.ts → request.ts | `c.req.header(…)` | `c` is a `Context` |

**Additional checks**

| check | result | source |
|---|---|---|
| target reachable from the source through the import graph (any path length) | 100 % of the unexplained edges (hono 33 / 33, query-core 8 / 8, excalidraw 2 / 2, vite 48 / 48, typeorm 215 / 215) | `unexplainedTransitivelyImported` |
| relation kinds of the listed pairs | `calls` only (hono 45 relations, query-core 19, excalidraw 3, vite 65, typeorm 128) | `raw/r1-unexplained-categories.txt` |
| target nodes | external stand-ins: method symbols reached through member access, not resolved to the real node by `resolveExternalDuplicates`. At File level they land in the right file. | same |

**Interpretation.**
- These are real **use dependencies**: the source cannot run without that method's code.
- They are **not import dependencies.** The pre-registered oracle (direct imports plus re-exports) is narrower than
  what Cogic records. That is why R1 fails.
- **No unexplained edge points to a file unreachable through imports.** No false dependency was found.
- **Post-hoc only:** with transitive import reachability as the oracle, precision is 1.0 on all five projects. This
  is a reinterpretation, not a pass of R1 as registered.

**Consequence for design (P19-ROADMAP.md).** Cogic's File graph is a **use graph**, not an import graph. The two
answer different questions:
- "what does this file's code call?" (use graph);
- "what must be loaded to compile this file?" (import graph).

A product view must say which one it shows. A cycle in one is not necessarily a cycle in the other.

### R2: recall (the direct imports Cogic does not reflect)

| project | missed | via a re-export (barrel) | type-only import | other |
|---|---|---|---|---|
| hono | 103 | 54 | 4 | 45 |
| query-core | 21 | 19 | 0 | 2 |
| excalidraw | 53 | 51 | 0 | 2 |
| vite | 129 | 58 | 10 | 61 |
| typeorm | 259 | 235 | 22 | 2 |

**Re-exports.** Most misses are barrel files (`index.ts` re-exporting other files). Cogic attributes uses to the
declaring file, so the barrel has no use edge. This is expected and harmless for use analysis.

**"Other" (sample checked in the source).** Imported values that are **read, not called**:
- `COMPOSED_HANDLER` (a constant) in hono-base.ts;
- `isServer` wrapped in an arrow in query-core environmentManager.ts;
- `focusManager.subscribe(…)` in queryClient.ts, a call on an imported singleton.

The analyzer records no relation for plain value reads. The singleton case is a call whose target was not attributed
to focusManager.ts. **This is the analyzer's known coverage limit (CURRENT-ANALYSIS-AUDIT.md).** It means a File
dependency can be missing when the only use is a value read; fan-in of constant / config files is undercounted.

### R3: cycles

- **Cogic-only cyclic files: 0 in every project.** Every file Cogic puts in a cycle is also in an import cycle.
- **Import-only cyclic files:**

| project | import-only cyclic files | explained by re-export or type-only edges | unexplained |
|---|---|---|---|
| hono | 15 | 12 | 3 (jsx components / streaming: value reads, R2 "other") |
| excalidraw | 20 | 17 | 3 (cropElement, renderElement, resizeElements) |
| query-core | 1 | 1 | 0 |
| vite | 2 | 2 | 0 |
| typeorm | 11 | 11 | 0 |

**Reading.** An import cycle that runs only through a barrel or a type-only import is not a runtime use cycle. Cogic
does not report those, which is the intended semantics of a use graph. The remainder are cycles closed only by value
reads the analyzer does not record.

## Structural results (facts, not judgements)

|---|---|---|---|---|---|---|---|---|---|---|---|---|
| hono | symbol | 1,555 | 2,953 | 3,008 | 0 | 17 | 63 | 10 | 33 | 8 | 1 / 4 / 105 | 1 / 5 / 50 |
| hono | file | 189 | 437 | 3,008 | 1,560 | 17 | 63 | 4 | 16 | 8 | 0 / 4 / 54 | 2 / 5 / 9 |
| hono | folder | 69 | 158 | 3,008 | 1,949 | 17 | 63 | 2 | 12 | 7 | 0 / 4 / 57 | 2 / 5 / 5 |
| query-core | symbol | 522 | 1,275 | 1,305 | 0 | 1 | 11 | 3 | 149 | 131 | 1 / 5 / 78 | 2 / 6 / 20 |
| query-core | file | 23 | 105 | 1,305 | 576 | 1 | 11 | 1 | 13 | 13 | 3 / 11 / 14 | 5 / 8 / 10 |
| query-core | folder | 1 | 0 | 1,305 | 1,305 | 1 | 11 | 0 | 0 | 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| excalidraw-element | symbol | 1,172 | 3,961 | 3,983 | 0 | 3 | 1,400 | 4 | 83 | 55 | 1 / 6 / 286 | 2 / 8 / 53 |
| excalidraw-element | file | 55 | 330 | 3,983 | 1,513 | 3 | 1,400 | 2 | 26 | 24 | 2 / 16 / 51 | 6 / 12 / 14 |
| excalidraw-element | folder | 2 | 1 | 3,983 | 3,925 | 3 | 1,400 | 0 | 0 | 0 | 1 / 1 / 1 | 1 / 1 / 1 |
| vite-node | symbol | 1,725 | 4,096 | 4,163 | 0 | 23 | 1,728 | 10 | 188 | 153 | 1 / 4 / 121 | 1 / 6 / 61 |
| vite-node | file | 126 | 720 | 4,163 | 1,828 | 23 | 1,728 | 1 | 88 | 88 | 2 / 13 / 71 | 4 / 14 / 40 |
| vite-node | folder | 14 | 54 | 4,163 | 2,521 | 23 | 1,728 | 1 | 8 | 8 | 4 / 7 / 7 | 4 / 9 / 11 |
| typeorm | symbol | 4,154 | 12,480 | 12,929 | 0 | 71 | 259 | 16 | 182 | 129 | 1 / 5 / 531 | 2 / 8 / 43 |
| typeorm | file | 496 | 2,569 | 12,929 | 3,058 | 71 | 259 | 2 | 218 | 216 | 1 / 12 / 125 | 2 / 15 / 48 |
| typeorm | folder | 67 | 651 | 12,929 | 4,574 | 71 | 259 | 1 | 56 | 56 | 3 / 33 / 45 | 9 / 17 / 36 |

| project | File level policy | edges | relations | SCCs | units in cycles |

**Notes**
- **Folder level depends on the layout.** query-core has every source file in one folder `src` (1 unit); excalidraw
  element has 2. The Folder level only says something where the project actually uses folders as modules.
- **Large SCCs exist in mature, well-regarded projects:**
  - vite: 88 of 126 file units in one File SCC;
  - typeorm: 216 files in one SCC;
  - query-core: all 13 core files.

  This is the structure of the code, not a verdict on it (METRIC-DEFINITIONS.md §7). Tightly coupled cores are a
  deliberate design in many libraries.
- **vite has 126 file units but 102 analysed files.** The extra units are `.d.ts` / type files inside the workspace
  that analysed code refers to. They are workspace units by definition.

## Policy variants (File level; reported, not judged)

| hono | default | 437 | 3008 | 4 | 16 |
| hono | value | 269 | 987 | 2 | 4 |
| hono | type | 300 | 2021 | 3 | 10 |
| hono | withDataflow | 437 | 4691 | 4 | 16 |
| query-core | default | 105 | 1305 | 1 | 13 |
| query-core | value | 79 | 496 | 1 | 11 |
| query-core | type | 76 | 809 | 1 | 11 |
| query-core | withDataflow | 105 | 1834 | 1 | 13 |
| excalidraw-element | default | 330 | 3983 | 2 | 26 |
| excalidraw-element | value | 257 | 1948 | 1 | 23 |
| excalidraw-element | type | 128 | 2035 | 2 | 7 |
| excalidraw-element | withDataflow | 330 | 8551 | 2 | 26 |
| vite-node | default | 720 | 4163 | 1 | 88 |
| vite-node | value | 528 | 2515 | 2 | 60 |
| vite-node | type | 341 | 1648 | 1 | 35 |
| vite-node | withDataflow | 720 | 8727 | 1 | 88 |
| typeorm | default | 2569 | 12929 | 2 | 218 |
| typeorm | value | 1357 | 7277 | 2 | 102 |
| typeorm | type | 1905 | 5652 | 3 | 129 |
| typeorm | withDataflow | 2569 | 23463 | 2 | 218 |

**Type relations change the cycle picture substantially:**
- typeorm: 218 cyclic files under the default policy, 102 with value relations only;
- hono: 16 → 4.

Any cycle report must state its policy. Dataflow adds relations but no edges in these projects: it always runs
parallel to a call.

## Deviations from the protocol (recorded)

1. **vite oracle scope.** The first vite run counted only analysed source files as oracle targets (R1 0.787, 155
   unexplained). Most targets were `.d.ts` / type files inside the workspace, which the oracle had dropped (e.g. `types/metadata.d.ts`, `src/types/alias.d.ts`).
   - The oracle was widened to "any resolved file inside the workspace, not under node_modules". That matches how the
     module defines units. After the change, 48 edges were unexplained instead of 155.
   - Type-test folders (`__tests_dts__`, test code) were excluded, as test files already were.
   - The vite graph was rebuilt, and all projects were re-validated with the same tool. The numbers above are from
     that final run; the first run is superseded.
2. **The F1 expectation correction** (above).
3. **Post-hoc categorisations** (transitive reachability, re-export / type-only splits) were added after the first
   results. They explain the criteria; they do not replace them.
