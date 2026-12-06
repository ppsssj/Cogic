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

  test("maps selected original relation endpoints to resolved display nodes", () => {
    const declaration = { ...node("function:/ws/b.ts:20"), file: "/ws/b.ts", range: { start: { line: 3, character: 0 }, end: { line: 5, character: 1 } } };
    const external = { ...node("external:/ws/b.ts:20"), kind: "external" as const, file: "/ws/b.ts", range: declaration.range };
    const start = { ...node("function:/ws/a.ts:0"), file: "/ws/a.ts" };
    const end = { ...node("function:/ws/c.ts:0"), file: "/ws/c.ts" };
    const graph: GraphPayload = { nodes: [start, external, declaration, end], edges: [
      edge("call-external", start.id, external.id),
      edge("call-next", declaration.id, end.id),
      edge("flow-external", external.id, end.id, "dataflow"),
    ] };
    const result = analyzeCallPaths(graph, start.id, end.id, 3);
    assert.strictEqual(result.ok, true);
    if (!result.ok) return;
    const wholePath = buildCallPathVisualState(result.analysis, graph, null, true);
    assert.deepStrictEqual(wholePath.nodeIds, [start.id, declaration.id, end.id].sort());
    assert.deepStrictEqual(wholePath.edgeIds, ["call-external", "call-next"]);
    assert.deepStrictEqual(wholePath.dataflowEdgeIds, ["flow-external"]);
    const selectedRelation = buildCallPathVisualState(result.analysis, graph, null, false, ["call-external"]);
    assert.deepStrictEqual(selectedRelation.nodeIds, [start.id, declaration.id].sort());
    assert.deepStrictEqual(selectedRelation.edgeIds, ["call-external"]);
  });
});
