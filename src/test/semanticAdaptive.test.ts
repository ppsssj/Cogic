import * as assert from "assert";
import { createSemanticZoom, SEMANTIC_LODS, parseSemanticZoomPolicy, type SemanticLod } from "../shared/semanticZoom";
import { achievedLabelPx, DENSITY_PARAMS, nextDensityLod, wantedLabelScale, type DensityInputs } from "../shared/semanticDensity";
import { ADAPTIVE_PARAMS as AD, ADAPTIVE_PARAMS as A, cardLevelOf, focusDetailApplies, adaptiveLabelParams, adaptiveZoomOutLimit, cardGrowthOf, exitZoom, labelStepOf, leaveZoom, switchZoom, timingFactor, withMeasuredRoom, framingLevelAdaptive, nextAdaptiveLod, readableFromZoom, resolveAdaptiveParams, validAdaptiveParams } from "../shared/semanticAdaptive";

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

  test("with the global Detail level switched on, it is entered and left on the signature size, as in B6", () => {
    const A = { ...AD, globalDetail: true };
    assert.strictEqual(nextAdaptiveLod("symbol", 1.5, inputs(1, 5, 10), A), "symbol");
    assert.strictEqual(nextAdaptiveLod("symbol", 1.6, inputs(1, 5, 10), A), "detail");
    assert.strictEqual(nextAdaptiveLod("detail", 1.45, inputs(1, 5, 10), A), "detail");
    assert.strictEqual(nextAdaptiveLod("detail", 1.35, inputs(1, 5, 10), A), "symbol");
  });

  test("by default Auto is Folder -> File -> Symbol: no zoom reaches Detail, and a Detail state falls back to Symbol", () => {
    assert.strictEqual(AD.globalDetail, false);
    for (const z of [1.6, 2, 2.2, 5]) {
      for (const start of SEMANTIC_LODS) {assert.notStrictEqual(nextAdaptiveLod(start, z, inputs(1, 5, 10)), "detail", `zoom ${z} from ${start}`);}
    }
    assert.strictEqual(nextAdaptiveLod("detail", 1.7, inputs(1, 5, 10)), "symbol");
    assert.strictEqual(nextAdaptiveLod("symbol", 2.2, inputs(1, 5, 10)), "symbol");
    assert.strictEqual(resolveAdaptiveParams({ globalDetail: true }).globalDetail, true, "kept as an option for comparison");
    assert.strictEqual(resolveAdaptiveParams({ globalDetail: "yes" }).globalDetail, false);
    // B7 experiment: fixed geometry (Visibility). Off by default; "d1" / "d2" only; it replaces the fit-based timing (one geometry, one fit).
    assert.strictEqual(A.fixedGeometry, "off");
    assert.strictEqual(resolveAdaptiveParams({ fixedGeometry: "d1" }).fixedGeometry, "d1");
    assert.strictEqual(resolveAdaptiveParams({ fixedGeometry: "d2" }).fixedGeometry, "d2");
    assert.strictEqual(resolveAdaptiveParams({ fixedGeometry: "d3" }).fixedGeometry, "off");
    assert.strictEqual(resolveAdaptiveParams({ fixedGeometry: "d2" }).fitAware, false);
    assert.strictEqual(resolveAdaptiveParams({}).fitAware, true);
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

  test("zoom-out limit applies from the top layer (Folder) on; no layer below it is ever blocked, whatever it aggregates or how few nodes there are", () => {
    const auto = { levelFollowsZoom: true };
    for (const level of ["symbol", "file", "detail"] as const) {assert.strictEqual(adaptiveZoomOutLimit(level, 0.4, auto), null, level);}
    const f = adaptiveZoomOutLimit("folder", 0.4, auto)!;
    assert.ok(Math.abs(f - 0.4 * A.topFloorShare) < 1e-9 && f <= 0.4, "the Folder layer stops at a share of its fit zoom");
    assert.strictEqual(adaptiveZoomOutLimit("folder", 0.04, auto), 0.04, "never above the fit zoom");
    assert.strictEqual(adaptiveZoomOutLimit("folder", 0.4, { levelFollowsZoom: false }), null, "a pinned layer: no added limit");
    assert.strictEqual(adaptiveZoomOutLimit(null, 0.4, auto), null);
    assert.strictEqual(adaptiveZoomOutLimit("folder", NaN, auto), null);
  });

  // Every layer must be reachable on the way out and back, for graphs of every shape.
  const GRAPHS: Array<[string, Record<SemanticLod, number>]> = [
    ["one file", { folder: 1, file: 1, symbol: 12, detail: 12 }],
    ["files in one folder", { folder: 1, file: 6, symbol: 24, detail: 24 }],
    ["low aggregation (13 files, 10 folders)", { folder: 10, file: 13, symbol: 44, detail: 44 }],
    ["high aggregation (12 files, 3 folders)", { folder: 3, file: 12, symbol: 48, detail: 48 }],
    ["large", { folder: 40, file: 400, symbol: 3000, detail: 3000 }],
  ];
  const sweep = (totals: Record<SemanticLod, number>, p = A) => {
    const zs = Array.from({ length: 70 }, (_, i) => +(2.2 * Math.pow(0.9, i)).toFixed(4)).filter((z) => z >= 0.1); // the scene's smallest zoom is 0.1
    let level: SemanticLod = "symbol";
    const out: Array<[SemanticLod, number]> = []; const back: Array<[SemanticLod, number]> = [];
    const visibleAt = (z: number) => ({ folder: Math.min(totals.folder, Math.ceil(totals.folder * 0.2 / (z * z))), file: Math.min(totals.file, Math.ceil(totals.file * 0.2 / (z * z))), symbol: Math.min(totals.symbol, Math.ceil(totals.symbol * 0.2 / (z * z))), detail: 1 });
    for (const z of zs) {const n = nextAdaptiveLod(level, z, { visible: visibleAt(z), totals }, p); if (n !== level) {out.push([n, z]);} level = n;}
    for (const z of [...zs].reverse()) {const n = nextAdaptiveLod(level, z, { visible: visibleAt(z), totals }, p); if (n !== level) {back.push([n, z]);} level = n;}
    return { out, back };
  };
  test("Auto reaches Symbol, File and Folder on the way out and back for every graph shape, in order and without going back and forth", () => {
    for (const [name, totals] of GRAPHS) {
      const { out, back } = sweep(totals);
      assert.deepStrictEqual(out.map(([l]) => l), ["file", "folder"], `${name}: out ${JSON.stringify(out)}`);
      assert.deepStrictEqual(back.map(([l]) => l), ["file", "symbol"], `${name}: back ${JSON.stringify(back)}`);
      // hysteresis: a layer is entered on the way in at a higher zoom than it was left on the way out
      const left = Object.fromEntries(out.map(([l, z], i) => [i === 0 ? "symbol" : "file", z]));
      const entered = Object.fromEntries(back.map(([l, z]) => [l === "file" ? "folder" : "file", z]));
      assert.ok(entered.folder >= left.file - 1e-9 && entered.file >= left.symbol - 1e-9, `${name}: hysteresis ${JSON.stringify({ left, entered })}`);
    }
  });

  test("what a coarser layer aggregates only moves the change: the higher the gain, the earlier File is left", () => {
    const leaveFile = (totals: Record<SemanticLod, number>) => sweep(totals).out.find(([l]) => l === "folder")![1];
    const low = leaveFile({ folder: 12, file: 13, symbol: 44, detail: 44 }), mid = leaveFile({ folder: 10, file: 13, symbol: 44, detail: 44 }), high = leaveFile({ folder: 3, file: 12, symbol: 48, detail: 48 });
    assert.ok(high > mid && mid > low, `earlier (higher zoom) with more aggregation: ${high} > ${mid} > ${low}`);
    assert.ok(low > 0.1, "even with almost no gain the Folder layer is reached above the scene's smallest zoom");
    const none = sweep({ folder: 13, file: 13, symbol: 44, detail: 44 }, { ...A, aggregationTiming: 0 }).out.find(([l]) => l === "folder")![1];
    assert.ok(Math.abs(none - low) <= 0.1 * low + 0.02 && none <= low + 0.02, "timing 0 is the readability limit alone");
    assert.strictEqual(timingFactor("file", { folder: 1, file: 5, symbol: 20, detail: 20 }, A), 1, "a single aggregate box does not move the change");
    assert.strictEqual(timingFactor("folder", { folder: 3, file: 12, symbol: 48, detail: 48 }, A), 1, "nothing coarser than Folder");
    assert.ok(timingFactor("file", { folder: 3, file: 12, symbol: 48, detail: 48 }, A) > timingFactor("file", { folder: 10, file: 13, symbol: 44, detail: 44 }, A));
    assert.strictEqual(timingFactor("file", undefined, A), 1);
  });

  test("Fit Graph picks the finest readable level of the whole graph", () => {
    const m = (zoom: Record<SemanticLod, number>, units: Record<SemanticLod, number>) => (l: SemanticLod) => ({ zoom: zoom[l], units: units[l] });
    assert.strictEqual(framingLevelAdaptive(m({ folder: 1, file: 0.9, symbol: 0.8, detail: 0.8 }, { folder: 3, file: 10, symbol: 20, detail: 20 })), "symbol");
    assert.strictEqual(framingLevelAdaptive(m({ folder: 0.6, file: 0.5, symbol: 0.15, detail: 0.15 }, { folder: 5, file: 30, symbol: 300, detail: 300 })), "file");
    assert.strictEqual(framingLevelAdaptive(m({ folder: 0.5, file: 0.08, symbol: 0.05, detail: 0.05 }, { folder: 9, file: 300, symbol: 4000, detail: 4000 })), "folder");
    const big = m({ folder: 2, file: 2, symbol: 1.9, detail: 1.9 }, { folder: 1, file: 1, symbol: 2, detail: 2 });
    assert.strictEqual(framingLevelAdaptive(big), "symbol", "no global Detail by default");
    assert.strictEqual(framingLevelAdaptive(big, { ...A, globalDetail: true }), "detail");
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
    assert.ok(13 * z * labelStepOf(lp, "symbol", z) <= 10 * 1.11, "the finer steps overshoot the target by about 10 % at most");
    assert.ok(13 * z * labelStepOf(lp, "symbol", z) >= 10 - 1e-9);
    assert.strictEqual(wantedLabelScale("symbol", z, { ...DENSITY_PARAMS, scaleTargetPx: 10 }), 1.5, "B6 rounds down");
    assert.strictEqual(labelStepOf(lp, "symbol", 2), 1);
    assert.strictEqual(labelStepOf(lp, null, 0.3), 1);
    assert.ok(labelStepOf(lp, "symbol", 0.05) <= lp.scaleCap.symbol + 1e-9, "never above the cap");
    assert.strictEqual(labelStepOf(DENSITY_PARAMS as never, "symbol", z), wantedLabelScale("symbol", z), "without roundUp it is B6 step");
  });

  test("readability follows the room the cards really have, not the configured cap", () => {
    const inp = inputs(3, 20, 80);
    const wide = readableFromZoom("symbol", A)!;
    const tight = withMeasuredRoom(A, 1.2);
    assert.strictEqual(tight.measuredRoom, 1.2);
    const narrow = readableFromZoom("symbol", tight)!;
    assert.ok(narrow > wide, `Symbol needs more zoom when the cards hold only x1.2 (${narrow} > ${wide})`);
    assert.strictEqual(nextAdaptiveLod("file", wide * 1.02, inp, A), "symbol");
    assert.strictEqual(nextAdaptiveLod("file", wide * 1.02, inp, tight), "file", "the same zoom stays File when the cards cannot hold the enlarged names");
    // the renderer's own steps are not limited by it: each card is scaled as far as its own room allows
    assert.strictEqual(labelStepOf(adaptiveLabelParams(tight), "symbol", 0.3883), labelStepOf(adaptiveLabelParams(A), "symbol", 0.3883));
    assert.strictEqual(withMeasuredRoom(A, null), A);
    assert.strictEqual(withMeasuredRoom(tight, 1.2), tight, "same room, same object (no needless re-render)");
    assert.strictEqual(withMeasuredRoom(A, 0.4).measuredRoom, 1, "never below 1");
    assert.strictEqual(resolveAdaptiveParams({ roomQuantile: 0.25 }).roomQuantile, 0.25);
    assert.strictEqual(resolveAdaptiveParams({ roomQuantile: 0.5 }).roomQuantile, 0.5);
    assert.strictEqual(resolveAdaptiveParams({ roomQuantile: 0.7 }).roomQuantile, A.roomQuantile);
    assert.strictEqual(A.roomQuantile, 0.25, "the lower quartile of the cards decides by default");
    assert.strictEqual(resolveAdaptiveParams({ nodeGrowAxis: "width" }).nodeGrowAxis, "width");
    assert.strictEqual(resolveAdaptiveParams({ nodeGrowAxis: "x" }).nodeGrowAxis, "both");
    assert.strictEqual(adaptiveLabelParams({ ...A, nodeGrowMax: 1.3, nodeGrowAxis: "width" }).growth?.axis, "width");
  });

  // ---- layer fit zooms: the change follows the sizes of the layouts, not fixed numbers ----
  type Fits = Record<SemanticLod, number>;
  const FIT_SHAPES: Array<[string, Record<SemanticLod, number>, Fits]> = [
    ["low gain, several folders", { folder: 10, file: 13, symbol: 44, detail: 44 }, { folder: 0.52, file: 0.33, symbol: 0.2, detail: 0.2 }],
    ["high gain", { folder: 4, file: 13, symbol: 25, detail: 25 }, { folder: 0.56, file: 0.28, symbol: 0.2, detail: 0.2 }],
    ["large", { folder: 40, file: 400, symbol: 3000, detail: 3000 }, { folder: 0.2, file: 0.06, symbol: 0.02, detail: 0.02 }],
    ["small, wide fits", { folder: 3, file: 6, symbol: 20, detail: 20 }, { folder: 1.1, file: 0.8, symbol: 0.6, detail: 0.6 }],
  ];
  const fitSweep = (totals: Record<SemanticLod, number>, fits: Fits, p = A) => {
    const zs = Array.from({ length: 160 }, (_, i) => +(2.2 * Math.pow(0.97, i)).toFixed(5)).filter((z) => z >= 0.1);
    let level: SemanticLod = "symbol";
    const out: Array<[SemanticLod, number]> = [], back: Array<[SemanticLod, number]> = [];
    const visibleAt = (z: number) => ({ folder: Math.min(totals.folder, Math.ceil(totals.folder * 0.2 / (z * z))), file: Math.min(totals.file, Math.ceil(totals.file * 0.2 / (z * z))), symbol: Math.min(totals.symbol, Math.ceil(totals.symbol * 0.2 / (z * z))), detail: 1 });
    for (const z of zs) {const n = nextAdaptiveLod(level, z, { visible: visibleAt(z), totals, fits }, p); if (n !== level) {out.push([n, z]);} level = n;}
    for (const z of [...zs].reverse()) {const n = nextAdaptiveLod(level, z, { visible: visibleAt(z), totals, fits }, p); if (n !== level) {back.push([n, z]);} level = n;}
    return { out, back };
  };
  test("switchZoom: never above the layer's own fit zoom, never below the coarser layer's arrival share, later for a low gain, earlier for a high gain", () => {
    for (const [name, totals, fits] of FIT_SHAPES) {
      for (const level of ["symbol", "file"] as const) {
        const coarser = level === "symbol" ? "file" : "folder";
        const sw = switchZoom(level, { visible: totals, totals, fits }, A);
        assert.ok(sw > 0 && sw <= fits[level] + 1e-9, `${name} ${level}: ${sw} <= fit ${fits[level]}`);
        const late = A.arrivalShare * fits[coarser];
        // never later than the coarser layer's arrival share, unless the finer layer's own range needs it (minLayerSpan keeps every layer reachable)
        const finer = level === "file" ? "symbol" : null;
        const floor = finer ? Math.min(late, exitZoom(finer, A) / A.minLayerSpan) : late;
        if (late <= A.earlyShare * fits[level]) {assert.ok(sw >= floor - 1e-9, `${name} ${level}: ${sw} >= ${floor}`);}
      }
    }
    // the finest layer has nothing finer to wait for, so the gain shows undisturbed
    const wide = FIT_SHAPES[3]; // fits far apart: the coarser arrival share lies below the finer layer's early share
    const lo = switchZoom("symbol", { visible: wide[1], totals: { ...wide[1], file: 18 }, fits: wide[2] }, A);
    const hi = switchZoom("symbol", { visible: wide[1], totals: { ...wide[1], file: 4 }, fits: wide[2] }, A);
    assert.ok(hi > lo, "more aggregation changes earlier (higher zoom)");
    const none = { folder: 1, file: 5, symbol: 20, detail: 20 };
    assert.strictEqual(switchZoom("file", { visible: none, totals: none, fits: { folder: 1.2, file: 1, symbol: 0.8, detail: 0.8 } }, A), 0, "a single aggregate unit is not a reason to leave the view");
    assert.strictEqual(switchZoom("file", { visible: none, totals: none }, A), 0, "without sizes no fit-based rule");
    assert.strictEqual(switchZoom("folder", { visible: none, totals: none, fits: FIT_SHAPES[0][2] }, A), 0);
  });

  test("with the layer fit zooms every layer is still reached in order, each keeps a usable range, and the coarser layer is taken back above where it was left", () => {
    for (const [name, totals, fits] of FIT_SHAPES) {
      const { out, back } = fitSweep(totals, fits);
      assert.deepStrictEqual(out.map(([l]) => l), ["file", "folder"], `${name}: out ${JSON.stringify(out)}`);
      assert.deepStrictEqual(back.map(([l]) => l), ["file", "symbol"], `${name}: back ${JSON.stringify(back)}`);
      const [symbolLeft, fileLeft] = [out[0][1], out[1][1]];
      assert.ok(symbolLeft / fileLeft >= A.minLayerSpan - 0.03, `${name}: File keeps its range on the way out (${(symbolLeft / fileLeft).toFixed(2)} >= ${A.minLayerSpan})`);
      assert.ok(back[0][1] >= fileLeft - 1e-9 && back[1][1] >= symbolLeft - 1e-9, `${name}: hysteresis`);
    }
  });

  test("the fit-based timing and the earlier cell-area timing can be compared on the same graph (fitAware off)", () => {
    for (const [name, totals, fits] of FIT_SHAPES) {
      const on = fitSweep(totals, fits).out, off = fitSweep(totals, fits, { ...A, fitAware: false }).out;
      assert.deepStrictEqual(off.map(([l]) => l), ["file", "folder"], name);
      assert.ok(on[1][1] > 0 && off[1][1] > 0);
    }
  });

  test("no particular graph is built in: the switch zooms follow the fit zooms (another pane size)", () => {
    const [, totals, fits] = FIT_SHAPES[0];
    const k = 2;
    const scaled = Object.fromEntries(Object.entries(fits).map(([l, v]) => [l, v * k])) as Fits;
    const a = switchZoom("file", { visible: totals, totals, fits }, A), b = switchZoom("file", { visible: totals, totals, fits: scaled }, A);
    assert.ok(b >= a - 1e-9 && b <= a * k + 1e-9, `the switch follows the pane (${a} -> ${b}), bounded by what the finer layer needs`);
    const sym = switchZoom("symbol", { visible: totals, totals, fits }, A), sym2 = switchZoom("symbol", { visible: totals, totals, fits: scaled }, A);
    assert.ok(Math.abs(sym2 - sym * k) < 1e-9, "the finest layer has nothing finer to wait for: it scales exactly");
  });

  test("a layer keeps range below its own fit zoom (earlyShare), and the top layer's zoom-out limit keeps a range below where it is entered", () => {
    for (const [name, totals, fits] of FIT_SHAPES) {
      for (const level of ["symbol", "file"] as const) {
        const sw = switchZoom(level, { visible: totals, totals, fits }, A);
        assert.ok(sw <= A.earlyShare * fits[level] + 1e-9, `${name} ${level}: left only once its layout is smaller than ${A.earlyShare} of its fit (${sw} vs ${A.earlyShare * fits[level]})`);
      }
      const entry = leaveZoom("file", { visible: totals, totals, fits }, A);
      const limit = adaptiveZoomOutLimit("folder", fits.folder, { levelFollowsZoom: true, entryZoom: entry }, A)!;
      assert.ok(limit <= entry / A.minLayerSpan + 1e-9 || limit === A.absoluteMinZoom, `${name}: Folder keeps a range (${limit} <= ${entry} / ${A.minLayerSpan})`);
      assert.ok(limit <= fits.folder * A.topFloorShare + 1e-9);
    }
    // without an entry zoom it is the share of the fit zoom, as before
    assert.ok(Math.abs(adaptiveZoomOutLimit("folder", 0.4, { levelFollowsZoom: true }, A)! - 0.4 * A.topFloorShare) < 1e-9);
  });
});

