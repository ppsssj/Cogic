import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { analyzeWithWorkspace } from "../analyzer/analyze";
import { mergeGraphPayload, pruneGraphToFile } from "../analyzer/depth";
import { resolveExternalDuplicates } from "../shared/semanticProjection";
import { analyzeLevel, POLICIES } from "../architecture/architectureMetrics";

suite("P19-A2 analysis foundations", function () {
  this.timeout(30000);
  let root: string;
  setup(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), "cogic-p19a2-")); });
  teardown(() => { fs.rmSync(root, { recursive: true, force: true }); });
  function build(files: Record<string, string>, active: string) {
    const paths = Object.entries(files).map(([name, content]) => { const file = path.join(root, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content); return file; });
    return analyzeWithWorkspace({ active: { fileName: path.join(root, active), languageId: "typescript", code: files[active] }, workspaceRoot: root, filePaths: paths, cacheEnabled: false }).graph;
  }
  test("type and value references coexist on one stable edge and policies include both", () => {
    const graph = build({ "target.ts": "export class Model {}", "main.ts": 'import { Model } from "./target"; export function use(x: Model) { return Model; } export function typeOnly(x: Model) {} export function valueOnly() { return Model; }' }, "main.ts");
    const edge = graph.edges.find((e) => e.kind === "references" && graph.nodes.find((n) => n.id === e.source)?.name === "use");
    assert.ok(edge); assert.deepStrictEqual(edge.referenceContexts, ["type", "value"]);
    const contexts = (name: string) => graph.edges.find((e) => e.kind === "references" && graph.nodes.find((n) => n.id === e.source)?.name === name)?.referenceContexts;
    assert.deepStrictEqual(contexts("typeOnly"), ["type"]);
    assert.deepStrictEqual(contexts("valueOnly"), ["value"]);
    for (const policy of [POLICIES.type, POLICIES.value]) { assert.ok(analyzeLevel({ graph, root, policy }, "file").relations > 0); }
  });
  test("constant uses resolve aliases, barrel and shorthand; unused imports and shadowing do not count", () => {
    const files = { "config.ts": "export const MAX_RETRY = 3; export const UNUSED = 4;", "barrel.ts": 'export { MAX_RETRY, UNUSED } from "./config";', "main.ts": 'import { MAX_RETRY as retry, UNUSED } from "./barrel"; function f() { return { retry }; } function shadow(retry: number) { return retry; } export { f, shadow };', "unused.ts": 'import { UNUSED } from "./config"; export function f() { return 1; }' };
    const graph = build(files, "main.ts");
    assert.deepStrictEqual(graph.fileValueUses?.map((u) => [path.basename(u.source), path.basename(u.target)]), [["main.ts", "config.ts"]]);
    assert.strictEqual(build(files, "unused.ts").fileValueUses, undefined);
    const report = analyzeLevel({ graph, root }, "file");
    assert.ok(report.edgeList.some(([a,b]) => a === "main.ts" && b === "config.ts"));
    assert.strictEqual(report.metrics.find((m) => m.unit === "config.ts")?.coverage, "referenced-only");
    assert.strictEqual(report.scope.kind, "partial");
  });
  test("class methods from another file resolve by declaration identity, including returned objects", () => {
    const files = { "classes.ts": "export class A { run() {} } export class B { run() {} } export function make(): A { return new A(); }", "main.ts": 'import { A, B, make } from "./classes"; export function f(a: A, b: B) { a.run(); b.run(); } export function g() { make().run(); }' };
    const first = build(files, "main.ts"), second = build(files, "classes.ts");
    const merged = mergeGraphPayload(first, second)!;
    const { graph, resolution } = resolveExternalDuplicates(merged);
    const methodNodes = second.nodes.filter((n) => n.kind === "method" && n.name.endsWith(".run"));
    assert.strictEqual(methodNodes.length, 2);
    const calls = graph!.edges.filter((e) => e.kind === "calls" && methodNodes.some((n) => n.id === e.target));
    assert.strictEqual(new Set(calls.map((e) => e.target)).size, 2);
    assert.ok(resolution.aliases.size >= 2);
    const g = graph!.nodes.find((n) => n.name === "g");
    assert.ok(calls.some((e) => e.source === g?.id && graph!.nodes.find((n) => n.id === e.target)?.name === "A.run"));
  });
  test("graph merging preserves mixed contexts and deduplicates file uses", () => {
    const edge = { id: "r", kind: "references" as const, source: "a", target: "b" };
    const use = { source: "/ws/a.ts", target: "/ws/b.ts" };
    const merged = mergeGraphPayload({ nodes: [], edges: [{ ...edge, referenceContexts: ["type"] }], fileValueUses: [use] }, { nodes: [], edges: [{ ...edge, referenceContexts: ["value"] }], fileValueUses: [use] })!;
    assert.deepStrictEqual(merged.edges[0].referenceContexts, ["type", "value"]);
    assert.deepStrictEqual(merged.fileValueUses, [use]);
  });
  test("single-file pruning excludes file uses outside its scope", () => {
    const use = { source: "/ws/a.ts", target: "/ws/b.ts" };
    const graph = { nodes: [], edges: [], fileValueUses: [use] };
    assert.strictEqual(pruneGraphToFile(graph, "/ws/a.ts").fileValueUses, undefined);
    assert.deepStrictEqual(mergeGraphPayload(graph, graph)?.fileValueUses, [use]);
  });
});
