import * as assert from "assert";
import { buildArchitectureView } from "../architecture/architectureView";
import { mergeGraphPayload } from "../shared/graphMerge";
import type { GraphNode, GraphPayload } from "../shared/protocol";

suite("Architecture mode data", () => {
  const node = (id: string, kind: GraphNode["kind"], file: string): GraphNode => ({ id, kind, name: id, file, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } });
  test("maps original nodes to stable units and reports current graph coverage", () => {
    const graph: GraphPayload = { nodes: [node("file:/ws/a.ts:0", "file", "/ws/a.ts"), node("function:/ws/a.ts:1", "function", "/ws/a.ts"), node("external:/ws/b.ts:5", "external", "/ws/b.ts")], edges: [], fileValueUses: [{ source: "/ws/a.ts", target: "/ws/c.ts" }] };
    const file = buildArchitectureView(graph, "/ws", "file", "type");
    assert.strictEqual(file.nodeUnits.get("function:/ws/a.ts:1"), "a.ts");
    assert.strictEqual(file.nodeUnits.get("external:/ws/b.ts:5"), "b.ts");
    assert.strictEqual(file.analyzedFiles, 1);
    assert.strictEqual(file.referencedOnlyFiles, 2);
    assert.strictEqual(file.report.scope.kind, "partial");
    assert.ok(file.report.metrics.some((m) => m.unit === "c.ts" && m.coverage === "referenced-only"));
    const symbol = buildArchitectureView(graph, "/ws", "symbol", "default");
    assert.strictEqual(symbol.nodeUnits.get("function:/ws/a.ts:1"), "function:/ws/a.ts:1");
    assert.ok(symbol.report.metrics.every((m) => m.instability === null));
  });
  test("webview and analyzer merge retains use metadata and reference contexts", () => {
    const use = { source: "/ws/a.ts", target: "/ws/b.ts" };
    const edge = { id: "r", kind: "references" as const, source: "a", target: "b" };
    const graph = mergeGraphPayload({ nodes: [], edges: [{ ...edge, referenceContexts: ["type"] }], fileValueUses: [use] }, { nodes: [], edges: [{ ...edge, referenceContexts: ["value"] }], fileValueUses: [use] })!;
    assert.deepStrictEqual(graph.fileValueUses, [use]);
    assert.deepStrictEqual(graph.edges[0].referenceContexts, ["type", "value"]);
  });
});