suite("B7 D2: a shown Symbol is drawn by what it is, not by the global layer", () => {
  test("cardLevelOf: only in D2 do the File and Folder layers draw their cards by the Symbol rules; every other case keeps the global level", () => {
    for (const lod of ["file", "folder"] as const) {
      assert.strictEqual(cardLevelOf(lod, true), "symbol");
      assert.strictEqual(cardLevelOf(lod, false), lod, "not D2: as before");
    }
    for (const lod of ["symbol", "detail", null] as const) {
      assert.strictEqual(cardLevelOf(lod, true), lod);
      assert.strictEqual(cardLevelOf(lod, false), lod);
    }
  });

  test("focusDetailApplies: adaptive at the Symbol layer as before; in D2 at every layer; never without the adaptive policy", () => {
    assert.strictEqual(focusDetailApplies(true, "symbol", false), true);
    assert.strictEqual(focusDetailApplies(true, "file", false), false);
    assert.strictEqual(focusDetailApplies(true, "folder", false), false);
    for (const lod of ["folder", "file", "symbol", "detail", null] as const) { assert.strictEqual(focusDetailApplies(true, lod, true), true); }
    for (const lod of ["folder", "file", "symbol"] as const) { assert.strictEqual(focusDetailApplies(false, lod, true), false); assert.strictEqual(focusDetailApplies(false, lod, false), false); }
  });
});
