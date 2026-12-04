# P19-A — metric definitions (fixed 2026-12-04T02:38:36+09:00, before any measurement)

All metrics are computed from the analyzer's **GraphPayload**, the same input the canvas receives. The analyzer is
never changed. The module is `src/architecture/architectureMetrics.ts`; it is pure and has no VS Code or UI
dependency.

**No composite "health score" and no risk thresholds.** Every value is reported as measured. A high fan-in or a cycle
is a **structural fact**, not a verdict on code quality (REPORT.md separates the two).

## 1. Input normalisation

| item | policy |
|---|---|
| Relation identity | the analyzer's relation id. A repeated id counts once. |
| External stand-ins | an `external:` node whose file is **inside the workspace** stands for a symbol of a file that was not analysed. It is resolved to the real node when that node is present (`resolveExternalDuplicates`); otherwise it keeps its file and folder, so File / Folder metrics are exact and Symbol metrics treat it as its own unit. |
| External dependencies | a node whose file is **outside the workspace root, or inside any `node_modules` folder** (packages, the standard library, ambient declarations) is an *external dependency*: counted as **external fan-out** per unit, never a unit of the dependency graph, never part of a cycle, never in instability. |
| Members | a method is its own Symbol unit (`parentId` = its class). At File / Folder level it belongs to its file. |
| File nodes | `file:<path>:0` (module-level code) is a Symbol unit, and belongs to its own file. |
| Display aggregation | **not used**. Badges, collapsed groups and Semantic Zoom projections are display-only; metrics read the raw relations. |

## 2. Dependency relation policy

| kind | default | why |
|---|---|---|
| `calls` | dependency | a use of the callee |
| `constructs` | dependency | a use of the class |
| `references` | dependency, **reported separately as type relations** | mostly type references; a type use is a compile-time dependency |
| `updates` | dependency | a write to the target |
| `dataflow` | **excluded** | records argument / value flow per parameter (`arg#k`). It runs alongside a `calls` relation to the same target, so counting it would count one use several times. |

The policy is a parameter: `kinds`. Reports name the policy used. A **"value"** view
(calls / constructs / updates) and a **"type"** view (references) are reported in addition to the default
(all four).

## 3. Levels

| level | unit | relation a→b becomes |
|---|---|---|
| Symbol | a node: function, method, class, interface, type, file module | a→b |
| File | a workspace file (relative path) | file(a)→file(b) |
| Folder | the file's directory (relative path) | dir(a)→dir(b) |

**Internal relations** (both ends in the same unit) are counted as `internal`, never as fan.

**Self-recursion** (a→a at Symbol level) is counted as `selfLoops` and excluded from fan-in / fan-out and from cycles,
except that a unit with a self-loop is listed as recursive.

## 4. Metrics per unit (each level)

| metric | definition |
|---|---|
| `fanOut` | distinct **units** this unit depends on (internal ones excluded) |
| `fanIn` | distinct units that depend on it |
| `relOut` / `relIn` | distinct **relations** behind those dependencies. A relation count is never a unit count; both are reported. |
| `externalOut` | distinct external dependencies (Symbol: external nodes; File / Folder: their package or "lib" key) |
| `instability` (Martin) | **I = Ce / (Ca + Ce)**, with Ce = fanOut and Ca = fanIn (distinct units, the same level). **Undefined (null)** when Ca + Ce = 0. Defined for **File and Folder only**: Martin defines it for packages. At Symbol level the ratio is reported as `symbolOutRatio`, explicitly not "instability". |
| `abstractness`, `distance` | **not computed.** Abstractness needs abstract classes and the declarations that the graph does not record (it only has declarations that take part in relations). Recorded as a limitation. |
| `scc` | the strongly connected component containing the unit (Tarjan) |

## 5. Graph-level metrics (each level)

| metric | definition |
|---|---|
| units, dependency edges, relations, internal, selfLoops | counts |
| SCCs with ≥ 2 units | list; per SCC the units, the edges inside it, and **one shortest cycle** through its first unit (BFS inside the SCC) as an example |
| units in cycles | the number of units in SCCs of size ≥ 2 |
| fan-in / fan-out distribution | min, median, p90, max (no thresholds) |

## 6. What the metrics do not say

- **A unit with high fan-in** is widely used (a hub, a utility or a central type). That may be intended.
- **A cycle** is mutual dependency; whether it is harmful depends on the code (e.g. types-only cycles vs runtime import
  cycles).
- **Instability** measures how much a unit depends on others relative to how much is depended on. It is not good or
  bad by itself; Martin's principle concerns its direction across dependencies.
- **Coverage.** All metrics are only as complete as the analyzer's relations.
  - Not captured: dynamic dispatch through untyped values, string-based imports, reflection, side-effect-only imports.
  - The validation measures the coverage against an independent import graph.


> **Note added at implementation (before any measurement):** a path containing `/node_modules/` is external even when it
> lies under the workspace root (installed packages live inside the workspace). This makes explicit what "node_modules"
> in the row above meant.
