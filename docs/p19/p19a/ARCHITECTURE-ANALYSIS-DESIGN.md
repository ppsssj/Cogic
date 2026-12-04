# P19-A — architecture analysis engine (design)

## Position

```
analyzer (unchanged) ──► GraphPayload ──► src/architecture/architectureMetrics.ts ──► reports (JSON)
                                         (pure, standalone)
```

**Not connected** to the panel, the canvas, the Inspector or Semantic Zoom. No product code calls it. Integration is
a later, separate decision (P19-ROADMAP.md).

## Inputs

**`ArchitectureInput = { graph, root, policy? }`**
- `graph`: a GraphPayload. For architecture work it should be the **whole-project** graph. A depth-limited canvas
  graph gives the metrics of a neighbourhood (AUDIT).
- `root`: the workspace root. Files outside it, or under `node_modules`, are external dependencies.
- `policy`: which relation kinds count. `POLICIES.default` | `value` | `type` | `withDataflow` (METRIC-DEFINITIONS.md
  §2).

## Pipeline (per level)

1. **Resolve external stand-ins** (`resolveExternalDuplicates`, the canvas's own resolution).
2. **Units.** Every node inside the workspace maps to its unit: the node (Symbol), its relative file (File) or its
   directory (Folder). Units exist even without relations, which is how isolated files show.
3. **Relations, deduplicated by id and filtered by the policy:**
   - target outside the workspace: **external dependency** (Symbol: the node; File / Folder: `pkg:<name>` or `lib`);
   - both ends in one unit: **internal** (and **self-loop** if source = target);
   - otherwise: a **unit edge** with a relation count.
4. **Fan.** fan-out / fan-in are distinct neighbouring units; relOut / relIn are relations.
5. **Instability.** Ce / (Ca + Ce) at File / Folder level; null when there are no edges. Symbol level reports
   `symbolOutRatio` instead.
6. **SCCs.** Iterative Tarjan on the unit edges. Components of size ≥ 2 are listed with their internal edge count and
   one **shortest cycle** through their first unit (BFS restricted to the component), as a readable example.
7. **Distributions.** min / median / p90 / max of fan-in and fan-out. No thresholds.

**Determinism:** units are sorted by id, edges and SCCs by name. The same input gives byte-identical output (tested).

## Complexity

O(V + E) per level for units, edges, Tarjan and fan. The example cycle is one BFS per SCC (O(V + E) of the
component). Memory: per-unit maps of out-neighbours.

## Handling policies (summary of METRIC-DEFINITIONS.md)

| case | handling |
|---|---|
| duplicated relation (same id) | once |
| several relations between two units | one unit edge, counted in relOut / relIn |
| aggregation / collapsed groups | not used (display only) |
| external dependency | separate count; never in cycles or instability |
| recursion | self-loop counted, never fan or cycle; mutual recursion inside a unit is internal at File / Folder, and an SCC at Symbol |
| type relations (`references`) | included by default; separate "type" and "value" views |
| dataflow | excluded by default (parallel to calls); `withDataflow` view available |

## Tests

| test | covers |
|---|---|
| `src/test/architectureMetrics.test.ts` | synthetic graphs: dedupe, externals (package and lib), internal, self-loop, policies, 3-file cycle, folder cycle, symbol SCC, a 200,000-node ring (iterative Tarjan), determinism |
| `docs/p19/p19a/fixtures/arch-fixture` + `EXPECTED.json` | the analyzer and the module end to end against hand-written values (`lab/check-fixture.mjs`) |
