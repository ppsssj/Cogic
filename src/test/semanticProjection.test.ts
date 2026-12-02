import * as assert from "assert";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import {
  absolutePosition,
  anchorToLayout,
  checkDrawnEdgeKinds,
  checkEdgePartition,
  formatSignature,
  groupCountText,
  overviewCollapsedFiles,
  projectEdges,
  projectNodes,
  semanticallyHidden,
  summarizeFile,
  summarizeFolder,
} from "../shared/semanticProjection";

const R = "/w";
const at = (line: number) => ({ start: { line, character: 0 }, end: { line, character: 1 } });
const node = (id: string, kind: GraphNode["kind"], file: string, extra: Partial<GraphNode> = {}): GraphNode =>
  ({ id, kind, name: id, file, range: at(1), ...extra });
const edge = (id: string, kind: GraphEdge["kind"], source: string, target: string, label?: string): GraphEdge =>
  ({ id, kind, source, target, ...(label ? { label } : {}) });

// /w/src/a.ts, /w/src/b.ts, /w/src/util/c.ts (nested folder), /w/lib/d.ts (other folder)
const A = `${R}/src/a.ts`, B = `${R}/src/b.ts`, C = `${R}/src/util/c.ts`, D = `${R}/lib/d.ts`;
const graph: GraphPayload = {
  nodes: [
    node("file:a", "file", A), node("file:b", "file", B), node("file:c", "file", C), node("file:d", "file", D),
    node("fa1", "function", A), node("fa2", "function", A),
    node("K", "class", B), node("K.m1", "method", B, { parentId: "K" }), node("K.m2", "method", B, { parentId: "K" }),
    node("fc", "function", C, { sig: { params: [{ name: "x", type: "number" }, { name: "y", type: "string", optional: true }], returnType: "void" } }),
    node("fd", "function", D, { signature: "(z) => z" }),
  ],
  edges: [
    edge("e1", "calls", "fa1", "fa2"), // inside a.ts
    edge("e2", "calls", "fa1", "K.m1"), // a -> b
    edge("e3", "calls", "fa2", "K.m2"), // a -> b, same kind and direction: aggregates with e2 when collapsed
    edge("e4", "dataflow", "fa1", "K.m1"), // a -> b, other kind: never merged with calls
    edge("e5", "calls", "K.m1", "fa1"), // b -> a, other direction
    edge("e6", "references", "fc", "fd"), // src/util -> lib
    edge("e7", "calls", "K.m1", "K.m2"), // two members of one class
    edge("e8", "calls", "fa1", "missing"), // endpoint not in the graph
    edge("e9", "calls", "fa1", "fa1"), // true self-loop
    edge("e10", "references", "file:a", "fd"), // module top-level code -> fd
    edge("e2", "calls", "fa1", "K.m1"), // duplicate relation ID: counted once
  ],
};
const set = (...xs: string[]) => new Set(xs);
const allFiles = [A, B, C, D];

