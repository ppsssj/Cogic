import * as assert from "assert";
import { propsLabelFrom, PROPS_LABEL_ROW_CHARS } from "../shared/jsxPropsLabel";
import type { PropsProjection, PropsProjectionEntry } from "../shared/jsxPropsProjection";

function entry(name: string, passedAtSites: number, displays: string[], delivered: PropsProjectionEntry["delivered"] = "yes"): PropsProjectionEntry {
  return {
    name,
    passedAtSites,
    delivered,
    receivedAs: null,
    values: displays.map((display) => ({ kind: "string" as const, display, sites: 1 })),
  };
}

function projection(props: PropsProjectionEntry[], extra: Partial<PropsProjection> = {}): PropsProjection {
  return { siteCount: 2, props, spreads: [], childrenSites: 0, complete: true, ...extra };
}

suite("jsxPropsLabel", () => {
  test("empty projection", () => {
    const label = propsLabelFrom(projection([], { siteCount: 0 }));
    assert.deepStrictEqual(label, {
      siteCount: 0,
      rows: [],
      moreCount: 0,
      moreText: null,
      unknownSpread: false,
      hasChildren: false,
    });
  });

  test("orders, limits and counts the rest", () => {
    const label = propsLabelFrom(
      projection([entry("b", 1, ["1"]), entry("a", 1, ["1"]), entry("c", 2, ["1"]), entry("key", 5, ["1"], "no"), entry("d", 1, ["1"])]),
    );
    assert.deepStrictEqual(label.rows.map((r) => r.name), ["c", "a", "b"]);
    assert.strictEqual(label.moreCount, 1);
    assert.strictEqual(label.moreText, "+1 more");
  });

  test("invalid limit falls back to the default; 0 shows no rows", () => {
    const p = projection([entry("a", 1, ["1"]), entry("b", 1, ["1"]), entry("c", 1, ["1"]), entry("d", 1, ["1"])]);
    assert.strictEqual(propsLabelFrom(p, NaN).rows.length, 3);
    assert.strictEqual(propsLabelFrom(p, 1.5).rows.length, 3);
    assert.strictEqual(propsLabelFrom(p, -1).rows.length, 3);
    assert.strictEqual(propsLabelFrom(p, Infinity).rows.length, 3);
    const zero = propsLabelFrom(p, 0);
    assert.strictEqual(zero.rows.length, 0);
    assert.strictEqual(zero.moreText, "+4 more");
  });

  test("truncates by code points", () => {
    const long = "😀".repeat(30);
    const row = propsLabelFrom(projection([entry("a", 1, [long, "x"])])).rows[0];
    assert.strictEqual(row.truncated, true);
    assert.strictEqual(Array.from(row.text).length, PROPS_LABEL_ROW_CHARS);
    assert.ok(row.text.endsWith("…"));
    assert.strictEqual(row.fullText, `a=${long}`);
    assert.strictEqual(row.variants, 1);
  });

  test("flags and immutability", () => {
    const p = Object.freeze(projection([entry("__proto__", 1, ["1"])], { complete: false, childrenSites: 1 }));
    const label = propsLabelFrom(p);
    assert.strictEqual(label.unknownSpread, true);
    assert.strictEqual(label.hasChildren, true);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(label)), label);
    assert.strictEqual(({} as Record<string, unknown>)["1"], undefined);
  });
});
