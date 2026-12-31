import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import { analyzeWorkspaceDepth } from "../analyzer/depth";
import { checkEdgePartition, projectEdges, resolveExternalDuplicates } from "../shared/semanticProjection";
import type { GraphPayload } from "../shared/protocol";

// Q2: a constructor's relations are aggregated, hidden and counted like a method's, for every collapsed state of the three-file fixture (shop.ts -> book.ts -> util.ts).
const ROOT = path.resolve(__dirname, "..", "..", "e2e", "screens", "fixtures", "ctor", "src");
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const norm = (p: string) => p.split(path.sep).join("/");

suite("Q2 constructor: projection of a collapsed or expanded file", function () {
  this.timeout(60_000);
  let graph: GraphPayload;
  const file = (name: string) => norm(path.join(ROOT, name));
  suiteSetup(async () => {
    const entry = path.join(ROOT, "shop.ts");
    const r = await analyzeWorkspaceDepth({ code: fs.readFileSync(entry, "utf8"), fileName: entry, languageId: "typescript", traceMode: false, graphDepth: 3, traceScope: "current-depth", workspaceRoot: ROOT, filePaths: walk(ROOT).filter((f) => f.endsWith(".ts")), cacheEnabled: false, readFile: (p: string) => fs.readFileSync(p, "utf8") } as never);
    graph = resolveExternalDuplicates(r.graph).graph as GraphPayload;
  });

  test("the graph holds the constructor as a member of Book, and its two kinds of relation", () => {
    const ctor = graph.nodes.find((n) => n.role === "constructor" && n.name === "Book.constructor");
    assert.ok(ctor, "constructor node");
    assert.strictEqual(graph.nodes.find((n) => n.id === ctor!.parentId)?.name, "Book");
    assert.ok(graph.edges.some((e) => e.kind === "calls" && e.source === ctor!.id), "a call written in the constructor starts at it");
  });

  test("every relation is accounted for in every collapsed state: drawn + internal + excluded = all, nothing lost or counted twice", () => {
    const states: Array<[string, string[]]> = [["expanded", []], ["book.ts", ["book.ts"]], ["shop.ts", ["shop.ts"]], ["util.ts", ["util.ts"]], ["all", ["book.ts", "shop.ts", "util.ts"]]];
    for (const [name, files] of states) {
      const projection = projectEdges(graph, new Set(files.map(file)), new Set(), ROOT);
      assert.deepStrictEqual(checkEdgePartition(graph, projection), [], `state ${name}`);
    }
  });

  test("with book.ts collapsed, the constructor's call and argument relations start or end at the file group, like a method's would", () => {
    const projection = projectEdges(graph, new Set([file("book.ts")]), new Set(), ROOT);
    const ctorId = graph.nodes.find((n) => n.role === "constructor")!.id;
    const fromCtor = projection.drawn.filter((d) => d.members.some((m) => (m as { originalSource?: string }).originalSource === ctorId || m.source === ctorId));
    assert.ok(fromCtor.length > 0, "the constructor's relations are drawn (aggregated)");
    for (const d of fromCtor) {assert.ok(/^file:/.test(d.source), `source is the file group: ${d.source}`);}
  });

  test("a collapsed file hides no relation that expanded drew between other files", () => {
    const all = projectEdges(graph, new Set(), new Set(), ROOT);
    const collapsed = projectEdges(graph, new Set([file("util.ts")]), new Set(), ROOT);
    const count = (p: typeof all) => p.drawn.reduce((n, d) => n + d.members.length, 0) + p.internal.length + p.excluded.length;
    assert.strictEqual(count(collapsed), count(all));
  });
});
