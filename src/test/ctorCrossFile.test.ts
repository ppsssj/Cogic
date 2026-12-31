import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { analyzeWorkspaceDepth } from "../analyzer/depth";
import { resolveExternalDuplicates } from "../shared/semanticProjection";
import type { GraphPayload } from "../shared/protocol";

// Q2: a constructor call across files ends at the declared constructor, found by its declaration (as a method is), only when the analysis says so (`ctorTarget`) and that constructor is
// in the graph. The cases below are the ones where a guess would be wrong.
async function analyze(files: Record<string, string>, entry: string, depth: number): Promise<{ raw: GraphPayload; shown: GraphPayload }> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "codegraph-ctor-xfile-"));
  const paths: string[] = [];
  for (const [name, code] of Object.entries(files)) {
    const p = path.join(root, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, code, "utf8");
    paths.push(p);
  }
  fs.writeFileSync(path.join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", strict: true, noEmit: true } }), "utf8");
  const file = path.join(root, entry);
  const r = await analyzeWorkspaceDepth({ code: fs.readFileSync(file, "utf8"), fileName: file, languageId: "typescript", traceMode: false, graphDepth: depth, traceScope: "current-depth", workspaceRoot: root, filePaths: paths, cacheEnabled: false, readFile: (p: string) => fs.readFileSync(p, "utf8") } as never);
  return { raw: r.graph, shown: resolveExternalDuplicates(r.graph).graph as GraphPayload };
}
/** "kind from -> to [label]" with `file:name` for analysed nodes */
const rel = (g: GraphPayload, kinds: string[]) => {
  const nm = (id: string) => { const n = g.nodes.find((x) => x.id === id); return n ? (n.kind === "external" ? n.name : `${path.basename(n.file)}:${n.name}`) : id; };
  return g.edges.filter((e) => kinds.includes(e.kind)).map((e) => `${e.kind} ${nm(e.source)} -> ${nm(e.target)}${e.label ? ` [${e.label}]` : ""}`).sort();
};
const BOOK = "export class Book {\n  constructor(readonly title: string, readonly pages: number = 1) {}\n  open() {}\n}\n";

