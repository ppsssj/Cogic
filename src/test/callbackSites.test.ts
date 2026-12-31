import * as assert from "assert";
import * as os from "os";
import * as path from "path";
import { analyzeWorkspaceDepth } from "../analyzer/depth";
import type { GraphEdge, GraphPayload } from "../shared/protocol";

// Q4: a call written inside an anonymous callback lists the call it is an argument of and the callback; the relation itself (ends, id, sites) is the same as without the note.
const SRC = [
  "function save(x: string) {}",
  "function load() {}",
  "function process(items: string[]) {",
  "  items.forEach(item => {",
  "    save(item);",
  "  });",
  "  save('direct');",
  "  const r = items.map(function (it) { return load(); });",
  "  items.filter(a => [a].forEach(b => save(b)));",
  "}",
].join("\n");

suite("Q4 anonymous callbacks: call context of a call site", function () {
  this.timeout(60_000);
  let graph: GraphPayload;
  const edge = (from: string, to: string): GraphEdge => {
    const id = (n: string) => graph.nodes.find((x) => x.name === n)!.id;
    return graph.edges.find((e) => e.kind === "calls" && e.source === id(from) && e.target === id(to))!;
  };
  suiteSetup(async () => {
    const file = path.join(os.tmpdir(), "q4-callbacks.ts");
    const r = await analyzeWorkspaceDepth({ code: SRC, fileName: file, languageId: "typescript", traceMode: false, graphDepth: 1, traceScope: "current-depth", workspaceRoot: os.tmpdir(), filePaths: [file], cacheEnabled: false, readFile: async () => SRC } as never);
    graph = r.graph as GraphPayload;
  });

  test("process -> save: the relation is one edge with three sites; two sit in callbacks, the direct one has no entry", () => {
    const e = edge("process", "save");
    assert.ok(e, "process -> save");
    assert.strictEqual(e.sites?.length, 3);
    assert.deepStrictEqual(e.callbackSites?.map((c) => [c.line, c.chain.map((x) => x.via)]), [[5, ["items.forEach"]], [9, ["items.filter", "[a].forEach"]]]);
    assert.strictEqual(e.callbackSites?.[0].chain[0].callback, "item => { … }");
  });

  test("a function expression is a callback too; an expression body is shown as written", () => {
    assert.strictEqual(edge("process", "load").callbackSites?.[0].chain[0].callback, "function (it) { … }");
    assert.strictEqual(edge("process", "save").callbackSites?.[1].chain[1].callback, "b => save(b)");
  });

  test("a relation with only direct calls has no callbackSites", () => {
    assert.strictEqual(graph.edges.some((e) => e.kind !== "calls" && e.callbackSites), false);
  });
});
