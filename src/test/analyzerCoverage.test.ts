import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { analyzeWithWorkspace } from "../analyzer/analyze";
import type { GraphPayload } from "../shared/protocol";

// Relations C1 defines that the analyzer missed (C1 audit follow-up): decorators, default parameters,
// call/apply/bind/super, JSX props. Each feature has positive and negative cases.

export function analyzeFiles(files: Record<string, string>, active: string, tsconfig?: object): GraphPayload {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "codegraph-coverage-"));
  const paths: string[] = [];
  for (const [name, code] of Object.entries(files)) {
    const p = path.join(root, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, code, "utf8");
    paths.push(p);
  }
  fs.writeFileSync(
    path.join(root, "tsconfig.json"),
    JSON.stringify(tsconfig ?? { compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", strict: true, noEmit: true, experimentalDecorators: true, jsx: "react-jsx" } }),
    "utf8",
  );
  const activePath = path.join(root, active);
  return analyzeWithWorkspace({
    active: { fileName: activePath, languageId: active.endsWith(".tsx") ? "typescriptreact" : "typescript", code: files[active] },
    workspaceRoot: root,
    filePaths: paths,
    cacheEnabled: false,
  }).graph;
}

/** "kind source -> target [label]" with file nodes named "<file>" and external suffixes removed. */
export function relations(graph: GraphPayload, kinds?: string[]): string[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  return graph.edges
    .filter((e) => !kinds || kinds.includes(e.kind))
    .map((e) => {
      const s = byId.get(e.source)!;
      const t = byId.get(e.target)!;
      const name = (n: typeof s) => (n.kind === "file" ? "<file>" : n.name.replace(/ \(.*\)( \[lib\])?$/, ""));
      return `${e.kind} ${name(s)} -> ${name(t)}${e.kind === "dataflow" && e.label ? ` [${e.label}]` : ""}`;
    })
    .sort();
}

suite("Coverage: decorators (C1-4)", function () {
  this.timeout(30_000);
  const source = [
    `function Get(path: string): MethodDecorator { return () => {}; }`,
    `function Body(): ParameterDecorator { return () => {}; }`,
    `function Inject(token: unknown): ParameterDecorator { return () => {}; }`,
    `function Tag(name: string): ClassDecorator { return () => {}; }`,
    `class Dto {}`,
    `class Repo {}`,
    `@Tag("users")`,
    `export class UserController {`,
    `  constructor(@Inject(Repo) private repo: Repo) {}`,
    `  @Get(":id")`,
    `  find(@Body() dto: Dto) { return dto; }`,
    `}`,
  ].join("\n");

  test("method and method-parameter decorator factories are calls with dataflow, owned like class decorators", () => {
    const r = relations(analyzeFiles({ "main.ts": source }, "main.ts"), ["calls", "dataflow"]);
    for (const expected of [
      "calls <file> -> Tag",
      "calls <file> -> Get",
      "calls <file> -> Body",
      "calls <file> -> Inject",
      'dataflow <file> -> Get [path <- ":id"]',
      "dataflow <file> -> Inject [token <- Repo]",
    ]) {
      assert.ok(r.includes(expected), `${expected}\n${r.join("\n")}`);
    }
  });

  test("decorator relations are not attributed to the decorated method or class", () => {
    const r = relations(analyzeFiles({ "main.ts": source }, "main.ts"));
    assert.ok(!r.some((x) => /^(calls|dataflow) UserController\.find -> (Get|Body)/.test(x)), r.join("\n"));
    assert.ok(!r.some((x) => /^(calls|dataflow) UserController -> (Tag|Inject)/.test(x)), r.join("\n"));
    // the reference inside @Inject(Repo) belongs to the decorator's owner; the parameter type stays the class's
    assert.ok(r.includes("references <file> -> Repo"), r.join("\n"));
    assert.ok(r.includes("references UserController -> Repo"), r.join("\n"));
    assert.ok(r.includes("references UserController.find -> Dto"), r.join("\n"));
  });

  test("a decorator of a class declared inside a function is owned by that function", () => {
    const r = relations(analyzeFiles({
      "main.ts": `function Get(p: string): MethodDecorator { return () => {}; }\nexport function makeController() {\n  class Local { @Get("x") run() { return 1; } }\n  return Local;\n}\n`,
    }, "main.ts"), ["calls"]);
    assert.ok(r.includes("calls makeController -> Get"), r.join("\n"));
    assert.ok(!r.includes("calls <file> -> Get"), r.join("\n"));
  });
});

suite("Coverage: default parameter initializers", function () {
  this.timeout(30_000);
  const source = [
    `function defaultName() { return "anon"; }`,
    `function now() { return 0; }`,
    `class Options { constructor(public level: number) {} }`,
    `function pick(fallback: () => number) { return fallback; }`,
    `export function greet(name: string = defaultName()) { return name; }`,
    `export class Clock {`,
    `  constructor(public start: number = now()) {}`,
    `  tick(at: number = now()) { return at; }`,
    `}`,
    `export const shout = (text: string = defaultName()) => text;`,
    `export function configure({ options = new Options(2) }: { options?: Options } = {}) { return options; }`,
    `export function plain(count = 3, label = "x") { return count + label.length; }`,
    `export function asValue(fn = pick(now)) { return fn; }`,
  ].join("\n");

  test("calls, constructs and dataflow inside default values belong to the callable (constructor: the class)", () => {
    const r = relations(analyzeFiles({ "main.ts": source }, "main.ts"), ["calls", "constructs", "dataflow"]);
    for (const expected of [
      "calls greet -> defaultName",
      "calls Clock.tick -> now",
      "calls Clock -> now",
      "calls shout -> defaultName",
      "constructs configure -> Options",
      "dataflow configure -> Options [level <- 2]",
      "calls asValue -> pick",
    ]) {
      assert.ok(r.includes(expected), `${expected}\n${r.join("\n")}`);
    }
    assert.ok(!r.some((x) => x.startsWith("calls <file> -> now")), "a constructor default is not top-level code");
  });

  test("plain default values add no relation; a function passed as a value stays a reference", () => {
    const g = analyzeFiles({ "main.ts": source }, "main.ts");
    assert.ok(!relations(g).some((x) => / plain -> /.test(x)), relations(g).join("\n"));
    assert.ok(relations(g, ["references"]).includes("references asValue -> now"), relations(g).join("\n"));
    assert.ok(!relations(g, ["calls"]).includes("calls asValue -> now"), "now is passed, not called");
  });
});