suite("P17-B semantic projection: nodes", () => {
  test("representatives and reasons for nested files and folders", () => {
    const none = projectNodes(graph, set(), set(), R);
    assert.deepStrictEqual(none.get("fa1"), { visibleId: "fa1", reason: "visible" });
    assert.deepStrictEqual(none.get("K.m1"), { visibleId: "K", reason: "class-member" });
    assert.deepStrictEqual(none.get("file:a"), { visibleId: "file:a", reason: "file-node" });
    const files = projectNodes(graph, set(A, B), set(), R);
    assert.deepStrictEqual(files.get("K.m1"), { visibleId: "file:b", reason: "file-collapsed" });
    const folder = projectNodes(graph, set(A), set(`${R}/src`), R);
    for (const id of ["fa1", "K.m2", "fc", "file:c"]) {assert.deepStrictEqual(folder.get(id), { visibleId: `folder:${R}/src`, reason: "folder-collapsed" });}
    assert.deepStrictEqual(folder.get("fd"), { visibleId: "fd", reason: "visible" }, "other folder untouched");
    const inner = projectNodes(graph, set(), set(`${R}/src/util`), R);
    assert.strictEqual(inner.get("fc")?.visibleId, `folder:${R}/src/util`, "nested folder");
    assert.strictEqual(inner.get("fa1")?.visibleId, "fa1", "parent folder's own files stay visible");
  });

  test("a hidden selection maps to its representative group; only semantic hiding is reported as such", () => {
    const user = projectNodes(graph, set(C), set(), R); // the user collapsed c.ts
    const overview = projectNodes(graph, overviewCollapsedFiles(allFiles, new Set()), set(), R);
    assert.strictEqual(overview.get("K.m2")?.visibleId, "file:b");
    const hidden = semanticallyHidden(user, overview);
    assert.ok(hidden.has("K.m2") && hidden.has("fa1"));
    assert.ok(!hidden.has("fc"), "c.ts was already collapsed by the user");
  });

  test("Overview collapses every file without touching the user's set", () => {
    const user = set(C);
    const display = overviewCollapsedFiles(allFiles, new Set());
    assert.deepStrictEqual([...display].sort(), [...allFiles].sort());
    assert.deepStrictEqual([...user], [C], "user state unchanged");
    assert.deepStrictEqual([...overviewCollapsedFiles(allFiles, set(B))].sort(), [A, C, D].sort());
  });
});

suite("P17-B semantic projection: relations", () => {
  const states: Array<[string, Set<string>, Set<string>]> = [
    ["structure", set(), set()],
    ["user collapsed c.ts", set(C), set()],
    ["overview", overviewCollapsedFiles(allFiles, new Set()), set()],
    ["overview + collapsed src", overviewCollapsedFiles(allFiles, new Set()), set(`${R}/src`)],
    ["collapsed nested util only", set(), set(`${R}/src/util`)],
  ];

  test("every analyzed relation is drawn, internal or excluded, exactly once, in every state", () => {
    for (const [name, files, folders] of states) {
      const p = projectEdges(graph, files, folders, R);
      assert.deepStrictEqual(checkEdgePartition(graph, p), [], name);
      assert.deepStrictEqual(checkDrawnEdgeKinds(graph, p.drawn), [], name);
    }
  });

  test("Overview: same kind and direction aggregate; other kinds and directions stay separate; internal kept", () => {
    const p = projectEdges(graph, overviewCollapsedFiles(allFiles, new Set()), set(), R);
    const ab = p.drawn.filter((e) => e.source === "file:a" && e.target === "file:b");
    const calls = ab.find((e) => e.kind === "calls");
    const dataflow = ab.find((e) => e.kind === "dataflow");
    assert.deepStrictEqual(calls?.members.map((m) => m.id).sort(), ["e2", "e3"], "distinct relation IDs, e2 once");
    assert.ok(calls?.aggregated && calls.id.startsWith("aggregate:"));
    assert.deepStrictEqual(dataflow?.members.map((m) => m.id), ["e4"]);
    const ba = p.drawn.filter((e) => e.source === "file:b" && e.target === "file:a");
    assert.deepStrictEqual(ba.map((e) => e.members.map((m) => m.id)), [["e5"]], "reverse direction separate");
    assert.deepStrictEqual(calls?.members.find((m) => m.id === "e3"), { id: "e3", source: "fa2", target: "K.m2", label: undefined }, "real endpoints kept");
    // e9 (fa1 -> fa1) is a self-loop in Structure; in Overview it lies inside the collapsed a.ts, so it is internal.
    assert.deepStrictEqual(p.internal.map((e) => [e.id, e.group]).sort(), [["e1", "file:a"], ["e7", "file:b"], ["e9", "file:a"]]);
    assert.ok(calls?.sourceHandleId === "out-control" && dataflow?.sourceHandleId === "out-dataflow", "handles per kind");
  });

  test("Structure keeps class-member relations and drops true self-loops and missing endpoints", () => {
    const p = projectEdges(graph, set(), set(), R);
    const member = p.drawn.find((e) => e.members.some((m) => m.id === "e7"));
    assert.ok(member && member.sourceHandleId === "out-child-K.m1" && member.targetHandleId === "in-child-K.m2");
    const reasons = Object.fromEntries(p.excluded.map((e) => [e.id, e.reason]));
    assert.strictEqual(reasons.e8, "missing-endpoint");
    assert.strictEqual(reasons.e9, "self-loop");
    assert.strictEqual(p.internal.length, 0);
  });

  test("projection is deterministic and independent of relation order", () => {
    const files = overviewCollapsedFiles(allFiles, new Set());
    const a = projectEdges(graph, files, set(), R);
    const b = projectEdges({ ...graph, edges: [...graph.edges].reverse() }, files, set(), R);
    const key = (p: typeof a) => p.drawn.map((e) => `${e.id}=${e.members.map((m) => m.id).sort().join(",")}`).sort();
    assert.deepStrictEqual(key(a), key(b));
    assert.deepStrictEqual(key(a), key(projectEdges(graph, files, set(), R)));
  });

  test("returning to Structure gives exactly the Structure projection back", () => {
    const before = projectEdges(graph, set(C), set(), R);
    projectEdges(graph, overviewCollapsedFiles(allFiles, new Set()), set(), R);
    const after = projectEdges(graph, set(C), set(), R);
    assert.deepStrictEqual(after, before);
  });
});

