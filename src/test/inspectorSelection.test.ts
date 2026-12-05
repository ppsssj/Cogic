import * as assert from "assert";
import { classifySelectionRelations } from "../shared/inspectorSelection";
import type { GraphNode, GraphPayload } from "../shared/protocol";

suite("Inspector multi-selection relations", () => {
  const node = (id: string, kind: GraphNode["kind"], file: string, parentId?: string): GraphNode => ({ id, kind, name: id, file, parentId, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } });
  const graph: GraphPayload = { nodes: [node("file", "file", "C:/src/a.ts"), node("class", "class", "C:/src/a.ts"), node("method", "method", "C:/src/a.ts", "class"), node("other", "function", "C:/other/b.ts")], edges: [
    { id: "internal", kind: "calls", source: "class", target: "method" },
    { id: "out", kind: "dataflow", source: "method", target: "other" },
    { id: "in", kind: "calls", source: "other", target: "method" },
    { id: "self", kind: "calls", source: "method", target: "method" },
  ] };
  test("unions overlapping folder, file, class and child selection without duplicate edges", () => {
    const result = classifySelectionRelations(graph, ["folder:C:\\src", "file", "class", "method"]);
    assert.deepStrictEqual(result.internal.map((edge) => edge.id), ["internal", "self"]);
    assert.deepStrictEqual(result.incoming.map((edge) => edge.id), ["in"]);
    assert.deepStrictEqual(result.outgoing.map((edge) => edge.id), ["out"]);
  });
  test("selecting both ends makes their relations internal", () => {
    const result = classifySelectionRelations(graph, ["method", "other"]);
    assert.deepStrictEqual(result.internal.map((edge) => edge.id), ["out", "in", "self"]);
    assert.deepStrictEqual(result.incoming.map((edge) => edge.id), ["internal"]);
    assert.deepStrictEqual(result.outgoing, []);
  });
});
