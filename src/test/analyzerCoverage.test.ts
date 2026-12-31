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

  test("calls, constructs and dataflow inside default values belong to the callable (constructor: the constructor node, Q2)", () => {
    const r = relations(analyzeFiles({ "main.ts": source }, "main.ts"), ["calls", "constructs", "dataflow"]);
    for (const expected of [
      "calls greet -> defaultName",
      "calls Clock.tick -> now",
      "calls Clock.constructor -> now",
      "calls shout -> defaultName",
      "constructs configure -> Options",
      "dataflow configure -> Options.constructor [level <- 2]",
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

suite("Coverage: call / apply / bind / super", function () {
  this.timeout(30_000);
  const source = [
    `function add(a: number, b: number) { return a + b; }`,
    `function greet(greeting: string) { return greeting + "!"; }`,
    `export function viaCall() { return add.call(null, 1, 2); }`,
    `export function viaApply() { return add.apply(null, [3, 4]); }`,
    `export function viaApplyTuple(t: [number, number]) { return add.apply(null, t); }`,
    `export function viaApplyArray(xs: number[]) { return add.apply(null, xs as [number, number]); }`,
    `export function viaBound() { const inc = add.bind(null, 1); return inc(5); }`,
    `export function viaBoundNoArgs() { const bound = greet.bind(null); return greet.call(null, "hi") + bound("yo"); }`,
    `export function viaBindInline() { return add.bind(null, 7)(8); }`,
    `export function bindOnly() { return add.bind(null, 1); }`,
  ].join("\n");

  test("call and apply call the target; thisArg is not a parameter; bound calls start after bound arguments", () => {
    const r = relations(analyzeFiles({ "main.ts": source }, "main.ts"), ["calls", "dataflow"]);
    for (const expected of [
      "calls viaCall -> add", "dataflow viaCall -> add [a <- 1]", "dataflow viaCall -> add [b <- 2]",
      "calls viaApply -> add", "dataflow viaApply -> add [a <- 3]", "dataflow viaApply -> add [b <- 4]",
      "calls viaApplyTuple -> add", "dataflow viaApplyTuple -> add [a <- t[0]]", "dataflow viaApplyTuple -> add [b <- t[1]]",
      "calls viaBound -> add", "dataflow viaBound -> add [b <- 5]",
      "calls viaBoundNoArgs -> greet", 'dataflow viaBoundNoArgs -> greet [greeting <- "hi"]', 'dataflow viaBoundNoArgs -> greet [greeting <- "yo"]',
      "calls viaBindInline -> add", "dataflow viaBindInline -> add [b <- 8]",
    ]) {
      assert.ok(r.includes(expected), `${expected}\n${r.join("\n")}`);
    }
    assert.ok(!r.some((x) => /dataflow viaCall -> add \[a <- null\]/.test(x)), "thisArg is not mapped");
    assert.ok(!r.some((x) => x.startsWith("dataflow viaBound -> add [a <-")), "the bound argument is not re-mapped at the call");
  });

  test("bind alone is not a call; the receiver stays a reference", () => {
    const g = analyzeFiles({ "main.ts": source }, "main.ts");
    assert.ok(!relations(g, ["calls"]).includes("calls bindOnly -> add"), relations(g).join("\n"));
    assert.ok(relations(g, ["references"]).includes("references bindOnly -> add"), relations(g).join("\n"));
  });

  test("user-defined call/apply/bind methods, reassignable bound values and unknown targets are not Function.prototype calls", () => {
    const r = relations(analyzeFiles({
      "main.ts": [
        `function add(a: number, b: number) { return a + b; }`,
        `function sub(a: number, b: number) { return a - b; }`,
        `const api = { call(x: number) { return x; }, bind(x: number) { return x; } };`,
        `export function userMethods() { return api.call(1) + api.bind(2); }`,
        `export function reassigned(flag: boolean) { let g = add.bind(null); if (flag) { g = sub.bind(null); } return g(1, 2); }`,
        `export function dynamic(fns: Array<(a: number, b: number) => number>) { return fns[0].call(null, 1, 2); }`,
      ].join("\n"),
    }, "main.ts"), ["calls"]);
    assert.ok(r.includes("calls userMethods -> api.call") && r.includes("calls userMethods -> api.bind"), r.join("\n"));
    assert.ok(!r.some((x) => /^calls reassigned -> (add|sub)$/.test(x)), `a let binding is not traced\n${r.join("\n")}`);
    assert.ok(!r.some((x) => x.startsWith("calls dynamic ->")), r.join("\n"));
  });

  test("super(...) calls the base class's declared constructor (the base class when it is in another file) with arguments to it; super.method() calls the base method (Q2: the calls are owned by the constructor node)", () => {
    const r = relations(analyzeFiles({
      "base.ts": `export class RemoteBase { constructor(public n: number) {} describe() { return "r"; } }\n`,
      "main.ts": [
        `import { RemoteBase } from "./base";`,
        `class LocalBase { constructor(public n: number) {} describe() { return "l"; } }`,
        `export class A extends LocalBase { constructor() { super(1); } describe() { return super.describe(); } }`,
        `export class B extends RemoteBase { constructor() { super(2); } describe() { return super.describe(); } }`,
      ].join("\n"),
    }, "main.ts"), ["calls", "dataflow"]);
    for (const expected of [
      "calls A.constructor -> LocalBase.constructor", "dataflow A.constructor -> LocalBase.constructor [n <- 1]", "calls A.describe -> LocalBase.describe",
      "calls B.constructor -> RemoteBase", "dataflow B.constructor -> RemoteBase [n <- 2]", "calls B.describe -> RemoteBase.describe",
    ]) {
      assert.ok(r.includes(expected), `${expected}\n${r.join("\n")}`);
    }
  });
});

suite("Coverage: JSX props (JP-0 stage 1) and JSX tag references (D-4)", function () {
  this.timeout(30_000);
  const shims = `declare module "react/jsx-runtime";\ndeclare namespace JSX { interface IntrinsicElements { [name: string]: any } }\n`;
  const source = [
    `function Badge({ text, ...rest }: { text: string; tone?: string }) { return <span>{text}{rest.tone}</span>; }`,
    `function Card(props: { title: string; count: number; active?: boolean; children?: unknown }) { return <div>{props.title}</div>; }`,
    `function Empty() { return <i />; }`,
    `export function Page({ name }: { name: string }) {`,
    `  const extra = { count: 2 };`,
    `  return (`,
    `    <Card title={name.toUpperCase()} count={1} active key="k" {...extra} {...{ tone: "x" }}>`,
    `      <Badge text={name} tone="info" />`,
    `      <Badge text="second" />`,
    `      <Empty />`,
    `    </Card>`,
    `  );`,
    `}`,
  ].join("\n");
  const jsxEdges = (g: GraphPayload) => {
    const byId = new Map(g.nodes.map((n) => [n.id, n]));
    return g.edges.filter((e) => e.kind === "calls" && e.label === "jsx").map((e) => ({ from: byId.get(e.source)!.name, to: byId.get(e.target)!.name, sites: e.jsx?.sites ?? [] }));
  };

  test("props are named properties with value kinds and how the component receives them; sites stay separate", () => {
    const edges = jsxEdges(analyzeFiles({ "shims.d.ts": shims, "main.tsx": source }, "main.tsx"));
    const card = edges.find((e) => e.to === "Card")!;
    assert.strictEqual(card.sites.length, 1);
    const site = card.sites[0];
    assert.strictEqual(site.propsParameter, "props");
    assert.deepStrictEqual(site.props.map((p) => [p.name, p.valueKind, p.delivered, p.receivedAs]), [
      ["title", "expression", "yes", "props.title"],
      ["count", "number", "yes", "props.count"],
      ["active", "boolean-shorthand", "yes", "props.active"],
      ["key", "string", "no", null],
    ]);
    assert.deepStrictEqual(site.spreads, [{ expression: "extra", names: null }, { expression: '{ tone: "x" }', names: ["tone"] }]);
    assert.deepStrictEqual(site.children, { count: 3 });
    const badge = edges.find((e) => e.to === "Badge")!;
    assert.strictEqual(badge.sites.length, 2, "two use sites of Badge in Page keep their own props");
    assert.deepStrictEqual(badge.sites[0].props.map((p) => [p.name, p.valueKind, p.receivedAs]), [["text", "identifier", "text"], ["tone", "string", "...rest"]]);
    assert.deepStrictEqual(badge.sites[1].props.map((p) => [p.name, p.valueText]), [["text", '"second"']]);
    const empty = edges.find((e) => e.to === "Empty")!;
    assert.deepStrictEqual(empty.sites[0].props, []);
    assert.strictEqual(empty.sites[0].propsParameter, null);
  });

  test("props make no dataflow and no positional argIndex; JSX tags make no references (D-4); intrinsic tags make nothing", () => {
    const g = analyzeFiles({ "shims.d.ts": shims, "main.tsx": source }, "main.tsx");
    const r = relations(g);
    assert.ok(!r.some((x) => /^dataflow Page -> (Card|Badge|Empty)/.test(x)), r.join("\n"));
    assert.ok(!r.some((x) => /^references Page -> (Card|Badge|Empty)$/.test(x)), r.join("\n"));
    assert.deepStrictEqual(r.filter((x) => x.startsWith("calls Page")), ["calls Page -> Badge", "calls Page -> Card", "calls Page -> Empty"]);
    assert.ok(!g.edges.some((e) => e.kind === "calls" && e.label !== "jsx" && e.jsx), "only JSX calls carry props");
  });

  test("a ref prop is marked as React-version dependent; a component in another file still gets props", () => {
    const g = analyzeFiles({
      "shims.d.ts": shims,
      "Field.tsx": `export function Field(props: { label: string; ref?: unknown }) { return <input />; }\n`,
      "main.tsx": `import { Field } from "./Field";\nexport function Form() { const r = {}; return <Field label="Name" ref={r} />; }\n`,
    }, "main.tsx");
    const field = jsxEdges(g).find((e) => e.to.startsWith("Field"))!;
    assert.deepStrictEqual(field.sites[0].props.map((p) => [p.name, p.delivered, p.receivedAs]), [["label", "yes", "props.label"], ["ref", "react-version-dependent", "props.ref"]]);
  });
});

suite("Coverage: argument positions with a `this` parameter and bound rest parameters", function () {
  this.timeout(30_000);

  test("a TypeScript `this` parameter takes no argument position (plain call, call, apply, tuple, bind)", () => {
    const r = relations(analyzeFiles({
      "main.ts": [
        `type Context = { id: number };`,
        `function f(this: Context, value: string, n: number) { return value + n + this.id; }`,
        `const ctx: Context = { id: 1 };`,
        `export function direct(o: { f: typeof f; id: number }) { return o.f("d", 1); }`,
        `export function viaCall() { return f.call(ctx, "c", 2); }`,
        `export function viaApply() { return f.apply(ctx, ["a", 3]); }`,
        `export function viaTuple(t: [string, number]) { return f.apply(ctx, t); }`,
        `export function viaBind() { const g = f.bind(ctx, "b"); return g(4); }`,
      ].join("\n"),
    }, "main.ts"), ["dataflow"]);
    const ids = analyzeFiles({ "main.ts": `function f(this: { id: number }, value: string) { return value; }\nexport function g() { return f.call({ id: 1 }, "v"); }\n` }, "main.ts")
      .edges.filter((e) => e.kind === "dataflow").map((e) => e.id.split("@@").pop());
    assert.deepStrictEqual(ids, ["arg#0"], "value is argIndex 0");
    for (const expected of [
      'dataflow direct -> f [value <- "d"]', "dataflow direct -> f [n <- 1]",
      'dataflow viaCall -> f [value <- "c"]', "dataflow viaCall -> f [n <- 2]",
      'dataflow viaApply -> f [value <- "a"]', "dataflow viaApply -> f [n <- 3]",
      "dataflow viaTuple -> f [value <- t[0]]", "dataflow viaTuple -> f [n <- t[1]]",
      "dataflow viaBind -> f [n <- 4]",
    ]) {
      assert.ok(r.includes(expected), `${expected}\n${r.join("\n")}`);
    }
    assert.ok(!r.some((x) => x.includes("[this <-")), r.join("\n"));
  });

  test("after the bound arguments use up the fixed parameters, later arguments go to the rest parameter", () => {
    const g = analyzeFiles({
      "main.ts": [
        `function sum(...numbers: number[]) { return numbers.length; }`,
        `export function restBound() { const bound = sum.bind(null, 1); return bound(2); }`,
        `function mixed(a: string, b: number, ...rest: boolean[]) { return a + b + rest.length; }`,
        `export function mixedBound1() { const m = mixed.bind(null, "x"); return m(5, true); }`,
        `export function mixedBound2() { const m = mixed.bind(null, "x", 6); return m(true); }`,
        `export function mixedBound3() { const m = mixed.bind(null, "x", 6, true); return m(false); }`,
      ].join("\n"),
    }, "main.ts");
    const byId = new Map(g.nodes.map((n) => [n.id, n.name]));
    const r = g.edges.filter((e) => e.kind === "dataflow").map((e) => `${byId.get(e.source)} -> ${byId.get(e.target)} [${e.label}] ${e.id.split("@@").pop()}`).sort();
    assert.deepStrictEqual(r, [
      "mixedBound1 -> mixed [...rest <- true] arg#2",
      "mixedBound1 -> mixed [b <- 5] arg#1",
      "mixedBound2 -> mixed [...rest <- true] arg#2",
      "mixedBound3 -> mixed [...rest <- false] arg#2",
      "restBound -> sum [...numbers <- 2] arg#0",
    ]);
  });
});
