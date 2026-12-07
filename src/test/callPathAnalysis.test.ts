import * as assert from "assert";
import { analyzeCallPaths, analyzeCallReachability, isCallPathEndpointReachable, retainCallPathEndpoints } from "../graphDebugger/callPathAnalysis";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";

const node = (id: string, kind: GraphNode["kind"] = "function"): GraphNode => ({ id, kind, name: id, file: "fixture.ts", range: { start: { line: 1, character: 0 }, end: { line: 1, character: 1 } } });
const edge = (id: string, source: string, target: string, kind: GraphEdge["kind"] = "calls", label?: string): GraphEdge => ({ id, source, target, kind, label });
const graph = (nodes: GraphNode[], edges: GraphEdge[]): GraphPayload => ({ nodes, edges });
const analyze = (payload: GraphPayload, start = "a", end = "d", depth = 2) => {
  const result = analyzeCallPaths(payload, start, end, depth);
  assert.strictEqual(result.ok, true);
  return result.ok ? result.analysis : null;
};

suite("Static directed call-path analysis", () => {
  test("computes deterministic forward endpoint candidates using only calls and constructs", () => {
    const payload = graph(["a", "b", "c", "d", "e"].map((id) => node(id)), [
      edge("ab", "a", "b"), edge("bc", "b", "c"), edge("cd-construct", "c", "d", "constructs"),
      edge("jsx", "a", "e", "calls", "jsx"), edge("ref", "a", "e", "references"),
    ]);
    const result = analyzeCallReachability(payload, "a", "forward");
    assert.strictEqual(result.ok, true);
    if (!result.ok) return;
    assert.deepStrictEqual(result.reachability.nodeIds, ["a", "b", "c", "d"]);
    assert.deepStrictEqual(result.reachability.edgeIds, ["ab", "bc", "cd-construct"]);
    assert.strictEqual(isCallPathEndpointReachable(payload, "a", "d", "forward"), true);
    assert.strictEqual(isCallPathEndpointReachable(payload, "a", "e", "forward"), false);
    const depthResult = analyzeCallReachability(payload, "a", "forward", 3);
    assert.strictEqual(depthResult.ok, true);
    assert.strictEqual(depthResult.ok && depthResult.reachability.graphDepth, 3);
  });

  test("computes reverse candidates and permits the existing same-endpoint rule", () => {
    const payload = graph(["a", "b", "c", "d"].map((id) => node(id)), [
      edge("ab", "a", "b"), edge("bc", "b", "c"), edge("dc", "d", "c"), edge("cc", "c", "c"),
    ]);
    const result = analyzeCallReachability(payload, "c", "reverse");
    assert.strictEqual(result.ok, true);
    if (!result.ok) return;
    assert.deepStrictEqual(result.reachability.nodeIds, ["a", "b", "c", "d"]);
    assert.deepStrictEqual(result.reachability.edgeIds, ["ab", "bc", "cc", "dc"]);
    assert.strictEqual(isCallPathEndpointReachable(payload, "c", "c", "reverse"), true);
    assert.strictEqual(isCallPathEndpointReachable(payload, "c", "d", "forward"), false);
    const nonCallablePayload = graph([node("a"), node("file", "file")], [edge("a-file", "a", "file")]);
    assert.strictEqual(isCallPathEndpointReachable(nonCallablePayload, "a", "file", "forward"), false);
  });

  test("forward and reverse explorations preserve branch, merge, cycle, self-call, and isolated-node semantics", () => {
    const payload = graph(["s", "a", "b", "m", "cycle", "isolated"].map((id) => node(id)), [
      edge("sa", "s", "a"), edge("sb", "s", "b"), edge("am", "a", "m"), edge("bm", "b", "m"),
      edge("mc", "m", "cycle"), edge("cm", "cycle", "m"), edge("cc", "cycle", "cycle"),
    ]);
    const forward = analyzeCallReachability(payload, "s", "forward", 2);
    const reverse = analyzeCallReachability(payload, "m", "reverse", 2);
    assert.strictEqual(forward.ok, true);
    assert.strictEqual(reverse.ok, true);
    if (!forward.ok || !reverse.ok) return;
    assert.deepStrictEqual(forward.reachability.nodeIds, ["a", "b", "cycle", "m", "s"]);
    assert.deepStrictEqual(forward.reachability.edgeIds, ["am", "bm", "cc", "cm", "mc", "sa", "sb"]);
    assert.deepStrictEqual(forward.reachability.branchNodeIds, ["cycle", "s"]);
    assert.deepStrictEqual(forward.reachability.mergeNodeIds, ["cycle", "m"]);
    assert.deepStrictEqual(reverse.reachability.nodeIds, ["a", "b", "cycle", "m", "s"]);
    assert.deepStrictEqual(reverse.reachability.edgeIds, ["am", "bm", "cc", "cm", "mc", "sa", "sb"]);
    assert.deepStrictEqual(reverse.reachability.branchNodeIds, ["cycle", "s"]);
    assert.deepStrictEqual(reverse.reachability.mergeNodeIds, ["cycle", "m"]);
    assert.strictEqual(forward.reachability.nodeIds.includes("isolated"), false);
    const isolated = analyzeCallReachability(payload, "isolated", "forward");
    assert.deepStrictEqual(isolated.ok && isolated.reachability.nodeIds, ["isolated"]);
  });

  test("refreshing GraphPayload recomputes candidates and stale endpoints can be removed", () => {
    const before = graph([node("a"), node("b"), node("c")], [edge("ab", "a", "b"), edge("bc", "b", "c")]);
    const after = graph([node("a"), node("b"), node("c")], [edge("ac", "a", "c")]);
    const oldResult = analyzeCallReachability(before, "a", "forward");
    const newResult = analyzeCallReachability(after, "a", "forward");
    assert.deepStrictEqual(oldResult.ok && oldResult.reachability.nodeIds, ["a", "b", "c"]);
    assert.deepStrictEqual(newResult.ok && newResult.reachability.nodeIds, ["a", "c"]);
    assert.strictEqual(isCallPathEndpointReachable(after, "a", "b", "forward"), false);
    assert.deepStrictEqual(retainCallPathEndpoints(after, "a", "removed"), { startId: "a", endId: null });
  });

  test("finds a direct call and preserves its original edge ID", () => {
    const result = analyze(graph([node("a"), node("b")], [edge("call-ab", "a", "b")]), "a", "b");
    assert.strictEqual(result?.reachable, true);
    assert.deepStrictEqual(result?.edgeIds, ["call-ab"]);
    assert.deepStrictEqual(result?.representativePaths, [{ nodeIds: ["a", "b"], edgeIds: ["call-ab"] }]);
    assert.strictEqual(result?.graphDepth, 2);
  });

  test("keeps both directed branch and merge paths in one relevant subgraph", () => {
    const result = analyze(graph(["a", "b", "c", "d", "x"].map((id) => node(id)), [
      edge("ab", "a", "b"), edge("ab-alt", "a", "b"), edge("ac", "a", "c"), edge("bd", "b", "d"), edge("cd", "c", "d"), edge("ax", "a", "x"),
    ]));
    assert.deepStrictEqual(result?.nodeIds, ["a", "b", "c", "d"]);
    assert.deepStrictEqual(result?.branchNodeIds, ["a"]);
    assert.deepStrictEqual(result?.mergeNodeIds, ["d"]);
    assert.strictEqual(result?.representativePaths.length, 2);
  });

  test("reports recursive and mutually recursive cycles separately from representative simple paths", () => {
    const result = analyze(graph(["a", "b", "c", "d"].map((id) => node(id)), [
      edge("ab", "a", "b"), edge("ba", "b", "a"), edge("bc", "b", "c"), edge("cc", "c", "c"), edge("cd", "c", "d"),
    ]));
    assert.strictEqual(result?.reachable, true);
    assert.deepStrictEqual(result?.cyclicComponents, [["a", "b"], ["c"]]);
    assert.deepStrictEqual(result?.representativePaths[0].edgeIds, ["ab", "bc", "cd"]);
  });

  test("returns an empty relevant subgraph when End is unreachable", () => {
    const result = analyze(graph(["a", "b", "c", "d"].map((id) => node(id)), [edge("ab", "a", "b"), edge("cc", "c", "c")]));
    assert.strictEqual(result?.reachable, false);
    assert.deepStrictEqual(result?.nodeIds, []);
    assert.deepStrictEqual(result?.edgeIds, []);
    assert.deepStrictEqual(result?.representativePaths, []);
  });

  test("accepts equal endpoints and distinguishes the trivial identity path from a self-loop", () => {
    const payload = graph([node("a")], [edge("aa", "a", "a")]);
    const result = analyze(payload, "a", "a");
    assert.strictEqual(result?.reachable, true);
    assert.deepStrictEqual(result?.representativePaths, [{ nodeIds: ["a"], edgeIds: [] }]);
    assert.deepStrictEqual(result?.cyclicComponents, [["a"]]);
    assert.deepStrictEqual(result?.edgeIds, ["aa"]);
  });

  test("includes calls and constructs but excludes references, dataflow, updates, and JSX", () => {
    const payload = graph([node("a"), node("b", "class"), node("c")], [
      edge("construct", "a", "b", "constructs"), edge("call", "b", "c"), edge("ref", "a", "c", "references"),
      edge("flow", "a", "c", "dataflow"), edge("update", "a", "c", "updates"), edge("jsx", "a", "c", "calls", "jsx"),
    ]);
    const result = analyze(payload, "a", "c");
    assert.deepStrictEqual(result?.edgeIds, ["construct", "call"]);
  });

  test("excludes missing endpoint edges and validates endpoint existence and kinds", () => {
    const payload = graph([node("a"), node("b"), node("file", "file")], [edge("ab", "a", "b"), edge("missing", "a", "ghost")]);
    assert.deepStrictEqual(analyzeCallPaths(payload, "ghost", "b", 1), { ok: false, reason: "missing-start" });
    assert.deepStrictEqual(analyzeCallPaths(payload, "file", "b", 1), { ok: false, reason: "unsupported-start" });
    assert.deepStrictEqual(analyzeCallPaths(payload, "a", "file", 1), { ok: false, reason: "unsupported-end" });
    assert.deepStrictEqual(analyze(payload, "a", "b")?.edgeIds, ["ab"]);
  });

  test("retains endpoint IDs still present after graph refresh and drops removed IDs", () => {
    const payload = graph([node("kept")], []);
    assert.deepStrictEqual(retainCallPathEndpoints(payload, "kept", "removed"), { startId: "kept", endId: null });
    assert.deepStrictEqual(retainCallPathEndpoints(graph([], []), "removed", "also-removed"), { startId: null, endId: null });
  });

  test("does not conflate same-named methods from different classes", () => {
    const payload = graph([node("class-one.method"), node("class-two.method"), node("end")], [
      edge("class-two-to-end", "class-two.method", "end"),
    ]);
    const result = analyzeCallPaths(payload, "class-one.method", "end", 2);
    assert.strictEqual(result.ok && result.analysis.reachable, false);
    assert.deepStrictEqual(result.ok && result.analysis.edgeIds, []);
  });

  test("connects proven external duplicates across analyzed files and preserves original edge IDs", () => {
    const declaration = {
      ...node("function:/ws/b.ts:20"),
      file: "/ws/b.ts",
      range: { start: { line: 3, character: 0 }, end: { line: 5, character: 1 } },
    };
    const external = {
      ...node("external:/ws/b.ts:20", "external"),
      file: "/ws/b.ts",
      range: declaration.range,
    };
    const start = { ...node("function:/ws/a.ts:0"), file: "/ws/a.ts" };
    const end = { ...node("function:/ws/c.ts:0"), file: "/ws/c.ts" };
    const payload = graph([start, external, declaration, end], [
      edge("call-external", start.id, external.id),
      edge("call-next", declaration.id, end.id),
    ]);

    const result = analyzeCallPaths(payload, start.id, end.id, 3);
    assert.strictEqual(result.ok && result.analysis.reachable, true);
    assert.deepStrictEqual(result.ok && result.analysis.edgeIds, ["call-external", "call-next"]);
    assert.deepStrictEqual(result.ok && result.analysis.representativePaths, [{ nodeIds: [start.id, declaration.id, end.id], edgeIds: ["call-external", "call-next"] }]);
    assert.strictEqual(payload.edges[0].target, external.id, "analysis must not mutate the original GraphPayload");

    const aliasEndpoint = analyzeCallPaths(payload, external.id, end.id, 3);
    assert.strictEqual(aliasEndpoint.ok && aliasEndpoint.analysis.reachable, true);
    assert.strictEqual(aliasEndpoint.ok && aliasEndpoint.analysis.startId, declaration.id);
  });

  test("handles empty and disconnected graphs without throwing", () => {
    assert.deepStrictEqual(analyzeCallPaths(graph([], []), "a", "b", 0), { ok: false, reason: "missing-start" });
    const result = analyze(graph([node("a"), node("b"), node("c")], [edge("bc", "b", "c")]), "a", "c", 0);
    assert.strictEqual(result?.reachable, false);
    assert.deepStrictEqual(result?.nodeIds, []);
  });

  test("is deterministic and reports bounded representative path search", () => {
    const edges = [edge("ab", "a", "b"), edge("ac", "a", "c"), edge("ad", "a", "d"), edge("be", "b", "e"), edge("ce", "c", "e"), edge("de", "d", "e")];
    const payload = graph(["a", "b", "c", "d", "e"].map((id) => node(id)), edges);
    const first = analyzeCallPaths(payload, "a", "e", 3, { maxRepresentativePaths: 2 });
    const second = analyzeCallPaths(payload, "a", "e", 3, { maxRepresentativePaths: 2 });
    assert.deepStrictEqual(first, second);
    assert.strictEqual(first.ok && first.analysis.representativePaths.length, 2);
    assert.strictEqual(first.ok && first.analysis.truncated, true);
    const expansionLimited = analyzeCallPaths(payload, "a", "e", 3, { maxSearchSteps: 1 });
    assert.strictEqual(expansionLimited.ok && expansionLimited.analysis.truncated, true);
  });
});