suite("P17-B semantic projection: layout, summaries, signatures", () => {
  test("anchoring keeps Structure positions and folder sizes; a collapsed file keeps its own size", () => {
    const structure = [
      { id: "folder:/w/src", type: "folderGroup", position: { x: 0, y: 0 }, style: { width: 1200, height: 900 } },
      { id: "file:a", type: "fileGroup", parentNode: "folder:/w/src", position: { x: 34, y: 122 }, style: { width: 700, height: 600 } },
    ];
    const projected = [
      { id: "folder:/w/src", type: "folderGroup", position: { x: 0, y: 0 }, style: { width: 420, height: 300 }, data: 1 },
      { id: "file:a", type: "fileGroup", parentNode: "folder:/w/src", position: { x: 34, y: 122 }, style: { width: 320, height: 176 }, data: 2 },
      { id: "x", type: "fileGroup", parentNode: "folder:/w/src", position: { x: 9, y: 9 }, data: 3 },
    ];
    const out = anchorToLayout(projected, structure);
    assert.deepStrictEqual(out[0].style, { width: 1200, height: 900 });
    assert.deepStrictEqual([out[1].position, out[1].style], [{ x: 34, y: 122 }, { width: 320, height: 176 }]);
    assert.strictEqual(out[2], projected[2], "not in Structure: unchanged");
    assert.strictEqual(out[1].data, 2, "data kept");
    assert.deepStrictEqual(absolutePosition(structure, "file:a"), { x: 34, y: 122 });
  });

  test("summaries count only what the graph holds; count text shared by both renderers", () => {
    const inB = graph.nodes.filter((n) => n.file === B && n.kind !== "file");
    assert.strictEqual(summarizeFile(inB), "1 class · 2 methods");
    assert.strictEqual(summarizeFile([]), "module code");
    assert.strictEqual(summarizeFolder(1, 1), "1 file · 1 element");
    assert.strictEqual(groupCountText("file", 3, true), "3 hidden");
    assert.strictEqual(groupCountText("folder", 2, false), "2 files");
    assert.strictEqual(groupCountText("file", 3, true, "1 class · 2 methods"), "1 class · 2 methods");
  });

  test("signatures as the Inspector shows them", () => {
    assert.strictEqual(formatSignature(graph.nodes.find((n) => n.id === "fc")!), "(x: number, y?: string): void");
    assert.strictEqual(formatSignature(graph.nodes.find((n) => n.id === "fd")!), "(z) => z");
    assert.strictEqual(formatSignature(graph.nodes.find((n) => n.id === "fa1")!), null);
  });
});
