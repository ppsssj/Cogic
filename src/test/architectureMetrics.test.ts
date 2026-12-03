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
      edge("calls", "a2", "b1"), edge("references", "b1", "c1"), edge("calls", "c1", "a1"),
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
});
