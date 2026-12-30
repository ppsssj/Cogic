// Regression tests of the props label of a JSX relation edge (Q3 unit 2b, design of AH-16). Pure: the label model, the visibility rule, the font size and the
// decision which drawn edge carries a label. They descend from the independent acceptance suite of AH-14/AH-15 (frozen in the agent-harness repository, version 1);
// the expectations that depend on the owner's AH-16 design are version 2 here. All wording and numbers are the owner's design and are changed in one place.
import * as assert from "assert";
import { nominalFontPx, propsEdgeLabelFrom, propsLabelForDrawnEdge, propsLabelVisible, type PropsEdgeLabel } from "../shared/jsxPropsEdgeLabel";
import type { JsxProp, JsxSite } from "../shared/protocol";

function prop(name: string, valueKind: JsxProp["valueKind"], valueText?: string, delivered: JsxProp["delivered"] = "yes"): JsxProp {
  return { name, valueKind, ...(valueText !== undefined ? { valueText } : {}), delivered, receivedAs: null };
}
function site(line: number, props: JsxProp[], extra: Partial<JsxSite> = {}): JsxSite {
  return { file: "src/App.tsx", line, column: 5, props, spreads: [], children: null, propsParameter: "props", ...extra };
}
function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const inner of Object.values(value as Record<string, unknown>)) {
      deepFreeze(inner);
    }
  }
  return value;
}
const num = (name: string) => prop(name, "number", "1");
const texts = (label: ReturnType<typeof propsEdgeLabelFrom>) => (label ? label.lines.map((l) => l.text) : null);
const kinds = (label: ReturnType<typeof propsEdgeLabelFrom>) => (label ? label.lines.map((l) => l.kind) : null);

