import * as assert from "assert";
import { aggregateArchitectureVisualEdges, architectureDependencyEmphasis, architectureFileUnit, architectureFolderUnit, architectureLegendSummary, architectureNodeVisuals, architectureOverviewEdgeRoles, architectureProjectedEdgeRole, architectureScale, architectureSelectionUnits } from "../architecture/architectureVisualization";
import { architectureRelationMemberIds, architectureRelativePath, architectureUnitForNode, POLICIES, type LevelReport, type UnitMetrics } from "../architecture/architectureMetrics";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import type { VisualEdge } from "../shared/edgeAggregation";

const metric = (unit: string, fanIn = 0, fanOut = 0, instability: number | null = null, scc: number | null = null, selfLoops = 0): UnitMetrics => ({
  unit, fanIn, fanOut, relIn: fanIn, relOut: fanOut, internal: 0, externalOut: 0, selfLoops, instability, symbolOutRatio: null, scc, coverage: "analyzed",
});
const report: LevelReport = {
  level: "file", policy: "default", scope: { kind: "partial", description: "test" }, units: 4, edges: 3, relations: 4, internal: 0, selfLoops: 1, externalRelations: 0, unitsInCycles: 2,
  sccs: [{ id: 0, units: ["a.ts", "b.ts"], edges: 2, exampleCycle: ["a.ts", "b.ts", "a.ts"] }],
  fanIn: { min: 0, median: 1, p90: 2, max: 20 }, fanOut: { min: 0, median: 1, p90: 2, max: 20 },
  metrics: [metric("a.ts", 1, 1, 0.5, 0), metric("b.ts", 1, 1, 0.5, 0), metric("c.ts", 1, 0, 1, null, 1), metric("d.ts", 0, 0, null)],
  edgeList: [["a.ts", "b.ts", 1], ["b.ts", "a.ts", 1], ["c.ts", "a.ts", 1]],
};

