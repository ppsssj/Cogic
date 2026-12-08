import * as assert from "assert";
import type { GraphEdge, GraphNode, GraphPayload, RuntimeDebugStackFrame, RuntimeDebugStackSnapshot } from "../shared/protocol";
import { buildRuntimeObservation, mapRuntimeFrame, normalizeRuntimeSourcePath, RuntimeSyncGuard, selectRuntimeSyncThread, stopEventForThread } from "../runtime/runtimeObservation";
import { resolveRuntimeSourceLocation } from "../runtime/runtimeSourceLocation";
import { isReusableObservationBreakpoint, isRuntimeEndpointCandidate } from "../runtime/runtimeObservationPolicy";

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
  test("accepts only executable source candidates and unconditional matching breakpoints", () => {
    assert.ok(isRuntimeEndpointCandidate(node("a", "/repo/a.ts", 0, 3)));
    for (const candidate of [node("c", "/repo/a.ts", 0, 3, "class"), node("x", "/repo/a.ts", 0, 3, "external"), node("a", "relative.ts", 0, 3), node("a", "/repo/a.py", 0, 3)]) {
      assert.strictEqual(isRuntimeEndpointCandidate(candidate), false);
    }
    assert.ok(isReusableObservationBreakpoint({ enabled: true }, 2, 2));
    for (const bp of [{ enabled: false }, { enabled: true, condition: "x" }, { enabled: true, hitCondition: "2" }, { enabled: true, logMessage: "x" }]) {
      assert.strictEqual(isReusableObservationBreakpoint(bp, 2, 2), false);
    }
    assert.strictEqual(isReusableObservationBreakpoint({ enabled: true }, 0, 2), false);
  });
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

  test("matches cross-file external aliases without changing original graph or relation IDs", () => {
    const payload = graph([node("function:/a:0", "/a", 0, 10), node("function:/b:0", "/b", 0, 10), node("external:/b:0", "/b", 0, 10, "external")], [
      { id: "original", source: "function:/a:0", target: "external:/b:0", kind: "calls" },
    ]);
    const before = JSON.stringify(payload);
    const result = buildRuntimeObservation(snapshot([frame(2, "/b", 1, 0), frame(1, "/a", 1, 1)]), payload);
    assert.strictEqual(result.relations[0].classification, "matches-static");
    assert.deepStrictEqual(result.relations[0].staticEdgeIds, ["original"]);
    assert.strictEqual(JSON.stringify(payload), before);
    const ambiguous = graph([...payload.nodes, node("method:/b:0", "/b", 0, 10, "method")], payload.edges);
    const uncertain = buildRuntimeObservation(snapshot([frame(2, "/b", 1, 0), frame(1, "/a", 1, 1)]), ambiguous);
    assert.strictEqual(uncertain.relations[0].classification, "unresolved");
    assert.deepStrictEqual(uncertain.relations[0].staticEdgeIds, []);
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
  test("keeps stop metadata attached to the stopped thread", () => {
    const event = { stopEventId: 7 };
    assert.strictEqual(selectRuntimeSyncThread("dap.stopped", 1, 2), 2);
    assert.strictEqual(selectRuntimeSyncThread("active-stack-item", 1, 2), 1);
    assert.strictEqual(stopEventForThread(1, 2, event), undefined);
    assert.strictEqual(stopEventForThread(2, 2, event), event);
    assert.strictEqual(stopEventForThread(1, undefined, event), undefined);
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
import { projectObservation, compatibleObservation, observationForRequest } from "../graphDebugger/observationProjection";
import { createHoverPreview, shouldFocusFrame } from "../graphDebugger/interaction";

suite("Scoped observation display", () => {
  const payload = graph(["a","b","c","d"].map(id => node(id, "/" + id, 0, 9)), [
    {id:"ab", source:"a", target:"b", kind:"calls"},
    {id:"bc", source:"b", target:"c", kind:"calls"},
    {id:"ad", source:"a", target:"d", kind:"calls"},
  ]);
  test("classifies same-snapshot evidence, merges repeated overlays and preserves static topology", () => {
    const original = JSON.stringify(payload);
    const sample = (files: string[]) => ({ observation: buildRuntimeObservation(snapshot(files.map((file,i) => frame(i, file, 1,i))), payload) });
    const repeated = sample(["/c","/a"]);
    const ambiguous = sample(["/d","/a"]);
    Object.assign(ambiguous.observation.relations[0], {status:"ambiguous", classification:"unresolved", staticEdgeIds:[]});
    const projection = projectObservation(payload, payload.edges, { snapshots:[sample(["/b","/a"]), repeated, repeated, ambiguous, sample(["/unknown","/a"])] });
    assert.deepStrictEqual([...projection.observed], ["ab"]);
    assert.deepStrictEqual(projection.staticOnly, ["bc"]);
    assert.deepStrictEqual([...projection.uncertain], ["ad"]);
    assert.deepStrictEqual(projection.overlay.map(e => [e.source,e.target]), [["a","c"]]);
    assert.strictEqual(projection.unresolved, 2);
    assert.strictEqual(JSON.stringify(payload), original);
  });
  test("scope changes invalidate observation overlays", () => {
    const state = {graphRevision:"r",graphDepth:2,start:{nodeId:"a"},end:{nodeId:"b"}};
    assert.strictEqual(compatibleObservation(state,"r",2,"a","b"),state);
    for (const [revision,depth,start,end] of [["s",2,"a","b"],["r",3,"a","b"],["r",2,"b","a"]] as const)
      {assert.strictEqual(compatibleObservation(state,revision,depth,start,end),null);}
  });
  test("accepts an error only for its current request and debug session", () => {
    const error = { requestId: "current", sessionId: "s", status: "Error", reason: "conflict" };
    assert.strictEqual(observationForRequest(error, "current", "s"), error);
    assert.strictEqual(observationForRequest(error, "old", "s"), null);
    assert.strictEqual(observationForRequest(error, "current", "other"), null);
    assert.strictEqual(observationForRequest(error, "current", undefined), null);
  });
  test("excludes out-of-scope static observations without inventing runtime-only edges", () => {
    const samples = ["/b", "/a"].map((file, i) => frame(i, file, 1, i));
    const observation = buildRuntimeObservation(snapshot(samples), payload);
    const result = projectObservation(payload, [payload.edges[1]], { snapshots: [{ observation }] });
    assert.deepStrictEqual([...result.observed], []);
    assert.deepStrictEqual(result.staticOnly, ["bc"]);
    assert.deepStrictEqual(result.overlay, []);
  });
  test("hover revisits reuse analysis and leaving a candidate clears the preview", () => {
    const preview = createHoverPreview(payload,2);
    const first = preview("a","b");
    assert.ok(first);
    assert.strictEqual(preview("a",null),null);
    assert.strictEqual(preview("a","b"),first);
    assert.notStrictEqual(createHoverPreview(payload,3)("a","b"),first);
  });
  test("return while follow is off targets only the requested frame", () => {
    assert.ok(shouldFocusFrame("a",false,"a"));
    assert.ok(!shouldFocusFrame("b",false,"a"));
    assert.ok(shouldFocusFrame("b",true,null));
    assert.ok(!shouldFocusFrame(null,true,"a"));
  });
});