suite("Q2 constructor across files", function () {
  this.timeout(120_000);

  test("an explicit constructor in another file, file analysed: `constructs` at the class, the arguments on the constructor", async () => {
    const { shown } = await analyze({ "book.ts": BOOK, "shop.ts": "import { Book } from \"./book\";\nexport function stock() { return new Book(\"Daily\", 120); }\n" }, "shop.ts", 2);
    assert.deepStrictEqual(rel(shown, ["constructs", "dataflow"]), ["constructs shop.ts:stock -> book.ts:Book", "dataflow shop.ts:stock -> book.ts:Book.constructor [pages <- 120]", "dataflow shop.ts:stock -> book.ts:Book.constructor [title <- \"Daily\"]"]);
  });

  test("the same, file not analysed (depth 1): nothing is re-targeted and no second external node appears", async () => {
    const { raw, shown } = await analyze({ "book.ts": BOOK, "shop.ts": "import { Book } from \"./book\";\nexport function stock() { return new Book(\"Daily\", 120); }\n" }, "shop.ts", 1);
    assert.ok(!shown.nodes.some((n) => n.role === "constructor"));
    assert.deepStrictEqual(rel(shown, ["dataflow"]).map((r) => r.split(" -> ")[1]), ["new Book (book.ts) [pages <- 120]", "new Book (book.ts) [title <- \"Daily\"]"]);
    assert.deepStrictEqual(shown.nodes.filter((n) => n.kind === "external").length, 1, "one external node, as before");
    assert.strictEqual(raw.edges.filter((e) => e.ctorTarget).length, 2, "the analysis still says where the constructor is declared");
  });

  test("an inherited constructor from another file: the class that is created keeps `constructs`, the arguments end on the base class's constructor", async () => {
    const files = { "book.ts": BOOK, "special.ts": "import { Book } from \"./book\";\nexport class Special extends Book { tag = 1; }\n", "shop.ts": "import { Special } from \"./special\";\nexport function make() { return new Special(\"x\", 2); }\n" };
    const full = await analyze(files, "shop.ts", 3);
    assert.deepStrictEqual(rel(full.shown, ["constructs", "dataflow"]), ["constructs shop.ts:make -> special.ts:Special", "dataflow shop.ts:make -> book.ts:Book.constructor [pages <- 2]", "dataflow shop.ts:make -> book.ts:Book.constructor [title <- \"x\"]"]);
    const partial = await analyze(files, "shop.ts", 2);   // Book is not analysed: its constructor is not in the graph, so the arguments stay at Special
    assert.ok(rel(partial.shown, ["dataflow"]).every((r) => /-> special\.ts:Special \[/.test(r)), rel(partial.shown, ["dataflow"]).join("\n"));
  });

  test("several levels of inheritance across files: the arguments end on the constructor that declares them", async () => {
    const files = { "a.ts": BOOK.replace("Book", "A"), "b.ts": "import { A } from \"./a\";\nexport class B extends A {}\n", "c.ts": "import { B } from \"./b\";\nexport class C extends B {}\n", "main.ts": "import { C } from \"./c\";\nexport function f() { return new C(\"t\"); }\n" };
    const { shown } = await analyze(files, "main.ts", 5);
    assert.deepStrictEqual(rel(shown, ["constructs", "dataflow"]), ["constructs main.ts:f -> c.ts:C", "dataflow main.ts:f -> a.ts:A.constructor [title <- \"t\"]"]);
  });

  test("super(...) across files: the derived constructor calls the base constructor, the arguments go there; a base without a constructor reaches the one it inherits", async () => {
    const direct = await analyze({ "book.ts": BOOK, "d.ts": "import { Book } from \"./book\";\nexport class D extends Book { constructor() { super(\"s\", 3); } }\n" }, "d.ts", 2);
    assert.deepStrictEqual(rel(direct.shown, ["calls", "dataflow"]), ["calls d.ts:D.constructor -> book.ts:Book.constructor", "dataflow d.ts:D.constructor -> book.ts:Book.constructor [pages <- 3]", "dataflow d.ts:D.constructor -> book.ts:Book.constructor [title <- \"s\"]"]);
    const via = await analyze({ "book.ts": BOOK, "mid.ts": "import { Book } from \"./book\";\nexport class Mid extends Book {}\n", "d.ts": "import { Mid } from \"./mid\";\nexport class D extends Mid { constructor() { super(\"s\"); } }\n" }, "d.ts", 3);
    assert.ok(rel(via.shown, ["calls"]).includes("calls d.ts:D.constructor -> book.ts:Book.constructor"), rel(via.shown, ["calls"]).join("\n"));
  });

  test("overloads across files: the arguments end on the one constructor node, labelled by the overload the checker selected", async () => {
    const shape = "export class Shape {\n  constructor(name: string);\n  constructor(name: string, sides: number);\n  constructor(name: string, sides?: number) {}\n}\n";
    const { shown } = await analyze({ "shape.ts": shape, "main.ts": "import { Shape } from \"./shape\";\nexport function f() { new Shape(\"tri\"); new Shape(\"sq\", 4); }\n" }, "main.ts", 2);
    assert.deepStrictEqual(rel(shown, ["dataflow"]), ["dataflow main.ts:f -> shape.ts:Shape.constructor [name <- \"sq\"]", "dataflow main.ts:f -> shape.ts:Shape.constructor [name <- \"tri\"]", "dataflow main.ts:f -> shape.ts:Shape.constructor [sides <- 4]"]);
  });

  test("a class without a declared constructor, in another file: nothing to re-target, no `ctorTarget` anywhere", async () => {
    const { raw, shown } = await analyze({ "plain.ts": "export class Plain { show() { return 1; } }\n", "main.ts": "import { Plain } from \"./plain\";\nexport function f() { return new Plain(); }\n" }, "main.ts", 2);
    assert.deepStrictEqual(rel(shown, ["constructs", "dataflow"]), ["constructs main.ts:f -> plain.ts:Plain"]);
    assert.ok(!raw.edges.some((e) => e.ctorTarget));
  });

  test("outside the analysis: a class of the TypeScript library or of a file that is not analysed gets no constructor target", async () => {
    const { raw } = await analyze({ "main.ts": "export function f() { return [new Map<string, number>(), new Error(\"x\"), new Date(0)]; }\n" }, "main.ts", 2);
    assert.ok(!raw.edges.some((e) => e.ctorTarget), "a library constructor is nobody's node");
  });

  test("an ordinary DATAFLOW (a function's arguments) is never touched, whatever else is in the graph", async () => {
    const { raw, shown } = await analyze({ "book.ts": BOOK, "util.ts": "export function make(a: string) { return a; }\n", "main.ts": "import { Book } from \"./book\";\nimport { make } from \"./util\";\nexport function f() { make(\"x\"); return new Book(\"t\"); }\n" }, "main.ts", 2);
    const flow = raw.edges.filter((e) => e.kind === "dataflow" && /a <- /.test(e.label ?? ""));
    assert.strictEqual(flow.length, 1);
    assert.strictEqual(flow[0].ctorTarget, undefined);
    assert.ok(rel(shown, ["dataflow"]).includes("dataflow main.ts:f -> util.ts:make [a <- \"x\"]"));
  });

  test("a dataflow edge that does not carry `ctorTarget` is not re-targeted merely because its class has a constructor", () => {
    const g: GraphPayload = {
      nodes: [
        { id: "class:/w/b.ts:0", kind: "class", name: "B", file: "/w/b.ts", range: { start: { line: 0, character: 0 }, end: { line: 9, character: 0 } } },
        { id: "method:/w/b.ts:20", kind: "method", role: "constructor", name: "B.constructor", file: "/w/b.ts", parentId: "class:/w/b.ts:0", range: { start: { line: 1, character: 2 }, end: { line: 2, character: 3 } } },
        { id: "function:/w/m.ts:0", kind: "function", name: "f", file: "/w/m.ts", range: { start: { line: 0, character: 0 }, end: { line: 1, character: 0 } } },
      ],
      edges: [
        { id: "dataflow:f->B@@a <- 1@@arg#0", kind: "dataflow", source: "function:/w/m.ts:0", target: "class:/w/b.ts:0", label: "a <- 1" },
        { id: "dataflow:f->B@@b <- 2@@arg#1", kind: "dataflow", source: "function:/w/m.ts:0", target: "class:/w/b.ts:0", label: "b <- 2", ctorTarget: { file: "/w/b.ts", pos: 20 } },
      ],
    };
    const out = resolveExternalDuplicates(g).graph as GraphPayload;
    assert.strictEqual(out.edges[0].target, "class:/w/b.ts:0", "no evidence: stays at the class");
    assert.strictEqual(out.edges[1].target, "method:/w/b.ts:20", "declared constructor found by file and position");
    assert.deepStrictEqual(out.edges[1].resolvedFrom, { target: "class:/w/b.ts:0" });
  });

  test("two classes with the same name in different files: each call ends on its own class's constructor", async () => {
    const one = "export class Book {\n  constructor(readonly a: number) {}\n}\n", two = "export class Book {\n  constructor(readonly b: string) {}\n}\n";
    const { shown } = await analyze({ "one.ts": one, "two.ts": two, "main.ts": "import { Book } from \"./one\";\nimport { Book as Other } from \"./two\";\nexport function f() { new Book(1); new Other(\"x\"); }\n" }, "main.ts", 2);
    assert.deepStrictEqual(rel(shown, ["dataflow"]), ["dataflow main.ts:f -> one.ts:Book.constructor [a <- 1]", "dataflow main.ts:f -> two.ts:Book.constructor [b <- \"x\"]"]);
  });
});
