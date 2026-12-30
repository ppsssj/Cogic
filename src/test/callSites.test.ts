import * as assert from "assert";
import { analyzeFiles } from "./analyzerCoverage.test";
import { mergeGraphPayload } from "../shared/graphMerge";
import { EDGE_SITE_CAP, type GraphEdge, type GraphEdgeKind, type GraphPayload } from "../shared/protocol";

// COMP-S3: one relation keeps every place it is written, without a second edge.
const COOKIE = `export function serialize(name: string, value: string, opt: number): string { return name + value + opt; }
export function generate(name: string, value: string, opt: number): string {
  if (opt > 1) { return serialize('__Secure-' + name, value, opt); }
  if (opt > 2) { return serialize('__Host-' + name, value, opt); }
  return serialize(name, value, opt);
}
`;
/** 1-based "line:column" of the n-th (0-based) occurrence of `needle` in `src`. */
const at = (src: string, needle: string, nth = 0) => {
  let i = -1;
  for (let k = 0; k <= nth; k++) { i = src.indexOf(needle, i + 1); assert.ok(i >= 0, `${needle} #${nth}`); }
  const before = src.slice(0, i);
  return `${before.split("\n").length}:${i - before.lastIndexOf("\n")}`;
};
const nodeId = (g: GraphPayload, name: string) => g.nodes.find((n) => n.name === name && n.kind !== "external")?.id ?? g.nodes.find((n) => n.name === name)!.id;
const between = (g: GraphPayload, kind: GraphEdgeKind, from: string, to: string) => g.edges.filter((e) => e.kind === kind && e.source === nodeId(g, from) && e.target === nodeId(g, to));
const lineCols = (e: GraphEdge | undefined) => (e?.sites ?? []).map((s) => `${s.line}:${s.column}`);
/** The analysis names files by their temporary path; make two runs comparable. */
const norm = (g: GraphPayload) => JSON.stringify(g.edges.map((e) => [e.id, e.sites, e.siteCount])).replace(/(?:[A-Za-z]:|\/)[^"@>]*?codegraph-coverage-[A-Za-z0-9]+/g, "<root>");

suite("COMP-S3 call sites", () => {
  test("three calls to one function: one calls edge, three sites in source order; the same value reaching the same parameter keeps its three argument positions", () => {
    const g = analyzeFiles({ "cookie.ts": COOKIE }, "cookie.ts");
    const calls = between(g, "calls", "generate", "serialize");
    assert.strictEqual(calls.length, 1, "no second edge");
    assert.deepStrictEqual(lineCols(calls[0]), [at(COOKIE, "serialize(", 1), at(COOKIE, "serialize(", 2), at(COOKIE, "serialize(", 3)]);
    const value = between(g, "dataflow", "generate", "serialize").filter((e) => e.label === "value <- value");
    assert.strictEqual(value.length, 1, "value <- value is still one relation");
    assert.deepStrictEqual(lineCols(value[0]), [at(COOKIE, "value, opt", 0), at(COOKIE, "value, opt", 1), at(COOKIE, "value, opt", 2)], "the three argument positions (the COMP-S3 case)");
    const name = between(g, "dataflow", "generate", "serialize").filter((e) => /^name <- /.test(String(e.label)));
    assert.strictEqual(name.length, 3, "name <- expression differs by expression: one edge each, one site each");
    assert.ok(name.every((e) => e.sites?.length === 1));
  });

  test("a single call has exactly one site: file as the analysis names it, 1-based line and column of the called name", () => {
    const src = "export function f(x: number) { return x; }\nexport function g() { return f(1); }\n";
    const g = analyzeFiles({ "a.ts": src }, "a.ts");
    const call = between(g, "calls", "g", "f");
    assert.strictEqual(call.length, 1);
    assert.deepStrictEqual(lineCols(call[0]), [at(src, "f(1)")]);
    assert.ok(/a\.ts$/.test(call[0].sites![0].file));
    assert.strictEqual(call[0].siteCount, undefined, "siteCount only when more are found than listed");
  });

  test("two calls on one line are two sites (different columns); no position is listed twice on any edge", () => {
    const src = "export function f(x: number) { return x; }\nexport function g() { return f(1) + f(2); }\n";
    const g = analyzeFiles({ "a.ts": src }, "a.ts");
    assert.deepStrictEqual(lineCols(between(g, "calls", "g", "f")[0]), [at(src, "f(1)"), at(src, "f(2)")]);
    for (const e of g.edges) { const keys = (e.sites ?? []).map((s) => `${s.file}|${s.line}|${s.column}`); assert.strictEqual(new Set(keys).size, keys.length, e.id); }
  });

  test("edge ids and the relation set do not depend on the number of calls (only the sites do)", () => {
    const one = analyzeFiles({ "a.ts": "export function f(x: number) { return x; }\nexport function g() { return f(1); }\n" }, "a.ts");
    const three = analyzeFiles({ "a.ts": "export function f(x: number) { return x; }\nexport function g() { f(1); f(1); return f(1); }\n" }, "a.ts");
    const ids = (g: GraphPayload) => g.edges.map((e) => e.id.replace(/(?:[A-Za-z]:|\/)[^@>]*?codegraph-coverage-[A-Za-z0-9]+/g, "<root>").replace(/:\d+/g, ":N")).sort();
    assert.deepStrictEqual(ids(three), ids(one));
    assert.ok(!three.edges.some((e) => /site/.test(e.id)), "a site never enters an id");
    assert.strictEqual(between(three, "calls", "g", "f")[0].sites!.length, 3);
  });

  test("deterministic: the same analysis twice gives the same payload", () => {
    assert.strictEqual(norm(analyzeFiles({ "cookie.ts": COOKIE }, "cookie.ts")), norm(analyzeFiles({ "cookie.ts": COOKIE }, "cookie.ts")));
  });

  test("the list is capped; siteCount is the real number and the listed ones are the first in order", () => {
    const n = EDGE_SITE_CAP + 10;
    const g = analyzeFiles({ "a.ts": `export function f(x: number) { return x; }\nexport function g() {\n${Array.from({ length: n }, () => "  f(1);").join("\n")}\n}\n` }, "a.ts");
    const call = between(g, "calls", "g", "f")[0];
    assert.strictEqual(call.sites?.length, EDGE_SITE_CAP);
    assert.strictEqual(call.siteCount, n);
    assert.strictEqual(call.sites![0].line, 3);
    assert.strictEqual(call.sites![EDGE_SITE_CAP - 1].line, 3 + EDGE_SITE_CAP - 1);
  });

  test("constructs record the class name position; references are not touched", () => {
    const src = "export class C { constructor(public n: number) {} }\nexport function make() { new C(1); return new C(2); }\nexport const v = C;\n";
    const g = analyzeFiles({ "a.ts": src }, "a.ts");
    assert.deepStrictEqual(lineCols(between(g, "constructs", "make", "C")[0]), [at(src, "C(1)"), at(src, "C(2)")]);
    assert.ok(g.edges.filter((e) => e.kind === "references").every((e) => e.sites === undefined));
  });

  test("merging two analyses of the same relation unions the sites in order, once each", () => {
    const edge = (sites: Array<[number, number]>): GraphEdge => ({ id: "e", kind: "calls", source: "s", target: "t", sites: sites.map(([line, column]) => ({ file: "f.ts", line, column })) });
    const g = (e: GraphEdge): GraphPayload => ({ nodes: [], edges: [e] });
    assert.deepStrictEqual(lineCols(mergeGraphPayload(g(edge([[5, 1], [2, 1]])), g(edge([[2, 1], [9, 3]])))!.edges[0]), ["2:1", "5:1", "9:3"]);
  });
});
