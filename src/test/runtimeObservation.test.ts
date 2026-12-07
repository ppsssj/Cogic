import * as assert from "assert";
import type { GraphEdge, GraphNode, GraphPayload, RuntimeDebugStackFrame, RuntimeDebugStackSnapshot } from "../shared/protocol";
import { buildRuntimeObservation, mapRuntimeFrame, normalizeRuntimeSourcePath, RuntimeSyncGuard } from "../runtime/runtimeObservation";
import { resolveRuntimeSourceLocation } from "../runtime/runtimeSourceLocation";

const node = (id: string, file: string, start: number, end: number, kind: GraphNode["kind"] = "function"): GraphNode => ({
  id, kind, name: id, file,
  range: { start: { line: start, character: 0 }, end: { line: end, character: 0 } },
});
const frame = (id: number, filePath: string | undefined, line: number, stackIndex: number, overrides: Partial<RuntimeDebugStackFrame> = {}): RuntimeDebugStackFrame => ({
  id, name: `frame-${id}`, filePath, line, column: 1, stackIndex, ...overrides,
});
const graph = (nodes: GraphNode[], edges: GraphEdge[] = []): GraphPayload => ({ nodes, edges });
const snapshot = (frames: RuntimeDebugStackFrame[]): RuntimeDebugStackSnapshot => ({
  sessionId: "session-1", threadId: 7, observedAt: "2026-12-07T00:00:00.000Z", frames,
  requestedFrameLimit: 20, truncated: false,
});

suite("Runtime observation foundation", () => {
  test("maps functions and class methods by normalized file path and source range", () => {
    const payload = graph([
      node("fn", "C:\\repo\\src\\service.ts", 2, 8),
      node("method", "C:\\repo\\src\\service.ts", 9, 15, "method"),
    ]);
    assert.strictEqual(mapRuntimeFrame(frame(1, "file:///C:/repo/src/service.ts", 3, 0), payload).nodeId, "fn");
    assert.strictEqual(mapRuntimeFrame(frame(2, "c:/repo/src/service.ts", 10, 0), payload).nodeId, "method");
  });

  test("uses source location, not a shared name, to distinguish same-named functions", () => {
    const left = { ...node("left", "/repo/left.ts", 0, 20), name: "sameName" };
    const right = { ...node("right", "/repo/right.ts", 0, 20), name: "sameName" };
    const payload = graph([left, right]);
    const result = mapRuntimeFrame(frame(1, "/repo/left.ts", 5, 0, { name: "sameName" }), payload);
    assert.strictEqual(result.status, "mapped");
    assert.strictEqual(result.nodeId, "left");
    assert.strictEqual(mapRuntimeFrame(frame(2, "/repo/other.ts", 5, 0, { name: "sameName" }), payload).status, "unmapped");
  });

  test("preserves POSIX case sensitivity and normalizes Windows paths and UNC paths", () => {
    assert.notStrictEqual(normalizeRuntimeSourcePath("/repo/Foo.ts"), normalizeRuntimeSourcePath("/repo/foo.ts"));
    assert.strictEqual(normalizeRuntimeSourcePath("C:/Repo/a/../Foo.ts"), normalizeRuntimeSourcePath("c:\\repo\\Foo.ts"));
    assert.strictEqual(normalizeRuntimeSourcePath("\\\\server\\share\\a.ts"), normalizeRuntimeSourcePath("//SERVER/share/a.ts"));
    assert.strictEqual(normalizeRuntimeSourcePath("file://server/share/a.ts"), normalizeRuntimeSourcePath("\\\\server\\share\\a.ts"));
  });

  test("chooses the innermost nested function range and reports equal-range ambiguity", () => {
    const payload = graph([
      node("outer", "/repo/nested.ts", 0, 30),
      node("inner", "/repo/nested.ts", 5, 10),
    ]);
    assert.strictEqual(mapRuntimeFrame(frame(1, "/repo/nested.ts", 7, 0), payload).nodeId, "inner");
    const ambiguous = graph([node("a", "/repo/nested.ts", 5, 10), node("b", "/repo/nested.ts", 5, 10)]);
    assert.strictEqual(mapRuntimeFrame(frame(2, "/repo/nested.ts", 7, 0), ambiguous).status, "ambiguous");
  });

  test("extracts recursive adjacency and distinguishes static and runtime-only relations", () => {
    const payload = graph([node("caller", "/repo/a.ts", 0, 20), node("callee", "/repo/b.ts", 0, 20)], [
      { id: "static-call", source: "caller", target: "callee", kind: "calls" },
      { id: "jsx", source: "caller", target: "callee", kind: "calls", label: "jsx" },
    ]);
    const observed = buildRuntimeObservation(snapshot([
      frame(2, "/repo/b.ts", 2, 0), frame(1, "/repo/a.ts", 2, 1), frame(3, "/repo/a.ts", 3, 2),
    ]), payload);
    assert.deepStrictEqual(observed.relations.map((relation) => relation.classification), ["matches-static", "runtime-only"]);
    assert.deepStrictEqual(observed.relations[0].staticEdgeIds, ["static-call"]);
    assert.strictEqual(observed.relations[0].sourceNodeId, "caller");
    assert.strictEqual(observed.relations[0].targetNodeId, "callee");
  });

  test("does not infer a synchronous relation across a virtual frame", () => {
    const payload = graph([node("a", "/repo/a.ts", 0, 20), node("b", "/repo/b.ts", 0, 20)]);
    const observed = buildRuntimeObservation(snapshot([
      frame(2, "/repo/b.ts", 2, 0), frame(99, undefined, 0, 1, { presentationHint: "subtle" }), frame(1, "/repo/a.ts", 2, 2),
    ]), payload);
    assert.strictEqual(observed.relations.length, 0);
  });

  test("leaves external or out-of-range frames unmapped", () => {
    const payload = graph([node("local", "/repo/local.ts", 4, 9)]);
    assert.strictEqual(mapRuntimeFrame(frame(1, undefined, 2, 0), payload).status, "unmapped");
    assert.strictEqual(mapRuntimeFrame(frame(2, "/repo/local.ts", 12, 0), payload).status, "unmapped");
  });

  test("invalidates asynchronous replies after continued, session switch, or newer sync", () => {
    const guard = new RuntimeSyncGuard();
    const pending = guard.begin("a");
    assert.strictEqual(guard.isCurrent(pending, "a"), true);
    guard.invalidateSession("a");
    assert.strictEqual(guard.isCurrent(pending, "a"), false);

    const switched = guard.begin("a");
    guard.invalidateAll();
    assert.strictEqual(guard.isCurrent(switched, "a"), false);

    const oldRequest = guard.begin("b");
    const latestRequest = guard.begin("b");
    assert.strictEqual(guard.isCurrent(oldRequest, "b"), false);
    assert.strictEqual(guard.isCurrent(latestRequest, "b"), true);
    assert.strictEqual(guard.isCurrent(latestRequest, "other"), false);
  });

  test("resolves executable positions inside the current TS/JS declaration range", () => {
    const source = "function work() {\n  const value = 1;\n  return value;\n}\n";
    const current = node("work", "/repo/work.ts", 0, 3);
    assert.deepStrictEqual(resolveRuntimeSourceLocation(current, source), {
      line: 1, column: 2, sourceStartLine: 0, sourceStartColumn: 0,
    });
    assert.strictEqual(resolveRuntimeSourceLocation({ ...current, range: { start: { line: 10, character: 0 }, end: { line: 11, character: 0 } } }, source), null);
  });
});
