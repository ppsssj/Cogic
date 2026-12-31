import * as assert from "assert";
import * as os from "os";
import * as path from "path";
import { analyzeWorkspaceDepth } from "../analyzer/depth";
import { decoratedBy, decoratorCaption, decoratorDefinition, withDecorators } from "../shared/decoratorInfo";
import type { GraphPayload } from "../shared/protocol";

// Q5: decorators are kept as information on the class / method node; the relations they make (calls from the module's top level) are the same as before.
const SRC = [
  "function Log(): ClassDecorator { return () => {}; }",
  "function Route(p: string, ...more: string[]): MethodDecorator { return () => {}; }",
  "function Plain(t: any, k?: any) {}",
  "@Log()",
  "class UserService {",
  "  @Route('/a', 'b', 'c', 'd', 'e') @Plain",
  "  save() {}",
  "  @Plain prop = 1;",
  "}",
  "class OrderService { place() {} }",
].join("\n");

suite("Q5 decorators", function () {
  this.timeout(60_000);
  let g: GraphPayload;
  const node = (name: string) => g.nodes.find((n) => n.name === name)!;
  suiteSetup(async () => {
    const file = path.join(os.tmpdir(), "q5-services.ts");
    const r = await analyzeWorkspaceDepth({ code: SRC, fileName: file, languageId: "typescript", traceMode: false, graphDepth: 1, traceScope: "current-depth", workspaceRoot: os.tmpdir(), filePaths: [file], cacheEnabled: false, readFile: async () => SRC } as never);
    g = r.graph as GraphPayload;
  });

  test("a decorated class and method are told apart from an undecorated class", () => {
    assert.deepStrictEqual(node("UserService").decorators?.map((d) => [d.name, d.call, d.line, d.column]), [["Log", true, 4, 2]]);
    assert.strictEqual(node("OrderService").decorators, undefined);
    assert.strictEqual(node("OrderService.place").decorators, undefined);
  });

  test("several decorators on one method: source order, arguments as written, extra arguments counted, a decorator without a call", () => {
    const d = node("UserService.save").decorators!;
    assert.deepStrictEqual(d.map((x) => [x.name, x.call]), [["Route", true], ["Plain", false]]);
    assert.deepStrictEqual(d[0].args, ["'/a'", "'b'", "'c'", "'d'"]);
    assert.strictEqual(d[0].moreArgs, 1);
    assert.strictEqual(decoratorCaption(node("UserService.save"), 200), "@Route('/a', 'b', 'c', 'd', … +1) @Plain");
  });

  test("the definition is found through the existing relation (the call's site, or the reference); a decorator on a property is not recorded (not a node)", () => {
    assert.strictEqual(decoratorDefinition(g, node("UserService"), node("UserService").decorators![0])?.name, "Log");
    const save = node("UserService.save");
    assert.deepStrictEqual(save.decorators!.map((d) => decoratorDefinition(g, save, d)?.name), ["Route", "Plain"]);
    assert.deepStrictEqual(decoratedBy(g, node("Log")).map((x) => x.node.name), ["UserService"]);
  });

  test("the relations are what they were: the module's top level calls the decorator functions; no node or edge kind for a decorator", () => {
    const file = g.nodes.find((n) => n.kind === "file")!;
    const calls = g.edges.filter((e) => e.kind === "calls" && e.source === file.id).map((e) => g.nodes.find((n) => n.id === e.target)!.name).sort();
    assert.deepStrictEqual(calls, ["Log", "Route"]);
    assert.deepStrictEqual([...new Set(g.nodes.map((n) => n.kind))].sort(), ["class", "file", "function", "method"]);
  });
});

suite("Q5 decorators where a signature replaces the location (Detail, Focus Detail)", () => {
  const route = { decorators: [{ name: "Route", call: true, args: ["'/a'"], line: 6, column: 4 }, { name: "Plain", call: false, args: [], line: 6, column: 19 }] };
  test("the decorators stay after the signature; no decorators leave the line as it was", () => {
    assert.strictEqual(withDecorators("(): void", route), "(): void · @Route('/a') @Plain");
    assert.strictEqual(withDecorators("(): void", {}), "(): void");
  });
});
