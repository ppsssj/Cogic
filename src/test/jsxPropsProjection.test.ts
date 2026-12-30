import * as assert from "assert";
import { formatPropValue, projectJsxProps } from "../shared/jsxPropsProjection";
import type { JsxProp, JsxSite } from "../shared/protocol";

const prop = (name: string, valueKind: JsxProp["valueKind"], valueText?: string, receivedAs: string | null = null): JsxProp => ({
  name,
  valueKind,
  ...(valueText === undefined ? {} : { valueText }),
  delivered: "yes",
  receivedAs,
});
const site = (file: string, line: number, props: JsxProp[], extra: Partial<JsxSite> = {}): JsxSite => ({
  file,
  line,
  column: 1,
  props,
  spreads: [],
  children: null,
  propsParameter: null,
  ...extra,
});

suite("jsxPropsProjection", () => {
  test("formatPropValue shows the source text", () => {
    assert.strictEqual(formatPropValue("boolean-shorthand", undefined), "true");
    assert.strictEqual(formatPropValue("string", ""), "(value text not recorded)");
    assert.strictEqual(formatPropValue("identifier", "x"), "{x}");
    assert.strictEqual(formatPropValue("jsx", "<A />"), "{<A />}");
    assert.strictEqual(formatPropValue("jsx", "text"), "text");
    assert.strictEqual(formatPropValue("number", "3"), "3");
  });

  test("empty list", () => {
    assert.deepStrictEqual(projectJsxProps([]), { siteCount: 0, props: [], spreads: [], childrenSites: 0, complete: true });
  });

  test("groups values, is order independent and does not mutate", () => {
    const a = Object.freeze(site("b.tsx", 1, [prop("__proto__", "string", '"x"', "p")]));
    const b = Object.freeze(site("a.tsx", 2, [prop("__proto__", "string", '"x"'), prop("id", "number", "1")], { children: { count: 1 } }));
    const r1 = projectJsxProps([a, b]);
    const r2 = projectJsxProps([b, a]);
    assert.deepStrictEqual(r1, r2);
    assert.deepStrictEqual(r1.props.map((p) => p.name), ["__proto__", "id"]);
    assert.strictEqual(r1.props[0].passedAtSites, 2);
    assert.strictEqual(r1.props[0].receivedAs, "p");
    assert.deepStrictEqual(r1.props[0].values, [{ kind: "string", display: '"x"', sites: 2 }]);
    assert.strictEqual(r1.childrenSites, 1);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(r1)), r1);
  });

  test("spreads: unknown makes the projection incomplete, known does not", () => {
    const known = site("a.tsx", 1, [], { spreads: [{ expression: "{a: 1}", names: ["a"] }] });
    const unknown = site("a.tsx", 2, [], { spreads: [{ expression: "rest", names: null }] });
    assert.strictEqual(projectJsxProps([known]).complete, true);
    const r = projectJsxProps([known, unknown]);
    assert.strictEqual(r.complete, false);
    assert.deepStrictEqual(r.spreads.map((s) => s.expression), ["rest", "{a: 1}"]);
  });
});