suite("Q3 U2b: props edge label model", () => {
  test("nothing to draw gives null: no sites, an empty list, sites without props or spreads, only a React key", () => {
    assert.strictEqual(propsEdgeLabelFrom(null), null);
    assert.strictEqual(propsEdgeLabelFrom(undefined), null);
    assert.strictEqual(propsEdgeLabelFrom([]), null);
    assert.strictEqual(propsEdgeLabelFrom([site(1, []), site(2, [])]), null);
    assert.strictEqual(propsEdgeLabelFrom([site(1, [prop("key", "string", '"k"', "no")])]), null);
  });

  test("two uses of Card with different values and five props: three rows, values summarised, one footer", () => {
    const sites = [
      site(18, [prop("title", "string", '"Overview"'), prop("count", "expression", "items.length"), prop("onSelect", "identifier", "handleSelect"), prop("disabled", "boolean-shorthand"), prop("variant", "string", '"primary"')]),
      site(21, [prop("title", "string", '"Details"'), prop("count", "number", "2"), prop("onSelect", "identifier", "handleSelect")]),
    ];
    const label = propsEdgeLabelFrom(sites);
    assert.deepStrictEqual(texts(label), ["count: 2 values", "onSelect={handleSelect}", "title: 2 values", "2 sites · +2 more props"]);
    assert.deepStrictEqual(kinds(label), ["prop", "prop", "prop", "footer"]);
    assert.deepStrictEqual({ s: label?.siteCount, h: label?.hiddenProps, o: label?.otherValues }, { s: 2, h: 2, o: 2 });
  });

  test("a spread of unknown content is one short mark in the footer, after the site count", () => {
    const sites = [site(5, [prop("label", "string", '"Save"'), prop("onClick", "identifier", "onSave")]), site(6, [prop("label", "string", '"Reset"')], { spreads: [{ expression: "extra", names: null }] })];
    const label = propsEdgeLabelFrom(sites);
    assert.deepStrictEqual(texts(label), ["label: 2 values", "onClick={onSave}", "2 sites · + spread"]);
    assert.deepStrictEqual(kinds(label), ["prop", "prop", "footer"]);
  });

  test("a single use site is not mentioned; several use sites are counted in the footer", () => {
    const one = propsEdgeLabelFrom([site(1, [num("a")])]);
    assert.deepStrictEqual(texts(one), ["a=1"]);
    assert.deepStrictEqual(kinds(one), ["prop"]);
    assert.deepStrictEqual(texts(propsEdgeLabelFrom([site(1, [num("a")]), site(2, [num("a")]), site(3, [num("a")])])), ["a=1", "3 sites"]);
    assert.deepStrictEqual(texts(propsEdgeLabelFrom([site(1, [prop("label", "string", '"live"')])])), ['label="live"']);
  });

  test("values: one value is shown as written; two or more different values are a count, never one of them", () => {
    const sites = [site(1, [prop("v", "string", '"a"'), prop("w", "number", "1"), prop("u", "string", '"a"')]), site(2, [prop("v", "string", '"b"'), prop("w", "number", "1"), prop("u", "string", '"b"')]), site(3, [prop("v", "number", "7"), prop("w", "number", "1")])];
    // v and w are passed at three sites, u at two: the order is by use sites first, then by name
    assert.deepStrictEqual(texts(propsEdgeLabelFrom(sites)), ["v: 3 values", "w=1", "u: 2 values", "3 sites"]);
  });

  test("a single-valued row is cut at 24 characters; a many-valued row is cut at 24 too, whatever its length", () => {
    const long = propsEdgeLabelFrom([site(1, [prop("v", "identifier", "q".repeat(100))])]);
    const row = long?.lines[0].text ?? "";
    assert.strictEqual([...row].length, 24);
    assert.ok(row.endsWith("…"));
    const longName = "n".repeat(30);
    const many = propsEdgeLabelFrom([site(1, [prop(longName, "string", '"a"')]), site(2, [prop(longName, "string", '"b"')])]);
    const manyRow = many?.lines[0].text ?? "";
    assert.strictEqual([...manyRow].length, 24);
    assert.ok(manyRow.endsWith("…"));
  });

  test("expressions are shown as written, never as a value they might have at run time", () => {
    const label = propsEdgeLabelFrom([site(1, [prop("count", "expression", "items.length")]), site(2, [prop("count", "expression", "items.length")])]);
    assert.deepStrictEqual(texts(label), ["count={items.length}", "2 sites"]);
  });

  test("props that are not drawn are counted in the footer: +1 more prop, +N more props", () => {
    assert.deepStrictEqual(texts(propsEdgeLabelFrom([site(1, [num("a"), num("b"), num("c"), num("d")])]))?.slice(-1), ["+1 more prop"]);
    assert.deepStrictEqual(texts(propsEdgeLabelFrom([site(1, [num("a"), num("b"), num("c"), num("d"), num("e"), num("f")])]))?.slice(-1), ["+3 more props"]);
    assert.ok(!texts(propsEdgeLabelFrom([site(1, [num("a"), num("b"), num("c")])]))?.some((t) => t.includes("more")));
    const all = propsEdgeLabelFrom([site(1, [num("a"), num("b"), num("c"), num("d")], { spreads: [{ expression: "r", names: null }] }), site(2, [num("a")])]);
    assert.strictEqual(all?.lines[all.lines.length - 1].text, "2 sites · +1 more prop · + spread");
  });

  test("sites, hidden props and other values are three different numbers", () => {
    const sites = [
      site(1, [prop("a", "string", '"1"'), prop("b", "string", '"1"'), prop("c", "string", '"1"'), num("d"), num("e")]),
      site(2, [prop("a", "string", '"2"'), prop("b", "string", '"2"'), prop("c", "string", '"2"')]),
      site(3, [prop("a", "string", '"3"'), prop("b", "string", '"3"')]),
      site(4, [prop("a", "string", '"4"')]),
    ];
    const label = propsEdgeLabelFrom(sites);
    assert.deepStrictEqual({ s: label?.siteCount, h: label?.hiddenProps, o: label?.otherValues }, { s: 4, h: 2, o: 3 + 2 + 1 });
    assert.deepStrictEqual(texts(label), ["a: 4 values", "b: 3 values", "c: 2 values", "4 sites · +2 more props"]);
  });

  test("a known spread is not a mark and an unknown one is; a spread alone still gives a label", () => {
    assert.deepStrictEqual(texts(propsEdgeLabelFrom([site(1, [num("a")], { spreads: [{ expression: "{ b: 1 }", names: ["b"] }] })])), ["a=1"]);
    assert.deepStrictEqual(texts(propsEdgeLabelFrom([site(1, [], { spreads: [{ expression: "rest", names: null }] })])), ["+ spread"]);
  });

  test("children are not drawn as a line", () => {
    assert.deepStrictEqual(kinds(propsEdgeLabelFrom([site(1, [num("a")], { children: { count: 3 } })])), ["prop"]);
  });

  test("the row limit is passed on: limit 1 and limit 0", () => {
    const sites = [site(1, [num("a"), num("b"), num("c")])];
    assert.deepStrictEqual(texts(propsEdgeLabelFrom(sites, 1)), ["a=1", "+2 more props"]);
    assert.deepStrictEqual(texts(propsEdgeLabelFrom(sites, 0)), ["+3 more props"]);
  });

  test("different values are never shown as one: every prop with more than one value is a count", () => {
    const sites = [site(1, [prop("x", "string", '"a"'), prop("y", "string", '"a"')]), site(2, [prop("x", "string", '"b"'), prop("y", "string", '"a"')])];
    const rows = propsEdgeLabelFrom(sites)?.lines.filter((l) => l.kind === "prop") ?? [];
    assert.deepStrictEqual(rows.map((r) => r.text), ["x: 2 values", 'y="a"']);
  });

  test("the input is not changed, the result is plain data and does not depend on the order of the sites", () => {
    const sites = [site(3, [prop("z", "number", "1")], { spreads: [{ expression: "s", names: null }] }), site(1, [prop("a", "string", '"p"')]), { ...site(2, [prop("a", "string", '"q"')]), file: "src/B.tsx" }];
    const frozen = deepFreeze(JSON.parse(JSON.stringify(sites)) as JsxSite[]);
    const forward = propsEdgeLabelFrom(frozen);
    assert.deepStrictEqual(propsEdgeLabelFrom([...frozen].reverse()), forward);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(forward)), forward);
  });

  test("prop names that look like object internals are ordinary data", () => {
    const label = propsEdgeLabelFrom([site(1, [prop("__proto__", "string", '"x"'), prop("constructor", "number", "1")])]);
    assert.deepStrictEqual(texts(label), ['__proto__="x"', "constructor=1"]);
    assert.strictEqual(({} as Record<string, unknown>).polluted, undefined);
  });
});

