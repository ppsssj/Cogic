import * as assert from "assert";
import { parseColor, parseLinearGradient, parseShadows, splitTopLevel, toPixi } from "../shared/cssValues";
import { dashSegments, endAngle, flatten, parseDash, parsePath } from "../shared/pathGeometry";

suite("P16 WebGL renderer: CSS values", () => {
  test("colors: rgb, rgba, slash alpha, color(srgb), hex and transparent", () => {
    assert.deepStrictEqual(parseColor("rgb(10, 20, 30)"), { r: 10, g: 20, b: 30, a: 1 });
    assert.deepStrictEqual(parseColor("rgba(10, 20, 30, 0.5)"), { r: 10, g: 20, b: 30, a: 0.5 });
    assert.deepStrictEqual(parseColor("rgb(10 20 30 / 25%)"), { r: 10, g: 20, b: 30, a: 0.25 });
    const mix = parseColor("color(srgb 0.5 0.25 1 / 0.34)")!;
    assert.deepStrictEqual([mix.r, mix.g, mix.b, mix.a], [127.5, 63.75, 255, 0.34]);
    assert.deepStrictEqual(parseColor("#60a5fa"), { r: 0x60, g: 0xa5, b: 0xfa, a: 1 });
    assert.deepStrictEqual(parseColor("transparent"), { r: 0, g: 0, b: 0, a: 0 });
    assert.strictEqual(parseColor("oklch(0.5 0.1 200)"), null, "unsupported spaces are reported, not guessed");
    assert.deepStrictEqual(toPixi("rgba(255, 0, 128, 0.5)"), { color: 0xff0080, alpha: 0.5 });
  });

  test("top-level split ignores separators inside functions", () => {
    assert.deepStrictEqual(splitTopLevel("linear-gradient(a, b), rgba(1, 2, 3, 0.4)", ","), ["linear-gradient(a, b)", "rgba(1, 2, 3, 0.4)"]);
  });

  test("computed linear gradients: default angle, explicit angle, stop positions filled in", () => {
    const g = parseLinearGradient("linear-gradient(rgba(1, 2, 3, 0.1), rgba(0, 0, 0, 0) 30%)")!;
    assert.strictEqual(g.angleDeg, 180);
    assert.deepStrictEqual(g.stops, [{ color: "rgba(1, 2, 3, 0.1)", pos: 0 }, { color: "rgba(0, 0, 0, 0)", pos: 0.3 }]);
    const h = parseLinearGradient("linear-gradient(135deg, rgb(1, 1, 1), rgb(2, 2, 2), rgb(3, 3, 3))")!;
    assert.strictEqual(h.angleDeg, 135);
    assert.deepStrictEqual(h.stops.map((s) => s.pos), [0, 0.5, 1]);
    assert.strictEqual(parseLinearGradient("radial-gradient(red, blue)"), null);
  });

  test("box shadows: inset, offsets, blur, spread and color", () => {
    const s = parseShadows("rgba(255, 255, 255, 0.05) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.22) 0px 12px 36px 0px");
    assert.deepStrictEqual(s, [
      { inset: true, x: 0, y: 1, blur: 0, spread: 0, color: "rgba(255, 255, 255, 0.05)" },
      { inset: false, x: 0, y: 12, blur: 36, spread: 0, color: "rgba(0, 0, 0, 0.22)" },
    ]);
    assert.deepStrictEqual(parseShadows("none"), []);
  });
});

suite("P16 WebGL renderer: edge path geometry", () => {
  test("parses React Flow bezier and smooth-step paths", () => {
    const bezier = parsePath("M10,20 C60,20 40,80 90,80");
    assert.deepStrictEqual(bezier, [{ c: "M", p: [10, 20] }, { c: "C", p: [60, 20, 40, 80, 90, 80] }]);
    const step = parsePath("M 0,0L 0,12Q 0,30 18,30L 40,30");
    assert.deepStrictEqual(step.map((c) => c.c), ["M", "L", "Q", "L"]);
    const pts = flatten(step, 2);
    assert.deepStrictEqual(pts[0], { x: 0, y: 0 });
    assert.deepStrictEqual(pts.at(-1), { x: 40, y: 30 });
  });

  test("the marker angle follows the end tangent (orient=auto)", () => {
    assert.ok(Math.abs(endAngle(parsePath("M0,0 C50,0 50,100 100,100"))) < 1e-9, "a bezier into a Left handle points right");
    assert.ok(Math.abs(endAngle(parsePath("M0,0 L0,50")) - Math.PI / 2) < 1e-9, "a vertical end points down");
  });

  test("dashes follow stroke-dasharray from offset 0 and keep their lengths across corners", () => {
    const runs = dashSegments([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 20 }], [8, 6]);
    const len = (r: Array<{ x: number; y: number }>) => r.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - r[i].x, p.y - r[i].y), 0);
    assert.deepStrictEqual(runs.map((r) => Math.round(len(r) * 1000) / 1000), [8, 8, 2]);
    assert.deepStrictEqual(runs[1][0], { x: 10, y: 4 }, "the second dash starts after the 6 px gap, around the corner");
    assert.deepStrictEqual(parseDash("8 6"), [8, 6]);
    assert.deepStrictEqual(parseDash("5"), [5, 5], "odd lists repeat, as in SVG");
    assert.strictEqual(parseDash("none"), null);
  });
});
