# P19-A — what Cogic's analysis already provides (audit)

**Base:** P18-D `e01b858` (branch `feat/p18d-edge-labels`). The P19-A branch is `feat/p19a-architecture-health` from
that HEAD.

## The graph (`src/shared/protocol.ts` `GraphPayload`)

**Nodes**

| field | meaning |
|---|---|
| `id` | `<kind>:<absolute file>:<offset>` (e.g. `function:C:/…/a.ts:123`); a file's module node is `file:<path>:0` |
| `kind` | `file`, `function`, `method`, `class`, `interface` (also type aliases and enums, via `subkind`), `external` |
| `parentId` | a method's class: member rows in the canvas |
| `file`, `range`, `signature` / `sig` | location and signature |

**`external` nodes** stand for a symbol defined in a file the current analysis did not analyse. In a depth-limited
graph that is mostly a workspace file beyond the depth: in hono's depth-2 graph, 60 of 64 externals are workspace
files. The canvas resolves them to the real node when it is present (`resolveExternalDuplicates`).

**Relations** (`GraphEdge`)

| kind | records | id |
|---|---|---|
| `calls` | a call (also JSX component use, label `jsx` with props) | `calls:<source>-><target>` |
| `constructs` | `new C()` | |
| `references` | a type reference (interface / type use; class-to-interface) | |
| `updates` | a write to a target | |
| `dataflow` | one argument or value flowing into a parameter (`@@<label>@@arg#k`), alongside the call | per argument |

- **Ids are unique.** hono depth-2: 0 duplicate ids among 675 relations.
- **The source** is the enclosing symbol, or the module node for top-level code.
- **Self-relations exist** (recursion): 6 in hono depth-2.

## How graphs are produced

- `analyzeWithWorkspace` (src/analyzer/analyze.ts) analyses **one active file** against the workspace program: its
  declarations, and its relations to symbols anywhere.
- `analyzeWorkspaceDepth` (depth.ts) expands from the active file by hops (Depth 1–3) and merges the per-file graphs
  (`mergeGraphPayload`).
- **The canvas graph is therefore a neighbourhood of the active file, not the whole project.** Architecture metrics on
  it would be biased by the starting file and the depth.
- **P19-A builds a whole-project graph** with the same analyzer (every source file, one shared session, merged). The
  analyzer is unchanged (`docs/p19/p19a/lab/build-graph.mjs`).

## Display-only transformations (not used for metrics)

| transformation | where | what it changes |
|---|---|---|
| `resolveExternalDuplicates` | semanticProjection.ts | external stand-ins → real nodes (metrics use this too: it is a resolution, not a display choice) |
| `projectEdges` / `aggregateEdges` | semanticProjection.ts, edgeAggregation.ts | relations onto collapsed files / folders, aggregated into one drawn edge with members. Display only; the metrics read raw relations. |
| Semantic Zoom levels | webview | which level is drawn |

## What exists already for architecture analysis

- **Nothing computes graph-level metrics today.** There are no fan-in / fan-out, cycles or instability; the Inspector
  shows one node's relations.
- **The analyzer also returns each file's `imports`.** That is the analyzer's own view, so P19-A does not use it as an
  oracle; the oracle is built independently with the TypeScript compiler API.

## Gaps that limit metrics (recorded, not fixed)

- **Unrecorded uses lower coverage:**
  - uses of an imported value that are not a call, construction, write or type reference (passing a function as a
    value, reading a constant);
  - dynamic or string-based imports;
  - side-effect imports.
- **The graph holds only declarations taking part in relations** (plus module nodes). Abstractness, the share of
  abstract types per package, therefore cannot be computed reliably.