suite("Q3 U2b: when the props label may be drawn", () => {
  const ok = { layer: "symbol", policyOn: true, exporting: false, zoom: 1.2, nominalPx: 10, targetPx: 11 };

  test("true only at the Symbol layer, under a readability policy, not exporting, and when the text reaches the target size", () => {
    assert.strictEqual(propsLabelVisible(ok), true);
    for (const layer of ["folder", "file", "detail", null]) {
      assert.strictEqual(propsLabelVisible({ ...ok, layer }), false, String(layer));
    }
    assert.strictEqual(propsLabelVisible({ ...ok, policyOn: false }), false);
    assert.strictEqual(propsLabelVisible({ ...ok, exporting: true }), false);
  });

  test("the size rule: nominal px times zoom against the target, equal is enough", () => {
    assert.strictEqual(propsLabelVisible({ ...ok, zoom: 1.1, nominalPx: 10, targetPx: 11 }), true);
    assert.strictEqual(propsLabelVisible({ ...ok, zoom: 1.09, nominalPx: 10, targetPx: 11 }), false);
    assert.strictEqual(propsLabelVisible({ ...ok, zoom: 0.5, nominalPx: 22, targetPx: 11 }), true);
    assert.strictEqual(propsLabelVisible({ ...ok, zoom: 0.47 }), false);
  });

  test("invalid numbers never show the label", () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.strictEqual(propsLabelVisible({ ...ok, zoom: bad }), false, "zoom " + bad);
      assert.strictEqual(propsLabelVisible({ ...ok, nominalPx: bad }), false, "nominal " + bad);
      assert.strictEqual(propsLabelVisible({ ...ok, targetPx: bad }), false, "target " + bad);
    }
  });
});

suite("Q3 U2b: the label font size for the readability rule", () => {
  test("the px size is read from a CSS font shorthand", () => {
    assert.strictEqual(nominalFontPx("600 10px Inter"), 10);
    assert.strictEqual(nominalFontPx("italic bold 12.5px/1.2 'Foo Bar', sans-serif"), 12.5);
    assert.strictEqual(nominalFontPx("11px system-ui"), 11);
    assert.strictEqual(nominalFontPx("500 9px/14px ui-monospace"), 9);
  });

  test("no usable size gives the fallback (10 unless given)", () => {
    assert.strictEqual(nominalFontPx("bold Inter"), 10);
    assert.strictEqual(nominalFontPx(""), 10);
    assert.strictEqual(nominalFontPx("1rem Inter"), 10);
    assert.strictEqual(nominalFontPx("0px Inter"), 10);
    assert.strictEqual(nominalFontPx("bold Inter", 12), 12);
    assert.strictEqual(nominalFontPx("10pxx Inter"), 10);
  });
});

suite("Q3 U2b: which drawn edge carries a label", () => {
  const label: PropsEdgeLabel = { lines: [{ kind: "prop", text: "a=1" }], siteCount: 1, hiddenProps: 0, otherValues: 0 };
  const labels = new Map([["rel-1", label]]);

  test("a single, not aggregated, not data-flow relation with a label gets it", () => {
    assert.strictEqual(propsLabelForDrawnEdge({ aggregated: false, isDataflow: false, memberIds: ["rel-1"] }, labels), label);
  });

  test("an edge that stands for several relations (aggregated, or with several members) gets none", () => {
    assert.strictEqual(propsLabelForDrawnEdge({ aggregated: true, isDataflow: false, memberIds: ["rel-1"] }, labels), undefined);
    assert.strictEqual(propsLabelForDrawnEdge({ aggregated: false, isDataflow: false, memberIds: ["rel-1", "rel-2"] }, labels), undefined);
    assert.strictEqual(propsLabelForDrawnEdge({ aggregated: true, isDataflow: false, memberIds: ["rel-1", "rel-2"] }, new Map([["rel-1", label], ["rel-2", label]])), undefined);
  });

  test("data-flow edges, unknown relations, no members and no map get none", () => {
    assert.strictEqual(propsLabelForDrawnEdge({ aggregated: false, isDataflow: true, memberIds: ["rel-1"] }, labels), undefined);
    assert.strictEqual(propsLabelForDrawnEdge({ aggregated: false, isDataflow: false, memberIds: ["other"] }, labels), undefined);
    assert.strictEqual(propsLabelForDrawnEdge({ aggregated: false, isDataflow: false, memberIds: [] }, labels), undefined);
    assert.strictEqual(propsLabelForDrawnEdge({ aggregated: false, isDataflow: false, memberIds: ["rel-1"] }, undefined), undefined);
  });
});
