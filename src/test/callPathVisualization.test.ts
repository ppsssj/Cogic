import * as assert from "assert";
import { analyzeCallPaths } from "../graphDebugger/callPathAnalysis";
import { buildCallPathVisualState, createCallPathDisplayEdgeRoleResolver } from "../graphDebugger/callPathVisualization";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";

const node = (id: string): GraphNode => ({ id, kind: "function", name: id, file: "x.ts", range: { start: { line: 1, character: 0 }, end: { line: 1, character: 1 } } });
const edge = (id: string, source: string, target: string, kind: GraphEdge["kind"] = "calls"): GraphEdge => ({ id, source, target, kind });

suite("Graph Debugger visual state", () => {
  test("matches standalone and aggregated displayed edges to original relation IDs", () => {
    const roleOf = createCallPathDisplayEdgeRoleResolver({ edgeIds: ["call-1", "call-2"], dataflowEdgeIds: ["flow-1"] });
    assert.strictEqual(roleOf({ id: "call-1" }), "call");
    assert.strictEqual(roleOf({ id: "aggregate", members: [{ id: "call-2" }] }), "call");
    assert.strictEqual(roleOf({ id: "flow-1" }), "dataflow");
    assert.strictEqual(roleOf({ id: "unrelated" }), "dim");
  });

  test("selects only a real representative path while retaining Start/End identity", () => {
    const graph: GraphPayload = { nodes: [node("a"), node("b"), node("c"), node("d")], edges: [edge("ab", "a", "b"), edge("bd", "b", "d"), edge("ac", "a", "c"), edge("cd", "c", "d"), edge("bc-flow", "b", "c", "dataflow")] };
    const result = analyzeCallPaths(graph, "a", "d", 3);
    assert.strictEqual(result.ok, true);
    if (!result.ok) return;
    const overview = buildCallPathVisualState(result.analysis, graph, null, true);
    assert.deepStrictEqual(overview.nodeIds, ["a", "b", "c", "d"]);
    assert.deepStrictEqual(overview.edgeIds.sort(), ["ab", "ac", "bd", "cd"]);
    assert.deepStrictEqual(overview.dataflowEdgeIds, ["bc-flow"]);
    const onePath = buildCallPathVisualState(result.analysis, graph, 0, false);
    assert.ok(onePath.selectedPath);
    assert.strictEqual(onePath.startId, "a");
    assert.strictEqual(onePath.endId, "d");
    assert.deepStrictEqual(onePath.nodeIds, onePath.selectedPath?.nodeIds);
    assert.deepStrictEqual(onePath.edgeIds, onePath.selectedPath?.edgeIds);
    assert.deepStrictEqual(onePath.dataflowEdgeIds, []);
  });
});
