import * as assert from "assert";
import { classifySelectionRelations, initialRelationDirection } from "../shared/inspectorSelection";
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
  test("POSIX paths remain case-sensitive while Windows paths match case-insensitively", () => {
    const paths: GraphPayload = { nodes: [node("upper", "function", "/src/Foo/a.ts"), node("lower", "function", "/src/foo/b.ts"), node("win", "function", "C:/SRC/a.ts")], edges: [
      { id: "posix", kind: "calls", source: "upper", target: "lower" },
      { id: "windows", kind: "calls", source: "win", target: "lower" },
    ] };
    assert.deepStrictEqual(classifySelectionRelations(paths, ["folder:/src/Foo"]).outgoing.map((edge) => edge.id), ["posix"]);
    assert.deepStrictEqual(classifySelectionRelations(paths, ["folder:c:/src"]).outgoing.map((edge) => edge.id), ["windows"]);
    assert.deepStrictEqual(classifySelectionRelations(paths, ["folder:/"]).internal.map((edge) => edge.id), ["posix"]);
  });
  test("initial relation direction favors internal, then incoming, then outgoing", () => {
    assert.strictEqual(initialRelationDirection({ internal: [1], incoming: [1], outgoing: [1] }), "internal");
    assert.strictEqual(initialRelationDirection({ internal: [], incoming: [1], outgoing: [1] }), "incoming");
    assert.strictEqual(initialRelationDirection({ internal: [], incoming: [], outgoing: [1] }), "outgoing");
    assert.strictEqual(initialRelationDirection({ internal: [], incoming: [], outgoing: [] }), "internal");
  });
});
