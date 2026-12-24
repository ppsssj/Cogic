import * as assert from "assert";
import { createSemanticZoom, SEMANTIC_LODS, parseSemanticZoomPolicy, type SemanticLod } from "../shared/semanticZoom";
import { achievedLabelPx, DENSITY_PARAMS, nextDensityLod, wantedLabelScale, type DensityInputs } from "../shared/semanticDensity";
import { ADAPTIVE_PARAMS as A, adaptiveLabelParams, adaptiveZoomOutLimit, cardGrowthOf, labelStepOf, framingLevelAdaptive, nextAdaptiveLod, readableFromZoom, resolveAdaptiveParams, validAdaptiveParams } from "../shared/semanticAdaptive";

const inputs = (folders: number, files: number, symbols: number): DensityInputs => ({ visible: { folder: folders, file: files, symbol: symbols, detail: symbols } });
const ZOOMS = Array.from({ length: 60 }, (_, i) => +(0.05 + i * 0.04).toFixed(3));

suite("B7 adaptive readability", () => {
  test("the label target is reachable at every level's entry condition (B6's 7 px < 6.5 x 1.1 contradiction is gone)", () => {
    assert.ok(DENSITY_PARAMS.minLabelPx.symbol * DENSITY_PARAMS.labelEnterMargin > DENSITY_PARAMS.scaleTargetPx, "B6 baseline keeps its value for comparison");
    assert.ok(validAdaptiveParams(A));
    for (const target of [10, 11, 12]) {assert.ok(validAdaptiveParams({ ...A, scaleTargetPx: target }), `target ${target}`);}
    assert.ok(!validAdaptiveParams({ ...A, scaleTargetPx: 7 }), "a 7 px target cannot satisfy the Symbol entry condition");
    assert.ok(A.scaleTargetPx >= 10 && A.scaleTargetPx <= 12);
  });

  test("scaling alone now widens Symbol: entered far below the fixed 0.511 and B6's 0.574", () => {
    const zin = readableFromZoom("symbol", A)!;
    assert.ok(zin < 0.511 && zin > 0.15, `symbol readable from ${zin}`);
    assert.ok(achievedLabelPx("symbol", zin, A) >= A.minLabelPx.symbol * A.labelEnterMargin - 1e-9);
    const b6 = (() => { for (const z of ZOOMS) {if (achievedLabelPx("symbol", z, DENSITY_PARAMS) >= DENSITY_PARAMS.minLabelPx.symbol * DENSITY_PARAMS.labelEnterMargin) {return z;}} return null; })()!;
    assert.ok(zin < b6, `adaptive ${zin} < B6 ${b6}`);
  });

  test("a level is kept for as long as it is readable, whatever the unit count is (B6's budget of 30 does not decide)", () => {
    // 150 symbols in view at 0.5: B6 holds File (150 > 30 x 1.2), adaptive keeps Symbol.
    assert.notStrictEqual(nextDensityLod("symbol", 0.5, inputs(10, 60, 150)), "symbol", "B6 holds a coarser level here");
    assert.strictEqual(nextAdaptiveLod("symbol", 0.5, inputs(10, 60, 150)), "symbol");
    assert.strictEqual(nextAdaptiveLod("file", 0.5, inputs(10, 60, 150)), "symbol");
    assert.strictEqual(nextAdaptiveLod("folder", 0.5, inputs(10, 60, 150)), "symbol", "a coarse level goes straight to the finest readable one");
  });

  test("goes coarser only when readability is lost", () => {
    assert.strictEqual(nextAdaptiveLod("symbol", 0.4, inputs(2, 4, 8)), "symbol");
    assert.strictEqual(nextAdaptiveLod("symbol", 0.2, inputs(2, 4, 8)), "file", "names under 6.5 px even scaled");
    assert.strictEqual(nextAdaptiveLod("file", 0.12, inputs(2, 4, 8)), "folder", "file cells have no room");
    assert.strictEqual(nextAdaptiveLod("file", 0.25, inputs(2, 4, 8)), "file", "Symbol names are not readable yet at 0.25");
    assert.strictEqual(nextAdaptiveLod("file", 0.3, inputs(2, 4, 8)), "symbol");
  });

  test("the performance cap still applies to very large views, below the no-coarsen zoom", () => {
    assert.notStrictEqual(nextAdaptiveLod("symbol", 0.5, inputs(40, 400, 2000)), "symbol");
    assert.strictEqual(nextAdaptiveLod("symbol", 1.5, inputs(40, 400, 2000)), "symbol", "never coarsened by count when zoomed in");
  });

  test("stable at a fixed zoom from every starting level; no oscillation along a monotone sweep", () => {
    for (const inp of [inputs(3, 20, 80), inputs(40, 600, 4000), inputs(1, 1, 5)]) {
      for (const z of ZOOMS) {
        for (const start of SEMANTIC_LODS) {
          const a = nextAdaptiveLod(start, z, inp);
          assert.strictEqual(nextAdaptiveLod(a, z, inp), a, `zoom ${z} from ${start}`);
        }
      }
      let level: SemanticLod = nextAdaptiveLod(null, ZOOMS[0], inp);
      const ups: string[] = [];
      for (const z of ZOOMS) {const n = nextAdaptiveLod(level, z, inp); if (n !== level) {ups.push(`${level}>${n}`);} level = n;}
      for (let i = 0; i < ups.length; i++) {const [f, t] = ups[i].split(">"); assert.ok(SEMANTIC_LODS.indexOf(t as SemanticLod) > SEMANTIC_LODS.indexOf(f as SemanticLod), `zoom-in sweep only goes finer: ${ups.join(" ")}`);}
      const downs: string[] = [];
      for (const z of [...ZOOMS].reverse()) {const n = nextAdaptiveLod(level, z, inp); if (n !== level) {downs.push(`${level}>${n}`);} level = n;}
      for (const d of downs) {const [f, t] = d.split(">"); assert.ok(SEMANTIC_LODS.indexOf(t as SemanticLod) < SEMANTIC_LODS.indexOf(f as SemanticLod), `zoom-out sweep only goes coarser: ${downs.join(" ")}`);}
    }
  });

  test("hysteresis: the level entered at one zoom is not left a hair away", () => {
    const inp = inputs(3, 20, 80);
    const zin = readableFromZoom("symbol", A)!;
    assert.strictEqual(nextAdaptiveLod("file", zin, inp), "symbol");
    assert.strictEqual(nextAdaptiveLod("symbol", zin * 0.95, inp), "symbol", "still readable a little further out");
    assert.strictEqual(nextAdaptiveLod("file", zin * 0.95, inp), "file");
  });

  test("Detail is entered and left on the signature size, as in B6", () => {
    assert.strictEqual(nextAdaptiveLod("symbol", 1.5, inputs(1, 5, 10)), "symbol");
    assert.strictEqual(nextAdaptiveLod("symbol", 1.6, inputs(1, 5, 10)), "detail");
    assert.strictEqual(nextAdaptiveLod("detail", 1.45, inputs(1, 5, 10)), "detail");
    assert.strictEqual(nextAdaptiveLod("detail", 1.35, inputs(1, 5, 10)), "symbol");
  });

  test("unusable zoom keeps the current level", () => {
    for (const z of [NaN, 0, -1, Infinity]) {assert.strictEqual(nextAdaptiveLod("file", z, inputs(1, 2, 3)), "file");}
    assert.strictEqual(nextAdaptiveLod(null, NaN, inputs(1, 2, 3)), "symbol");
  });

  test("explicit user actions keep priority: selection lock and a framing hold are honoured over the adaptive decision", () => {
    const adaptive = (cur: SemanticLod | null, z: number) => nextAdaptiveLod(cur, z, inputs(5, 30, 20));
    const m = createSemanticZoom(); m.setEnabled(true); m.setDecision(adaptive);
    m.attach("webgl", 0.6);
    assert.strictEqual(m.state.lod, "symbol");
    m.setSelectionLocked(true);
    m.updateZoom("webgl", 0.06);
    assert.strictEqual(m.state.lod, "symbol", "held while selected");
    m.setSelectionLocked(false);
    assert.strictEqual(m.state.lod, "folder", "decided again from the current zoom");
    const f = createSemanticZoom(); f.setEnabled(true); f.setDecision(adaptive);
    f.attach("webgl", 0.6);
    assert.strictEqual(f.holdFraming("file"), true);
    f.updateZoom("webgl", 0.8);
    assert.strictEqual(f.state.lod, "file", "a framing hold is not overridden");
  });

  test("zoom-out stops at a share of the fit zoom of the drawn layout, never above the fit zoom, null without a level", () => {
    assert.ok(Math.abs(adaptiveZoomOutLimit("file", 0.4)! - 0.3) < 1e-9);
    assert.ok(adaptiveZoomOutLimit("symbol", 0.2)! <= 0.2);
    assert.strictEqual(adaptiveZoomOutLimit("folder", 0.04), 0.04, "never above the fit zoom");
    assert.strictEqual(adaptiveZoomOutLimit(null, 0.4), null);
    assert.strictEqual(adaptiveZoomOutLimit("file", NaN), null);
  });

  test("Fit Graph picks the finest readable level of the whole graph", () => {
    const m = (zoom: Record<SemanticLod, number>, units: Record<SemanticLod, number>) => (l: SemanticLod) => ({ zoom: zoom[l], units: units[l] });
    assert.strictEqual(framingLevelAdaptive(m({ folder: 1, file: 0.9, symbol: 0.8, detail: 0.8 }, { folder: 3, file: 10, symbol: 20, detail: 20 })), "symbol");
    assert.strictEqual(framingLevelAdaptive(m({ folder: 0.6, file: 0.5, symbol: 0.15, detail: 0.15 }, { folder: 5, file: 30, symbol: 300, detail: 300 })), "file");
    assert.strictEqual(framingLevelAdaptive(m({ folder: 0.5, file: 0.08, symbol: 0.05, detail: 0.05 }, { folder: 9, file: 300, symbol: 4000, detail: 4000 })), "folder");
    assert.strictEqual(framingLevelAdaptive(m({ folder: 2, file: 2, symbol: 1.9, detail: 1.9 }, { folder: 1, file: 1, symbol: 2, detail: 2 })), "detail");
  });

  test("hidden parameter overrides are validated; invalid ones fall back to the defaults", () => {
    assert.strictEqual(resolveAdaptiveParams(undefined), A);
    assert.strictEqual(resolveAdaptiveParams("x"), A);
    assert.strictEqual(resolveAdaptiveParams({ scaleTargetPx: 12 }).scaleTargetPx, 12);
    assert.strictEqual(resolveAdaptiveParams({ scaleTargetPx: 5 }), A, "a target below the entry condition is rejected");
    assert.strictEqual(resolveAdaptiveParams({ scaleTargetPx: -3 }).scaleTargetPx, A.scaleTargetPx);
    assert.strictEqual(resolveAdaptiveParams({ scaleCap: { symbol: 3 } }).scaleCap.symbol, 3);
    assert.strictEqual(resolveAdaptiveParams({ scaleCap: { symbol: 0.5 } }).scaleCap.symbol, A.scaleCap.symbol);
  });

  test("the policy setting accepts adaptive and still defaults to fixed", () => {
    assert.strictEqual(parseSemanticZoomPolicy("adaptive"), "adaptive");
    assert.strictEqual(parseSemanticZoomPolicy("density"), "density");
    assert.strictEqual(parseSemanticZoomPolicy("anything"), "fixed");
    assert.strictEqual(parseSemanticZoomPolicy(undefined), "fixed");
  });

  test("option A: card growth is off by default, and when on it raises the cap only for Symbol/Detail, within nodeGrowMax", () => {
    assert.strictEqual(A.nodeGrowMax, 1);
    assert.strictEqual(cardGrowthOf(adaptiveLabelParams(A), "symbol", 0.3), 1, "no growth when nodeGrowMax is 1");
    const g = { ...A, nodeGrowMax: 1.3 };
    const lp = adaptiveLabelParams(g);
    assert.strictEqual(lp.scaleCap.symbol, A.scaleCap.symbol * 1.3);
    assert.strictEqual(lp.scaleCap.file, A.scaleCap.file, "headers do not grow");
    assert.strictEqual(cardGrowthOf(lp, "symbol", 1.2), 1, "a card that already holds its name does not grow");
    assert.strictEqual(cardGrowthOf(lp, "file", 0.2), 1, "only Symbol and Detail cards grow");
    assert.strictEqual(cardGrowthOf(lp, null, 0.3), 1);
    for (const z of [0.2, 0.25, 0.3, 0.4, 0.5]) {
      const v = cardGrowthOf(lp, "symbol", z);
      assert.ok(v >= 1 && v <= 1.3 + 1e-9, `growth ${v} at ${z}`);
    }
    assert.ok(cardGrowthOf(lp, "symbol", 0.25) > 1);
    // growing makes Symbol readable at a lower zoom than the same parameters without growth
    assert.ok(readableFromZoom("symbol", g)! < readableFromZoom("symbol", A)!);
    assert.strictEqual(resolveAdaptiveParams({ nodeGrowMax: 1.3 }).nodeGrowMax, 1.3);
    assert.strictEqual(resolveAdaptiveParams({ nodeGrowMax: 0.5 }).nodeGrowMax, 1, "never below 1");
  });

  test("label steps round up in B7 so the name reaches its target; B6 keeps rounding down", () => {
    const lp = adaptiveLabelParams({ ...A, scaleTargetPx: 10 });
    const z = 0.3883; // symbol: 13 x 0.3883 = 5.05 px -> wants 1.98
    assert.strictEqual(labelStepOf(lp, "symbol", z), 2);
    assert.ok(13 * z * labelStepOf(lp, "symbol", z) >= 10 - 1e-9);
    assert.strictEqual(wantedLabelScale("symbol", z, { ...DENSITY_PARAMS, scaleTargetPx: 10 }), 1.5, "B6 rounds down");
    assert.strictEqual(labelStepOf(lp, "symbol", 2), 1);
    assert.strictEqual(labelStepOf(lp, null, 0.3), 1);
    assert.ok(labelStepOf(lp, "symbol", 0.05) <= lp.scaleCap.symbol + 1e-9, "never above the cap");
    assert.strictEqual(labelStepOf(DENSITY_PARAMS as never, "symbol", z), wantedLabelScale("symbol", z), "without roundUp it is B6 step");
  });
});
