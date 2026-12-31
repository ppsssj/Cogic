import * as assert from "assert";
import { analyzeFiles } from "./analyzerCoverage.test";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";

// Q2: an explicitly declared constructor is a node, a member of its class like a method. `constructs` still ends at the class; the arguments end at the constructor.
const NOTEBOOK = `class Notebook {
  constructor(title: string) {
    console.log(title);
  }

  open() {}
}

function main() {
  new Notebook("Daily");
}
`;
const byName = (g: GraphPayload, name: string): GraphNode => g.nodes.find((n) => n.name === name && n.kind !== "external")!;
const label = (g: GraphPayload, id: string) => g.nodes.find((n) => n.id === id)?.name ?? id;
/** "kind from -> to [label]" of every edge of the given kinds */
const rel = (g: GraphPayload, kinds: string[] = ["calls", "constructs", "dataflow", "references", "updates"]) =>
  g.edges.filter((e) => kinds.includes(e.kind)).map((e) => `${e.kind} ${label(g, e.source)} -> ${label(g, e.target)}${e.label ? ` [${e.label}]` : ""}`);

suite("Q2 constructor node", () => {
  test("the survey example: the constructor is a member of the class, beside the method; the class keeps its node", () => {
    const g = analyzeFiles({ "n.ts": NOTEBOOK }, "n.ts");
    const cls = byName(g, "Notebook"), ctor = byName(g, "Notebook.constructor"), open = byName(g, "Notebook.open");
    assert.strictEqual(ctor.kind, "method");
    assert.strictEqual(ctor.role, "constructor");
    assert.strictEqual(ctor.parentId, cls.id);
    assert.strictEqual(open.parentId, cls.id);
    assert.strictEqual(open.role, undefined, "a method has no role");
    assert.deepStrictEqual(ctor.sig?.params, [{ name: "title", type: "string" }]);
    assert.strictEqual(ctor.range.start.line, 1, "the constructor's own declaration range, for the source jump");
    assert.deepStrictEqual(g.nodes.filter((n) => n.role).map((n) => n.name), ["Notebook.constructor"]);
  });

  test("`constructs` ends at the class; the argument goes to the constructor; the call inside the body is owned by the constructor", () => {
    const g = analyzeFiles({ "n.ts": NOTEBOOK }, "n.ts");
    assert.deepStrictEqual(rel(g, ["constructs", "dataflow"]), ["constructs main -> Notebook", "dataflow main -> Notebook.constructor [title <- \"Daily\"]"]);
    assert.ok(rel(g, ["calls", "dataflow"]).every((r) => !/^(calls|dataflow) Notebook -> /.test(r)), "nothing of the constructor body is left on the class");
  });

  test("a class that declares no constructor gets no constructor node; `new` ends at the class", () => {
    const g = analyzeFiles({ "p.ts": "export class Plain { show() { return 1; } }\nexport function f() { return new Plain(); }\n" }, "p.ts");
    assert.ok(!g.nodes.some((n) => n.role));
    assert.deepStrictEqual(rel(g, ["constructs", "dataflow"]), ["constructs f -> Plain"]);
  });

  test("an inherited constructor is the base class's: `constructs` ends at the new class, the arguments at the base constructor; the derived class gets no constructor node", () => {
    const src = "export class A { constructor(id: number, tag: string) {} }\nexport class B extends A { go() {} }\nexport class C extends B { run() {} }\nexport function f() { new B(1, \"b\"); new C(2, \"c\"); }\n";
    const g = analyzeFiles({ "i.ts": src }, "i.ts");
    assert.deepStrictEqual(g.nodes.filter((n) => n.role).map((n) => n.name), ["A.constructor"]);
    assert.deepStrictEqual(rel(g, ["constructs", "dataflow"]).sort(), [
      "constructs f -> B", "constructs f -> C",
      "dataflow f -> A.constructor [id <- 1]", "dataflow f -> A.constructor [id <- 2]",
      "dataflow f -> A.constructor [tag <- \"b\"]", "dataflow f -> A.constructor [tag <- \"c\"]",
    ]);
  });

  test("overloads: one node (the implementation, as for methods); the arguments use the overload the checker selected", () => {
    const src = "export class Shape {\n  constructor(name: string);\n  constructor(name: string, sides: number);\n  constructor(name: string, sides?: number) {}\n}\nexport function f() { new Shape(\"tri\"); new Shape(\"sq\", 4); }\n";
    const g = analyzeFiles({ "s.ts": src }, "s.ts");
    assert.strictEqual(g.nodes.filter((n) => n.role).length, 1, "the overload signatures are not declarations of their own");
    assert.deepStrictEqual(rel(g, ["dataflow"]).sort(), ["dataflow f -> Shape.constructor [name <- \"sq\"]", "dataflow f -> Shape.constructor [name <- \"tri\"]", "dataflow f -> Shape.constructor [sides <- 4]"]);
  });

  test("optional, default and rest parameters are in the constructor's signature as for a method", () => {
    const src = "export class T { constructor(public a: number, b = 2, c?: string, ...rest: string[]) {} }\n";
    const g = analyzeFiles({ "t.ts": src }, "t.ts");
    assert.deepStrictEqual(byName(g, "T.constructor").sig?.params.map((p) => [p.name, p.optional ?? false]), [["a", false], ["b", true], ["c", true], ["rest", false]]);
  });

  test("super(...): the derived constructor calls the base constructor when the base declares one (the base class when it does not); the arguments go there", () => {
    const src = "export class A { constructor(id: number) {} }\nexport class D extends A { constructor(id: number) { super(id); } }\nexport class P { }\nexport class Q extends P { constructor() { super(); } }\n";
    const g = analyzeFiles({ "s.ts": src }, "s.ts");
    assert.deepStrictEqual(rel(g, ["calls", "dataflow"]).sort(), ["calls D.constructor -> A.constructor", "calls Q.constructor -> P", "dataflow D.constructor -> A.constructor [id <- id]"]);
    assert.ok(!g.edges.some((e) => e.kind === "constructs"), "super is not a constructs relation");
  });

  test("relations written in the constructor (body and parameter defaults) belong to the constructor; instance field initializers stay with the class", () => {
    const src = "function now() { return 1; }\nfunction mk() { return 2; }\nexport class K {\n  f = mk();\n  constructor(a: number = now()) { mk(); }\n}\n";
    const g = analyzeFiles({ "k.ts": src }, "k.ts");
    assert.deepStrictEqual(rel(g, ["calls"]).sort(), ["calls K -> mk", "calls K.constructor -> mk", "calls K.constructor -> now"]);
  });

  test("a constructor without a body (an ambient class) and a class from the TypeScript library make no node", () => {
    const g = analyzeFiles({ "a.ts": "declare class Amb { constructor(a: number); }\nexport class E extends Error {}\nexport function f() { return [new Amb(1), new E()]; }\n" }, "a.ts");
    assert.ok(!g.nodes.some((n) => n.role));
  });

  test("a class declared inside a function: its constructor is a member of that class", () => {
    const g = analyzeFiles({ "l.ts": "export function f() {\n  class Local { constructor(x: number) {} }\n  return new Local(1);\n}\n" }, "l.ts");
    const ctor = byName(g, "Local.constructor");
    assert.strictEqual(ctor.parentId, byName(g, "Local").id);
    assert.deepStrictEqual(rel(g, ["constructs", "dataflow"]), ["constructs f -> Local", "dataflow f -> Local.constructor [x <- 1]"]);
  });

  test("sites keep their meaning: `constructs` at the class name written after `new`, the argument edge at the argument", () => {
    const g = analyzeFiles({ "n.ts": NOTEBOOK }, "n.ts");
    const c = g.edges.find((e) => e.kind === "constructs") as GraphEdge;
    const d = g.edges.find((e) => e.kind === "dataflow") as GraphEdge;
    assert.deepStrictEqual(c.sites?.map((s) => [s.line, s.column]), [[10, 7]]);
    assert.deepStrictEqual(d.sites?.map((s) => [s.line, s.column]), [[10, 16]]);
  });

  test("the payload is deterministic", () => {
    const run = () => JSON.stringify(analyzeFiles({ "n.ts": NOTEBOOK }, "n.ts")).replace(/codegraph-coverage-[A-Za-z0-9]+/g, "R");
    assert.strictEqual(run(), run());
  });
});
