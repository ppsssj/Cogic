# P19-A — experiment protocol (fixed 2026-12-04T02:39:00+09:00, before any measurement)

**What is evaluated:** the **correctness** of the metrics (they compute what METRIC-DEFINITIONS.md says, from what
the code really contains) and their **cost**. Code quality is **not** evaluated. No threshold says "good" or "bad".

## 1. Fixture with hand-written ground truth

- **Fixture:** `docs/p19/p19a/fixtures/arch-fixture`.
- **Ground truth:** `EXPECTED.json`, written **by hand from the source before the module is run**. It covers:
  - File-level dependency edges;
  - fan-in / fan-out;
  - instability;
  - SCCs;
  - Folder-level edges;
  - Symbol-level self-loops;
  - external dependencies.

**Cases in the fixture**
- a 2-file cycle;
- a 3-file cycle;
- self-recursion;
- mutual recursion inside one file (internal, not a cycle across files);
- a type-only dependency;
- a dependency through a barrel re-export;
- a duplicated call (one unit edge, two relations);
- an external package import (node_modules stub);
- an isolated file;
- a dataflow-only relation (excluded by default);
- a folder-level cycle produced by files that do not form a file-level cycle.

**Criterion F1:** the module's output equals EXPECTED.json **exactly** (unit tests).

## 2. Real projects (whole-project graphs)

**Graph:**
- every source file of the project is run through the **existing analyzer** (`analyzeWithWorkspace`, one shared
  session) and the per-file graphs are merged (`mergeGraphPayload`), as the Depth traversal does;
- the analyzer and the graph code are unchanged;
- the build time is reported separately from the metric time.

**Projects**

| project | sources |
|---|---|
| hono | `src`, without tests |
| TanStack query-core | `src` |
| excalidraw element | `packages/element/src` |
| typeorm | `packages/typeorm/src` |
| vite | `packages/vite/src/node` |

Test files (`*.test.*`, `__tests__`) are excluded everywhere.

**Independent oracle: the import graph from the TypeScript compiler API**
- `ts.preProcessFile` gives each file's import and re-export specifiers; `ts.resolveModuleName` (the project's
  tsconfig options when found) resolves them to workspace files.
- **Re-export closure:** A → B if A imports B, or A imports C and C re-exports from B (transitively; `export … from`
  and `export * from`). The analyzer resolves a symbol to its declaring file, while imports may point to a barrel.

**Criteria**

| id | statement | threshold |
|---|---|---|
| **R1, precision** | fraction of the module's File-level dependency edges (default policy) explained by the import closure | **≥ 0.95**. Every unexplained edge is categorised. |
| **R2, recall** | fraction of the oracle's **direct** import edges between workspace files that the module also has | reported, no threshold (imports used only in ways the analyzer does not record lower it); categorised from a sample |
| **R3, cycles** | files in import-graph SCCs (size ≥ 2) vs files in the module's File-level SCCs | Jaccard reported; differences categorised; no threshold |
| **R4, determinism** | two runs give identical output | identical |
| **P1, cost** | the metric computation for all three levels | **≤ 1 s** and **≤ 200 MB** of extra heap on the largest project. The analyzer's build time is reported, not judged. |

## 3. Policy variants (reported, not judged)

The default (calls, constructs, references, updates), "value only", "type only", and "with dataflow": unit counts,
edges, SCCs.

Holdout: not applicable (no parameters are fitted).