suite("Architecture visualization model", () => {
  test("uses a robust fan scale and a fixed Instability range", () => {
    assert.deepStrictEqual(architectureScale(report, "fanIn"), { min: 0, max: 1, fixed: false, note: "0 to 1 (p90 cap; larger values share the top color)." });
    assert.strictEqual(architectureScale(report, "instability").max, 1);
    const visuals = architectureNodeVisuals(report, "fanIn");
    assert.strictEqual(visuals.get("c.ts")?.bin, 5, "values above the p90 cap saturate instead of stretching the scale");
  });

  test("keeps null Instability, self-loops and SCC membership distinct", () => {
    const visuals = architectureNodeVisuals(report, "instability");
    assert.strictEqual(visuals.get("d.ts")?.state, "null");
    const cycles = architectureNodeVisuals(report, "cycles");
    assert.strictEqual(cycles.get("a.ts")?.state, "cycle");
    assert.strictEqual(cycles.get("c.ts")?.state, "self-loop");
    assert.strictEqual(cycles.get("d.ts")?.state, "null");
  });

  test("directs Fan-in/Fan-out emphasis and groups multi-selection internal pairs", () => {
    const fanIn = architectureDependencyEmphasis(report, "fanIn", new Set(["a.ts"]));
    assert.strictEqual(fanIn.pairs.get(JSON.stringify(["c.ts", "a.ts"])), "incoming");
    assert.strictEqual(fanIn.pairs.get(JSON.stringify(["a.ts", "b.ts"])), undefined);
    const fanOut = architectureDependencyEmphasis(report, "fanOut", new Set(["a.ts"]));
    assert.strictEqual(fanOut.pairs.get(JSON.stringify(["a.ts", "b.ts"])), "outgoing");
    const multi = architectureDependencyEmphasis(report, "fanOut", new Set(["a.ts", "b.ts"]));
    assert.strictEqual(multi.pairs.get(JSON.stringify(["a.ts", "b.ts"])), "internal");
  });

  test("selects only the SCC containing a selected unit", () => {
    const cycles = architectureDependencyEmphasis(report, "cycles", new Set(["a.ts"]));
    assert.deepStrictEqual([...cycles.units].sort(), ["a.ts", "b.ts"]);
    assert.strictEqual(cycles.pairs.size, 2);
    assert.strictEqual(architectureDependencyEmphasis(report, "cycles", new Set(["c.ts"])).pairs.size, 0);
  });

  test("overview keeps all dependencies neutral except internal edges of each SCC", () => {
    const cycles = architectureOverviewEdgeRoles(report, "cycles");
    assert.strictEqual(cycles.get(JSON.stringify(["a.ts", "b.ts"])), "overviewCycle");
    assert.strictEqual(cycles.get(JSON.stringify(["b.ts", "a.ts"])), "overviewCycle");
    assert.strictEqual(cycles.get(JSON.stringify(["c.ts", "a.ts"])), "overview");
    const fanIn = architectureOverviewEdgeRoles(report, "fanIn");
    assert.ok([...fanIn.values()].every((role) => role === "overview"));
  });

  test("builds a compact Inspector summary from the shared visualization state", () => {
    const view = { report, nodeUnits: new Map<string, string>(), analyzedFiles: 2, referencedOnlyFiles: 1 };
    const summary = architectureLegendSummary(view, "fanIn", true, 1, 2);
    assert.strictEqual(summary.metricLabel, "Fan-in");
    assert.strictEqual(summary.levelLabel, "File");
    assert.strictEqual(summary.selectedUnits, 1);
    assert.strictEqual(summary.unrepresentedPairs, 2);
    assert.match(summary.guidance, /Incoming dependencies/);
    assert.match(summary.guidance, /2 dependency pair/);
    assert.match(architectureLegendSummary(view, "cycles", true, 1, 0, 0).guidance, /not in a multi-unit SCC/);
  });

  test("uses a robust p90 cap for an outlier and handles a zero-only graph", () => {
    const skewed = { ...report, metrics: Array.from({ length: 10 }, (_, index) => metric(`u${index}`, index === 9 ? 100 : 1)) };
    assert.strictEqual(architectureScale(skewed, "fanIn").max, 1);
    assert.strictEqual(architectureNodeVisuals(skewed, "fanIn").get("u9")?.bin, 5);
    const zeros = { ...report, metrics: [metric("zero"), metric("zero-2")] };
    assert.strictEqual(architectureScale(zeros, "fanOut").max, 0);
    assert.strictEqual(architectureNodeVisuals(zeros, "fanOut").get("zero")?.bin, 0);
    const sparsePositive = { ...report, metrics: [...Array.from({ length: 95 }, (_, index) => metric(`z${index}`)), ...Array.from({ length: 5 }, (_, index) => metric(`p${index}`, index + 1))] };
    assert.deepStrictEqual(architectureScale(sparsePositive, "fanIn"), { min: 0, max: 5, fixed: false, note: "0 to 5 (p90 of positive values; zero remains the baseline, larger values share the top color)." });
    assert.strictEqual(architectureNodeVisuals(sparsePositive, "fanIn").get("p0")?.bin, 2);
  });

  test("normalizes selected nodes without merging unrelated visual representatives", () => {
    const view = { report, nodeUnits: new Map([["sym-a", "a.ts"], ["sym-b", "b.ts"]]), analyzedFiles: 0, referencedOnlyFiles: 0 };
    assert.deepStrictEqual([...architectureSelectionUnits(view, "C:/repo", ["sym-a", "sym-b", "sym-a"])].sort(), ["a.ts", "b.ts"]);
    const folderReport = { ...report, level: "folder" as const };
    const folderView = { ...view, report: folderReport, nodeUnits: new Map([["sym-a", "."]]) };
    assert.deepStrictEqual([...architectureSelectionUnits(folderView, "C:/repo", ["folder:C:/repo", "sym-a"])], ["."]);
  });

  test("emphasizes an aggregate only when every visible member agrees with policy and role", () => {
    const relationById = new Map([
      ["r1", { id: "r1", kind: "calls" as const, source: "s1", target: "t1" }],
      ["r2", { id: "r2", kind: "calls" as const, source: "s2", target: "t2" }],
      ["type", { id: "type", kind: "references" as const, source: "s1", target: "t1", referenceContexts: ["type" as const] }],
    ]);
    const units = new Map([["s1", "from"], ["s2", "from"], ["t1", "selected"], ["t2", "selected"]]);
    const roles = new Map([[JSON.stringify(["from", "selected"]), "incoming" as const]]);
    const aggregate = [{ id: "r1", source: "s1", target: "t1" }, { id: "r2", source: "s2", target: "t2" }];
    assert.strictEqual(architectureProjectedEdgeRole(aggregate, relationById, units, POLICIES.default, roles), "incoming");
    assert.strictEqual(architectureProjectedEdgeRole([...aggregate, { id: "type", source: "s1", target: "t1" }], relationById, units, POLICIES.value, roles), null);
    assert.strictEqual(architectureProjectedEdgeRole([{ id: "missing", source: "s1", target: "t1" }], relationById, units, POLICIES.default, roles), null);
  });

  test("aggregates Calls and References by directed Architecture endpoint and preserves reverse direction", () => {
    const edge = (id: string, kind: GraphEdge["kind"], source: string, target: string): VisualEdge => ({ id, kind, source: source === "a" ? "file:A" : "file:B", target: target === "a" ? "file:A" : "file:B", originalSource: source, originalTarget: target, sourceHandleId: "out-control", targetHandleId: "in-control", collapsedBridge: false });
    const result = aggregateArchitectureVisualEdges([edge("c1", "calls", "a", "b"), edge("r1", "references", "a", "b"), edge("c2", "calls", "b", "a")]);
    assert.strictEqual(result.length, 2);
    const forward = result.find((item) => item.source === "file:A")!;
    assert.strictEqual(forward.members.length, 2);
    assert.deepStrictEqual(forward.members.map((member) => member.id).sort(), ["c1", "r1"]);
    assert.strictEqual(result.find((item) => item.source === "file:B")?.target, "file:A");
  });

  test("shares normalized path keys with the metric engine on Windows, UNC, and POSIX", () => {
    assert.strictEqual(architectureFileUnit("c:\\Work\\Src\\A.ts", "C:/work"), architectureUnitForNode({ id: "a", kind: "function", name: "a", file: "C:/Work/Src/A.ts", range: { start: { line: 0, character: 0 }, end: { line: 1, character: 0 } } }, "C:/work", "file"));
    assert.strictEqual(architectureFileUnit("c:\\Work\\Src\\A.ts", "C:/work"), "src/a.ts");
    assert.strictEqual(architectureRelativePath("\\\\server\\share\\repo\\Src\\A.ts", "\\\\SERVER\\SHARE\\REPO"), "src/a.ts");
    assert.strictEqual(architectureFolderUnit("/ws/Src", "/ws"), "Src");
    assert.strictEqual(architectureFileUnit("/ws/src/A.ts", "/ws"), "src/A.ts");
    assert.strictEqual(architectureFileUnit("/ws/Src/A.ts", "/ws"), "Src/A.ts");
  });

  test("selects only relation members accepted by the same policy and analyzer deduplication rules", () => {
    const node = (id: string, file: string): GraphNode => ({ id, kind: "function", name: id, file, range: { start: { line: 0, character: 0 }, end: { line: 1, character: 0 } } });
    const edge = (id: string, kind: GraphEdge["kind"], label = "", referenceContexts?: GraphEdge["referenceContexts"]): GraphEdge => ({ id, kind, source: "a", target: "b", ...(label ? { label } : {}), ...(referenceContexts ? { referenceContexts } : {}) });
    const graph: GraphPayload = { nodes: [node("a", "/ws/a.ts"), node("b", "/ws/b.ts")], edges: [edge("call-1", "calls", "one"), edge("call-2", "calls", "two"), edge("call-duplicate", "calls", "one"), edge("type", "references", "T", ["type"]), edge("value", "references", "v", ["value"]), edge("unknown", "references", "u", ["unknown"]), edge("flow", "dataflow")] };
    assert.deepStrictEqual([...architectureRelationMemberIds(graph, "/ws", "file", POLICIES.default)].sort(), ["call-1", "call-2", "type", "unknown", "value"]);
    assert.deepStrictEqual([...architectureRelationMemberIds(graph, "/ws", "file", POLICIES.value)].sort(), ["call-1", "call-2", "value"]);
    assert.deepStrictEqual([...architectureRelationMemberIds(graph, "/ws", "file", POLICIES.type)].sort(), ["type"]);
    assert.ok(!architectureRelationMemberIds(graph, "/ws", "file", POLICIES.withDataflow).has("flow"), "parallel parameter flow is not a second dependency");
  });
});
