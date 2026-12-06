import * as assert from "assert";
import { POLICIES, analyzeArchitecture, analyzeLevel, tarjan } from "../architecture/architectureMetrics";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";

const R = "C:/ws";
const node = (id: string, file: string, kind: GraphNode["kind"] = "function"): GraphNode => ({ id, kind, name: id, file, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } } });
const edge = (kind: GraphEdge["kind"], s: string, t: string, tag = ""): GraphEdge => ({ id: `${kind}:${s}->${t}${tag}`, kind, source: s, target: t });

suite("P19-A architecture metrics", () => {
  const g: GraphPayload = {
    nodes: [
      node("a1", `${R}/src/a/a.ts`), node("a2", `${R}/src/a/a.ts`), node("b1", `${R}/src/a/b.ts`), node("c1", `${R}/src/c/c.ts`),
      node("lone", `${R}/src/d/d.ts`), node("pkg", `${R}/node_modules/@scope/pkg/index.d.ts`, "external"), node("lib", "C:/other/lib.d.ts", "external"),
    ],
    edges: [
      edge("calls", "a1", "b1"), edge("calls", "a1", "b1"), // duplicate id: counted once
      edge("calls", "a2", "b1"), { ...edge("references", "b1", "c1"), referenceContexts: ["type"] }, edge("calls", "c1", "a1"),
      edge("calls", "a1", "a2"), edge("calls", "a1", "a1"), // internal + self-loop
      edge("dataflow", "a2", "c1", "@@x"), // excluded by default
      edge("calls", "b1", "pkg"), edge("calls", "b1", "lib"),
    ],
  };

  test("file level: distinct-unit fan, relation counts, internal, externals, instability, the 3-file cycle", () => {
    const r = analyzeLevel({ graph: g, root: R }, "file");
    const m = Object.fromEntries(r.metrics.map((x) => [x.unit, x]));
    assert.deepStrictEqual(r.edgeList, [["src/a/a.ts", "src/a/b.ts", 2], ["src/a/b.ts", "src/c/c.ts", 1], ["src/c/c.ts", "src/a/a.ts", 1]]);
    assert.deepStrictEqual([m["src/a/a.ts"].fanOut, m["src/a/a.ts"].relOut, m["src/a/b.ts"].relIn, m["src/a/a.ts"].internal, m["src/a/a.ts"].selfLoops], [1, 2, 2, 2, 1]);
    assert.strictEqual(m["src/a/b.ts"].externalOut, 2, "a package and a lib file");
    assert.strictEqual(m["src/d/d.ts"].instability, null);
    assert.strictEqual(m["src/a/a.ts"].instability, 0.5);
    assert.deepStrictEqual(r.sccs.map((s) => s.units), [["src/a/a.ts", "src/a/b.ts", "src/c/c.ts"]]);
    assert.strictEqual(r.sccs[0].exampleCycle.length, 3);
    assert.ok(!r.metrics.some((x) => x.unit.includes("node_modules") || x.unit.includes("other")), "externals are not units");
  });

  test("folder level and symbol level", () => {
    const f = analyzeLevel({ graph: g, root: R }, "folder");
    assert.deepStrictEqual(f.edgeList, [["src/a", "src/c", 1], ["src/c", "src/a", 1]]);
    assert.deepStrictEqual(f.sccs.map((s) => s.units), [["src/a", "src/c"]]);
    const s = analyzeLevel({ graph: g, root: R }, "symbol");
    const m = Object.fromEntries(s.metrics.map((x) => [x.unit, x]));
    assert.strictEqual(m.a1.selfLoops, 1);
    assert.strictEqual(m.a1.instability, null, "no instability at symbol level");
    assert.ok(m.a1.symbolOutRatio !== null);
    assert.deepStrictEqual(s.sccs.map((x) => x.units), [["a1", "a2", "b1", "c1"]], "a1 -> a2 -> b1 -> c1 -> a1");
  });

  test("policies: dataflow only when asked; type and value views split references", () => {
    const d = analyzeLevel({ graph: g, root: R, policy: POLICIES.withDataflow }, "file");
    assert.ok(d.edgeList.some(([a, b]) => a === "src/a/a.ts" && b === "src/c/c.ts"));
    const v = analyzeLevel({ graph: g, root: R, policy: POLICIES.value }, "file");
    assert.ok(!v.edgeList.some(([a, b]) => a === "src/a/b.ts" && b === "src/c/c.ts"), "the type edge is not a value edge");
    assert.strictEqual(v.sccs.length, 0, "the cycle needs the type relation");
  });

  test("iterative Tarjan: a 200,000-node chain and ring without stack overflow; deterministic output", () => {
    const n = 200000;
    const adj = Array.from({ length: n }, (_, i) => (i + 1 < n ? [i + 1] : [0]));
    const comp = tarjan(n, adj);
    assert.ok(comp.every((c) => c === comp[0]), "one ring");
    const a = JSON.stringify(analyzeArchitecture({ graph: g, root: R })), b = JSON.stringify(analyzeArchitecture({ graph: g, root: R }));
    assert.strictEqual(a, b);
  });
  test("POSIX case is significant; unknown references are not invented as type or value", () => {
    const graph: GraphPayload = { nodes: [node("a", "/ws/Foo/a.ts", "file"), node("b", "/ws/foo/b.ts", "file"), node("outside", "/WS/foo/c.ts", "file")], edges: [edge("references", "a", "b"), edge("calls", "a", "outside")] };
    const all = analyzeLevel({ graph, root: "/ws" }, "file");
    assert.ok(all.edgeList.some(([a, b]) => a === "Foo/a.ts" && b === "foo/b.ts"));
    assert.strictEqual(all.externalRelations, 1);
    assert.strictEqual(analyzeLevel({ graph, root: "/ws", policy: POLICIES.type }, "file").relations, 0);
    assert.strictEqual(analyzeLevel({ graph, root: "/ws", policy: POLICIES.value }, "file").relations, 0);
  });
  test("dataflow alongside a call does not add another dependency relation", () => {
    const graph: GraphPayload = { nodes: [node("a", `${R}/a.ts`), node("b", `${R}/b.ts`)], edges: [edge("calls", "a", "b"), edge("dataflow", "a", "b", "@@arg")] };
    const result = analyzeLevel({ graph, root: R, policy: POLICIES.withDataflow }, "file");
    assert.deepStrictEqual(result.edgeList, [["a.ts", "b.ts", 1]]);
  });
  test("resolved external and analyzed copies do not duplicate the same relation", () => {
    const source = node(`function:${R}/a.ts:1`, `${R}/a.ts`);
    const target = node(`method:${R}/b.ts:5`, `${R}/b.ts`, "method");
    const external = node(`external:${R}/b.ts:5`, `${R}/b.ts`, "external");
    const graph: GraphPayload = { nodes: [source, target, external], edges: [edge("calls", source.id, target.id), edge("calls", source.id, external.id)] };
    assert.deepStrictEqual(analyzeLevel({ graph, root: R }, "file").edgeList, [["a.ts", "b.ts", 1]]);
  });
  test("Windows drive paths compare without case distinctions", () => {
    const graph: GraphPayload = { nodes: [node("a", "C:/WS/SRC/A.ts", "file"), node("b", "c:/ws/src/b.ts", "file")], edges: [edge("calls", "a", "b")] };
    assert.deepStrictEqual(analyzeLevel({ graph, root: "c:/ws" }, "file").edgeList, [["src/a.ts", "src/b.ts", 1]]);
  });
  test("file-value-only units stay stable across policies", () => {
    const graph: GraphPayload = { nodes: [node("a", `${R}/a.ts`, "file")], edges: [], fileValueUses: [{ source: `${R}/a.ts`, target: `${R}/b.ts` }] };
    for (const policy of [POLICIES.default, POLICIES.type, POLICIES.value]) {
      const report = analyzeLevel({ graph, root: R, policy }, "file");
      assert.deepStrictEqual(report.metrics.map((m) => m.unit).sort(), ["a.ts", "b.ts"]);
      assert.strictEqual(report.metrics.find((m) => m.unit === "b.ts")?.coverage, "referenced-only");
      assert.strictEqual(report.edgeList.length, policy === POLICIES.type ? 0 : 1);
    }
  });
  test("construction suppresses parallel dataflow but independent dataflow remains", () => {
    const graph: GraphPayload = { nodes: [node("a", `${R}/a.ts`), node("b", `${R}/b.ts`), node("c", `${R}/c.ts`)], edges: [edge("constructs", "a", "b"), edge("dataflow", "a", "b", "@@arg"), edge("dataflow", "a", "c", "@@arg")] };
    assert.deepStrictEqual(analyzeLevel({ graph, root: R, policy: POLICIES.withDataflow }, "file").edgeList, [["a.ts", "b.ts", 1], ["a.ts", "c.ts", 1]]);
  });
});
