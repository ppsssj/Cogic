import * as assert from "assert";
import { inspectorChildren, inspectorRelationCounts } from "../shared/inspectorStructure";
import type { GraphNode, GraphPayload } from "../shared/protocol";

suite("Inspector recorded structure", () => {
  const node = (id: string, kind: GraphNode["kind"], file: string, parentId?: string): GraphNode => ({
    id, kind, name: id, file, parentId, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
  });
  const file = node("file", "file", "a.ts");
  const cls = node("class", "class", "a.ts");
  const method = node("method", "method", "a.ts", "class");
  const other = node("other", "function", "b.ts");
  const graph: GraphPayload = { nodes: [file, cls, method, other], edges: [
    { id: "1", kind: "calls", source: "method", target: "other" },
    { id: "2", kind: "dataflow", source: "method", target: "other" },
    { id: "3", kind: "calls", source: "method", target: "method" },
  ] };
  test("file and class show only recorded direct children", () => {
    assert.deepStrictEqual(inspectorChildren(graph, file).map((n) => n.id), ["class"]);
    assert.deepStrictEqual(inspectorChildren(graph, cls).map((n) => n.id), ["method"]);
    assert.deepStrictEqual(inspectorChildren(graph, method), []);
  });
  test("counts edges rather than neighbors, without double-counting a self edge", () => {
    const counts = inspectorRelationCounts(graph);
    assert.strictEqual(counts.get("method"), 3);
    assert.strictEqual(counts.get("other"), 2);
    assert.strictEqual(counts.get("class"), undefined);
  });
});
