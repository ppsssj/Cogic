import * as assert from "assert";
import { createSemanticZoom, nextSemanticLod, SEMANTIC_LODS, type SemanticLod } from "../shared/semanticZoom";
import { DENSITY_PARAMS as P, achievedLabelPx, buildDensityIndex, createDensityIndexCache, estimateVisible, fitLabelText, framingLevelDensity, labelScale, nextDensityLod, secondaryVisible, validDensityParams, wantedLabelScale, zoomOutLimit, type DensityBox, type DensityInputs } from "../shared/semanticDensity";

const inputs = (folders: number, files: number, symbols: number, visibleFraction = 1): DensityInputs => ({
  visible: { folder: folders * visibleFraction, file: files * visibleFraction, symbol: symbols * visibleFraction, detail: symbols * visibleFraction },
});
const ZOOMS = Array.from({ length: 40 }, (_, i) => +(0.1 + i * 0.055).toFixed(3));

suite("B2 density-aware level decision", () => {
  test("a repeated decision at the same zoom is stable from every level (no back-and-forth)", () => {
    for (const inp of [inputs(3, 20, 80), inputs(40, 600, 4000), inputs(1, 1, 5), inputs(5, 40, 400, 0.2)]) {
      for (const z of ZOOMS) {
        for (const start of SEMANTIC_LODS) {
          const a = nextDensityLod(start, z, inp);
          assert.strictEqual(nextDensityLod(a, z, inp), a, `zoom ${z} from ${start}`);
        }
      }
    }
  });

  test("zooming in never moves to a coarser level, zooming out never to a finer one (fixed fraction)", () => {
    const inp = inputs(10, 120, 900);
    let level: SemanticLod = nextDensityLod(null, ZOOMS[0], inp);
    for (const z of ZOOMS) {
      const next = nextDensityLod(level, z, inp);
      assert.ok(SEMANTIC_LODS.indexOf(next) >= SEMANTIC_LODS.indexOf(level), `in at ${z}`);
      level = next;
    }
    for (const z of [...ZOOMS].reverse()) {
      const next = nextDensityLod(level, z, inp);
      assert.ok(SEMANTIC_LODS.indexOf(next) <= SEMANTIC_LODS.indexOf(level), `out at ${z}`);
      level = next;
    }
  });

  test("the target level's predicted count blocks a finer level even when its labels are readable", () => {
    // 200 symbols in view at zoom 0.6: labels would be 7.8 px, but far above the budget
    assert.strictEqual(nextDensityLod("file", 0.6, inputs(5, 30, 200)), "file");
    // few symbols in view: the same zoom enters Symbol
    assert.strictEqual(nextDensityLod("file", 0.6, inputs(5, 30, 20)), "symbol");
    // zoomed in on a part of the graph (small fraction): enters Symbol
    assert.strictEqual(nextDensityLod("file", 0.6, inputs(5, 30, 200, 0.1)), "symbol");
  });

  test("the budget is a parameter, 30 is only the starting value", () => {
    assert.strictEqual(P.budget, 30);
    assert.strictEqual(nextDensityLod("file", 0.6, inputs(5, 30, 60), { ...P, budget: 100 } as typeof P), "symbol");
    assert.strictEqual(nextDensityLod("file", 0.6, inputs(5, 30, 60), { ...P, budget: 10 } as typeof P), "file");
  });

  test("hysteresis: between the enter and exit counts the current level is kept", () => {
    const between = inputs(5, 30, 30); // 30: above enter (24), below exit (36)
    assert.strictEqual(nextDensityLod("file", 0.6, between), "file");
    assert.strictEqual(nextDensityLod("symbol", 0.6, between), "symbol");
  });

  test("an unreadable label forces a coarser level; rails bound each level", () => {
    assert.strictEqual(nextDensityLod("symbol", 0.4, inputs(2, 4, 8)), "symbol", "scaled names keep Symbol readable at 0.4");
    assert.strictEqual(nextDensityLod("symbol", 0.2, inputs(2, 4, 8)), "file", "below the Symbol rail");
    assert.strictEqual(nextDensityLod("file", 0.12, inputs(2, 4, 8)), "folder");
    assert.strictEqual(nextDensityLod("symbol", 0.12, inputs(2, 4, 8)), "folder");
    assert.strictEqual(nextDensityLod("file", 0.3, inputs(2, 4, 8)), "file", "files stay readable by shape at 0.3");
  });

  test("a zoomed-in view keeps symbols however dense the whole graph is", () => {
    assert.strictEqual(nextDensityLod("symbol", 1.0, inputs(50, 800, 9000)), "symbol");
  });

  test("symbol <-> detail follows the secondary line size (about 1.4 / 1.6 as before)", () => {
    assert.strictEqual(nextDensityLod("symbol", 1.5, inputs(1, 5, 10)), "symbol");
    assert.strictEqual(nextDensityLod("symbol", 1.6, inputs(1, 5, 10)), "detail");
    assert.strictEqual(nextDensityLod("detail", 1.45, inputs(1, 5, 10)), "detail");
    assert.strictEqual(nextDensityLod("detail", 1.35, inputs(1, 5, 10)), "symbol");
  });

  test("unusable zoom keeps the level", () => {
    for (const z of [NaN, 0, -1, Infinity]) {assert.strictEqual(nextDensityLod("file", z, inputs(1, 2, 3)), "file");}
    assert.strictEqual(nextDensityLod(null, NaN, inputs(1, 2, 3)), "symbol");
  });

  test("each level has a usable zoom range (the rails overlap, no level is a sliver)", () => {
    for (const [name, inp, levels] of [["sparse", inputs(4, 20, 300), ["file", "symbol"]], ["dense", inputs(40, 400, 6000), ["folder", "file"]]] as const) {
      const span: Record<string, number[]> = { folder: [], file: [], symbol: [], detail: [] };
      let level: SemanticLod = "folder";
      for (const z of ZOOMS) { level = nextDensityLod(level, z, inp); span[level].push(z); }
      for (const l of levels) {assert.ok(span[l].length >= 3, `${name}: ${l} spans ${span[l].length} steps`);}
    }
  });
});

suite("B2 machine wiring", () => {
  const make = () => { const m = createSemanticZoom(); m.setEnabled(true); return m; };

  test("without a decision the fixed thresholds decide (default unchanged)", () => {
    const m = make(); m.attach("webgl", 0.3);
    assert.strictEqual(m.state.lod, nextSemanticLod(null, 0.3));
  });

  test("a density decision replaces the thresholds and can be removed again", () => {
    const m = make();
    m.setDecision((cur, z) => nextDensityLod(cur, z, inputs(5, 30, 20)));
    m.attach("webgl", 0.6);
    assert.strictEqual(m.state.lod, "symbol"); // fixed thresholds would say file at 0.6? no: 0.6 >= 0.5 -> symbol; use 0.45 below
    m.updateZoom("webgl", 0.2);
    assert.strictEqual(m.state.lod, "file");
    m.setDecision(null);
    m.updateZoom("webgl", 0.3);
    assert.strictEqual(m.state.lod, nextSemanticLod("file", 0.3));
  });

  test("a pan (same zoom, other density) changes no level", () => {
    const m = make();
    let frac = 1;
    m.setDecision((cur, z) => nextDensityLod(cur, z, inputs(5, 30, 200, frac)));
    m.attach("webgl", 0.6);
    const before = m.state.lod, count = m.state.transitions;
    frac = 0.05; m.updateZoom("webgl", 0.6);
    frac = 1; m.updateZoom("webgl", 0.6);
    assert.strictEqual(m.state.lod, before);
    assert.strictEqual(m.state.transitions, count);
  });

  test("a manual level and Alt-zoom hold ignore the decision", () => {
    const m = make();
    m.setDecision(() => "folder");
    m.attach("webgl", 1);
    m.setMode("symbol");
    m.updateZoom("webgl", 1.2);
    assert.strictEqual(m.applied, "symbol");
    m.setMode("auto");
    m.noteWheelInput("webgl", true);
    m.updateZoom("webgl", 1.5);
    assert.strictEqual(m.state.geometricLodHeld, true);
  });
});

suite("B2 framing, zoom-out limit, labels", () => {
  test("framing picks the finest level that is readable and within the budget", () => {
    const m = (zooms: Record<SemanticLod, number>, units: Record<SemanticLod, number>) => (l: SemanticLod) => ({ zoom: zooms[l], units: units[l] });
    assert.strictEqual(framingLevelDensity(m({ folder: 1, file: 0.9, symbol: 0.8, detail: 0.8 }, { folder: 3, file: 10, symbol: 20, detail: 20 })), "symbol");
    assert.strictEqual(framingLevelDensity(m({ folder: 0.6, file: 0.5, symbol: 0.3, detail: 0.3 }, { folder: 5, file: 30, symbol: 300, detail: 300 })), "file");
    assert.strictEqual(framingLevelDensity(m({ folder: 0.5, file: 0.15, symbol: 0.1, detail: 0.1 }, { folder: 9, file: 300, symbol: 4000, detail: 4000 })), "folder");
    assert.strictEqual(framingLevelDensity(m({ folder: 2, file: 2, symbol: 1.9, detail: 1.9 }, { folder: 1, file: 1, symbol: 2, detail: 2 })), "detail");
  });

  test("the same measurements give the same level (no dependence on history)", () => {
    const measure = (l: SemanticLod) => ({ zoom: l === "symbol" ? 0.3 : 0.7, units: l === "symbol" ? 400 : 12 });
    assert.strictEqual(framingLevelDensity(measure), framingLevelDensity(measure));
  });

  test("zoom-out is limited only at the folder level and never above the fit zoom", () => {
    assert.strictEqual(zoomOutLimit("file", 0.4), null);
    assert.strictEqual(zoomOutLimit(null, 0.4), null);
    assert.strictEqual(zoomOutLimit("folder", NaN), null);
    const l = zoomOutLimit("folder", 0.4)!;
    assert.ok(l <= 0.4 && l >= 0.1 && Math.abs(l - 0.3) < 1e-9);
    assert.strictEqual(zoomOutLimit("folder", 0.12), 0.1);
  });

  test("label scale: unchanged when readable, enlarged when small, capped by the box and the maximum", () => {
    assert.strictEqual(labelScale("file", 1, 100, 300, 14, 40), 1);
    const s = labelScale("file", 0.3, 100, 320, 14, 60); // 12 px x 0.3 = 3.6 px -> wants 7/3.6
    assert.ok(Math.abs(s - 7 / 3.6) < 1e-9);
    assert.ok(labelScale("file", 0.3, 200, 240, 14, 60) <= (240 * 0.92) / 200 + 1e-9, "stays inside the box width");
    assert.ok(labelScale("file", 0.3, 100, 320, 14, 20) <= 20 / 14 + 1e-9, "stays inside the box height");
    assert.ok(labelScale("file", 0.12, 10, 5000, 14, 5000) <= 3, "capped");
    assert.strictEqual(labelScale("file", 0.3, 400, 300, 14, 40), 1, "a name wider than the box is not enlarged");
    assert.strictEqual(labelScale("file", NaN, 1, 1, 1, 1), 1);
  });

  test("text that does not fit is shortened with an ellipsis, never wider than allowed", () => {
    const measure = (s: string) => s.length * 7;
    assert.strictEqual(fitLabelText("short", 100, measure), "short");
    const out = fitLabelText("a-rather-long-file-name.tsx", 70, measure);
    assert.ok(out.endsWith("…") && measure(out) <= 70, out);
    assert.strictEqual(fitLabelText("abc", 0, measure), "");
    assert.strictEqual(fitLabelText("abcdef", 7, measure), "…");
  });
});

suite("B5 compatibility with existing behaviour", () => {
  const fs = require("fs") as typeof import("fs");
  const path = require("path") as typeof import("path");
  const read = (p: string) => fs.readFileSync(path.resolve(__dirname, "../..", p), "utf8");
  const dense = (cur: SemanticLod | null, z: number) => nextDensityLod(cur, z, inputs(5, 30, 20));

  test("the policy setting defaults to fixed and unknown values fall back to fixed", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { parseSemanticZoomPolicy, DEFAULT_SEMANTIC_ZOOM_POLICY } = require("../shared/semanticZoom") as typeof import("../shared/semanticZoom");
    assert.strictEqual(DEFAULT_SEMANTIC_ZOOM_POLICY, "fixed");
    assert.strictEqual(parseSemanticZoomPolicy(undefined), "fixed");
    assert.strictEqual(parseSemanticZoomPolicy("nonsense"), "fixed");
    assert.strictEqual(parseSemanticZoomPolicy("density"), "density");
    const props = JSON.parse(read("package.json")).contributes.configuration.properties;
    assert.strictEqual(props["cogic.experimental.semanticZoomPolicy"].default, "fixed");
    assert.strictEqual(props["cogic.experimental.semanticZoom"].default, true, "the existing setting is unchanged");
  });

  test("a selection lock keeps the level under the density decision, and releasing it decides again", () => {
    const m = createSemanticZoom(); m.setEnabled(true); m.setDecision(dense);
    m.attach("webgl", 0.6);
    assert.strictEqual(m.state.lod, "symbol");
    m.setSelectionLocked(true);
    m.updateZoom("webgl", 0.12);
    assert.strictEqual(m.state.lod, "symbol", "held while selected");
    m.setSelectionLocked(false);
    assert.strictEqual(m.state.lod, "folder", "decided again from the current zoom");
  });

  test("a framing hold and a manual level are honoured; the density decision does not override them", () => {
    const m = createSemanticZoom(); m.setEnabled(true); m.setDecision(dense);
    m.attach("webgl", 0.6);
    assert.strictEqual(m.holdFraming("file"), true);
    m.updateZoom("webgl", 0.8);
    assert.strictEqual(m.state.lod, "file");
    m.setMode("detail");
    m.updateZoom("webgl", 0.2);
    assert.strictEqual(m.applied, "detail");
  });

  test("Alt (geometric) zoom holds the level; an ordinary wheel zoom releases it to the density decision", () => {
    const m = createSemanticZoom(); m.setEnabled(true); m.setDecision(dense);
    m.attach("webgl", 0.6);
    m.noteWheelInput("webgl", true); m.updateZoom("webgl", 0.2);
    assert.strictEqual(m.state.lod, "symbol");
    m.noteWheelInput("webgl", false); m.updateZoom("webgl", 0.12);
    assert.strictEqual(m.state.lod, "folder");
  });

  test("disabling Semantic Zoom or suspending it still applies no level (Graph Debugger / export)", () => {
    const m = createSemanticZoom(); m.setEnabled(true); m.setDecision(dense);
    m.attach("webgl", 0.6);
    m.setSuspended("trace");
    assert.strictEqual(m.applied, null);
    m.setSuspended(null);
    m.setEnabled(false);
    assert.strictEqual(m.applied, null);
  });

  test("the code card texture key and the default header drawing do not change; only scaled cards and headers get a label token", () => {
    const scene = read("webview-ui/src/webgl/scene.ts"), model = read("webview-ui/src/webgl/model.ts");
    assert.ok(/this\.hideSecondaryText\(\) \? "sz:compact" : step > 1 \|\| code\.secondaryOff/.test(scene), "code key unchanged unless scaled or dropped");
    assert.ok(/densityLabels && !this\.exporting \? labelStepOf/.test(scene), "off by default and never while exporting");
    assert.ok(/wantScale = 1(, hideName = false)?\)/.test(model) && /if \(wantScale > 1\)/.test(model), "scale 1 takes the old path");
  });

  test("both renderers feed one controller; the decision is shared (one policy, two renderers)", () => {
    const pane = read("webview-ui/src/components/CanvasPane.tsx");
    assert.ok(pane.includes('semanticZoom.updateZoom("reactflow"') && pane.includes("semanticZoom.setDecision("));
    assert.ok(/densityPolicy=\{densityOn\}/.test(pane) && /labelScaling=\{densityOn\}/.test(pane), "both renderers get the same switch");
  });
});


suite("B6 forced changes versus density, scaled readability, estimates, zoom-out", () => {
  const T = (folder: number, file: number, symbol: number) => ({ folder, file, symbol, detail: symbol });

  test("the default parameters are valid, and rails of neighbouring levels overlap", () => {
    assert.ok(validDensityParams(P));
    assert.ok(!validDensityParams({ ...P, rails: { ...P.rails, symbol: { min: 0.95, max: 2.2 } } }));
  });

  test("a rail-forced finer level is not sent back by density (the old Folder<->File loop at 0.5-0.9)", () => {
    // 400 files in view: density alone wants Folder, but above the Folder rail (0.5) File is forced
    const inp = inputs(40, 400, 6000);
    for (const z of [0.52, 0.6, 0.75, 0.88]) {
      const a = nextDensityLod("folder", z, inp), b = nextDensityLod("file", z, inp);
      assert.strictEqual(a, b, `same level from either side at ${z}`);
      assert.notStrictEqual(a, "folder", `forced out of Folder at ${z}`);
    }
  });

  test("no repeated back-and-forth: a long in/out sweep with density that follows the zoom changes level only on direction", () => {
    const sizes = (z: number) => inputs(30, 300, 4000, Math.min(1, 0.9 / (z * z)));
    const m = createSemanticZoom(); m.setEnabled(true);
    let zoom = 0.1;
    m.setDecision((cur, z) => nextDensityLod(cur, z, sizes(z)));
    m.attach("webgl", zoom);
    const seq: SemanticLod[] = [];
    const record = () => { if (seq.at(-1) !== m.state.lod) {seq.push(m.state.lod!);} };
    record();
    for (; zoom < 2.2; zoom *= 1.02) { m.updateZoom("webgl", zoom); record(); }
    const up = [...seq];
    for (; zoom > 0.1; zoom /= 1.02) { m.updateZoom("webgl", zoom); record(); }
    const idxOf = (l: SemanticLod) => SEMANTIC_LODS.indexOf(l);
    const upIdx = up.map(idxOf);
    assert.deepStrictEqual(upIdx, [...upIdx].sort((a, b) => a - b), `zoom in is monotone: ${up.join(">")}`);
    const down = seq.slice(up.length - 1).map(idxOf);
    assert.deepStrictEqual(down, [...down].sort((a, b) => b - a), `zoom out is monotone: ${seq.slice(up.length - 1).join(">")}`);
    assert.ok(seq.length <= 9, `${seq.length} level changes for a full in/out sweep: ${seq.join(">")}`);
  });

  test("repeated decisions at one zoom are idempotent for random inputs from every level", () => {
    let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let n = 0; n < 400; n++) {
      const inp = inputs(Math.ceil(rnd() * 60), Math.ceil(rnd() * 800), Math.ceil(rnd() * 9000), rnd() < 0.2 ? 0.02 + rnd() * 0.3 : 0.3 + rnd() * 0.7);
      const z = 0.1 + rnd() * 2.1;
      const results = new Set(SEMANTIC_LODS.map((start) => nextDensityLod(start, z, inp)));
      for (const r of results) {assert.strictEqual(nextDensityLod(r, z, inp), r);}
    }
  });

  test("readability counts the scaled name: Symbol holds further out than its nominal 13 px name would", () => {
    assert.strictEqual(achievedLabelPx("symbol", 1, P), 13);
    assert.strictEqual(achievedLabelPx("symbol", 0.4, P), 7);
    assert.strictEqual(achievedLabelPx("symbol", 0.2, P), 5.2, "capped by what the card can hold (x2)");
    assert.ok(wantedLabelScale("symbol", 0.4) > 1 && wantedLabelScale("symbol", 0.4) <= P.scaleCap.symbol);
    assert.strictEqual(wantedLabelScale("symbol", 1.2), 1);
    assert.strictEqual(wantedLabelScale(null, 0.4), 1);
  });

  test("the scale target is a parameter", () => {
    assert.ok(wantedLabelScale("symbol", 0.4, { ...P, scaleTargetPx: 10 }) > wantedLabelScale("symbol", 0.4, { ...P, scaleTargetPx: 7 }));
  });

  test("Detail: the signature is never scaled; it is left out when small or when the name is scaled", () => {
    assert.strictEqual(secondaryVisible(1.6, 1), true);
    assert.strictEqual(secondaryVisible(0.3, 1), false, "3.3 px");
    assert.strictEqual(secondaryVisible(1.6, 1.25), false, "its room goes to the scaled name");
    assert.strictEqual(nextDensityLod("symbol", 1.5, inputs(1, 5, 10)), "symbol");
    assert.strictEqual(nextDensityLod("symbol", 1.6, inputs(1, 5, 10)), "detail", "entered on the signature size (11 px x zoom)");
  });

  test("density index cache: builds on the first call even with no graph, and follows graph changes", () => {
    const empty = buildDensityIndex([]).totals; // totals are floored at 1 per level by design
    const g1 = { nodes: [{ id: "file:/r/a.ts:0", kind: "file", file: "/r/a.ts" }, { id: "f1", kind: "function", file: "/r/a.ts" }] };
    const g2 = { nodes: [...g1.nodes, { id: "f2", kind: "function", file: "/r/a.ts" }] };
    // regression: the first graph is undefined (webview before its first payload) — used to throw reading 'index' of null
    for (const first of [undefined, null] as const) {
      const of = createDensityIndexCache();
      assert.deepStrictEqual(of(first).totals, empty, "no graph yet: the empty index, no throw");
      assert.strictEqual(of(first), of(first), "same missing graph: kept");
      const built = of(g1);
      assert.strictEqual(built.totals.symbol, 1, "the first real graph replaces the empty index");
      assert.strictEqual(of(g1), built, "same graph object: kept, not rebuilt");
      assert.strictEqual(of(g2).totals.symbol, 2, "a changed graph is re-indexed");
      assert.deepStrictEqual(of(first).totals, empty, "graph gone again: empty index");
    }
    const first = createDensityIndexCache();
    assert.strictEqual(first(g1).totals.symbol, 1, "first call with a real graph");
    assert.notStrictEqual(createDensityIndexCache()(g1), first(g1), "caches are independent per canvas");
  });

  test("visible units come from the drawn boxes and the graph's own structure, with no new layout", () => {
    const nodes = [
      { id: "file:/r/a/x.ts:0", kind: "file", file: "/r/a/x.ts" }, { id: "fn1", kind: "function", file: "/r/a/x.ts" }, { id: "fn2", kind: "function", file: "/r/a/x.ts" },
      { id: "file:/r/b/y.ts:0", kind: "file", file: "/r/b/y.ts" }, { id: "fn3", kind: "function", file: "/r/b/y.ts" },
      { id: "ext", kind: "external", file: "/r/b/y.ts" },
    ];
    const index = buildDensityIndex(nodes);
    assert.deepStrictEqual(index.totals, { folder: 2, file: 2, symbol: 3, detail: 3 });
    const pane = { width: 1000, height: 800 }, cam = { x: 0, y: 0, zoom: 1 };
    // Symbol level: x.ts open with two cards (in view), y.ts open far away
    const symbolBoxes: DensityBox[] = [
      { id: "folder:/r/a", parent: null, x: 0, y: 0, w: 500, h: 400, kind: "folderGroup" },
      { id: "file:/r/a/x.ts:0", parent: "folder:/r/a", x: 10, y: 10, w: 400, h: 300, kind: "fileGroup" },
      { id: "fn1", parent: "file:/r/a/x.ts:0", x: 20, y: 40, w: 200, h: 80, kind: "code" },
      { id: "fn2", parent: "file:/r/a/x.ts:0", x: 20, y: 140, w: 200, h: 80, kind: "code" },
      { id: "folder:/r/b", parent: null, x: 5000, y: 0, w: 500, h: 400, kind: "folderGroup" },
      { id: "file:/r/b/y.ts:0", parent: "folder:/r/b", x: 5010, y: 10, w: 400, h: 300, kind: "fileGroup" },
      { id: "fn3", parent: "file:/r/b/y.ts:0", x: 5020, y: 40, w: 200, h: 80, kind: "code" },
    ];
    assert.deepStrictEqual(estimateVisible(symbolBoxes, cam, pane, index).visible, { folder: 1, file: 1, symbol: 2, detail: 2 });
    // File level: two collapsed files; only x.ts in view; it brings its 2 symbols
    const fileBoxes: DensityBox[] = [
      { id: "folder:/r/a", parent: null, x: 0, y: 0, w: 500, h: 200, kind: "folderGroup" },
      { id: "file:/r/a/x.ts:0", parent: "folder:/r/a", x: 10, y: 10, w: 300, h: 80, kind: "fileGroup" },
      { id: "folder:/r/b", parent: null, x: 5000, y: 0, w: 500, h: 200, kind: "folderGroup" },
      { id: "file:/r/b/y.ts:0", parent: "folder:/r/b", x: 5010, y: 10, w: 300, h: 80, kind: "fileGroup" },
    ];
    assert.deepStrictEqual(estimateVisible(fileBoxes, cam, pane, index).visible, { folder: 1, file: 1, symbol: 2, detail: 2 });
    // zoomed out so both are in view
    assert.deepStrictEqual(estimateVisible(fileBoxes, { x: 0, y: 0, zoom: 0.1 }, pane, index).visible, { folder: 2, file: 2, symbol: 3, detail: 3 });
    // Folder level: a collapsed folder brings its files and symbols
    const folderBoxes: DensityBox[] = [
      { id: "folder:/r/a", parent: null, x: 0, y: 0, w: 300, h: 100, kind: "folderGroup" },
      { id: "folder:/r/b", parent: null, x: 4000, y: 0, w: 300, h: 100, kind: "folderGroup" },
    ];
    assert.deepStrictEqual(estimateVisible(folderBoxes, cam, pane, index).visible, { folder: 1, file: 1, symbol: 2, detail: 2 });
    assert.deepStrictEqual(estimateVisible([], cam, pane, index).visible.symbol, 0);
  });

  test("zoom-out stops when nothing more can be merged or shown, at any level, never above the fit zoom", () => {
    assert.ok(Math.abs(zoomOutLimit("folder", 0.4)! - 0.3) < 1e-9);
    assert.strictEqual(zoomOutLimit("file", 0.4, T(5, 40, 300)), null, "files still merge into fewer folders");
    assert.ok(zoomOutLimit("file", 0.4, T(1, 1, 5))! <= 0.4, "one folder and one file: Folder merges nothing");
    assert.strictEqual(zoomOutLimit("symbol", 0.4, T(5, 40, 300)), null);
    assert.ok(zoomOutLimit("symbol", 0.4, T(3, 3, 3))! <= 0.4, "a symbol per file, a file per folder: nothing to merge");
    assert.strictEqual(zoomOutLimit("detail", 1.2, T(5, 40, 300)), null);
    assert.strictEqual(zoomOutLimit("file", 0.4), null, "unknown totals: no limit");
    assert.strictEqual(zoomOutLimit(null, 0.4, T(1, 1, 1)), null);
  });
});

suite("B6 renderer wiring (source guards: no screen here)", () => {
  const fs = require("fs") as typeof import("fs");
  const path = require("path") as typeof import("path");
  const read = (p: string) => fs.readFileSync(path.resolve(__dirname, "../..", p), "utf8");

  test("Symbol/Detail names scale in WebGL cards and member rows; the secondary line is dropped when scaled or small", () => {
    const model = read("webview-ui/src/webgl/model.ts"), scene = read("webview-ui/src/webgl/scene.ts");
    assert.ok(/nameScale = 1, secondaryOff = false[,)]/.test(model), "defaults draw as before");
    assert.ok(/drawScaledName\(ctx, d\.title/.test(model) && /drawScaledName\(ctx, item\.title/.test(model), "card name and member row names");
    assert.ok(/!hideSecondary && !scaledName && !secondaryOff/.test(model) && /!hideSecondary && !scaledRow && !secondaryOff/.test(model));
    assert.ok(/step > 1 \|\| code\.secondaryOff \|\| code\.boldSmall \? `ls:/.test(scene), "a code card's texture key only changes when something is scaled, dropped or drawn heavier (adaptive optical sizing)");
    assert.ok(/!this\.densityLabels \|\| this\.exporting/.test(scene), "off for the fixed policy and for export");
  });

  test("React Flow gets the same decision inputs: CSS scale for names, secondary line left out", () => {
    const pane = read("webview-ui/src/components/CanvasPane.tsx"), css = read("webview-ui/src/components/CanvasPane.css");
    assert.ok(/secondaryVisible\(zoom, 1, labelParams\)/.test(pane) && /dataset\.secondaryOff/.test(pane));
    assert.ok(/data-label-scale="on"\] \.cgNodeTitle/.test(css) && /data-secondary-off="on"\] \.cgNodeSub/.test(css));
  });

  test("the in-view estimate reads the drawn boxes and no layout is computed per camera event", () => {
    const pane = read("webview-ui/src/components/CanvasPane.tsx");
    const a = pane.indexOf("const densityInputs = useCallback"), b = pane.indexOf("}, [adaptiveOn, densityIndexOf, levelFits]);", a); // the layer fit zooms (B7) are computed once per graph and pane size in levelFits, not here
    const body = pane.slice(a, b);
    assert.ok(body.includes("estimateVisible(layoutBoxesRef.current.values()") && !/computeCanvasLayout/.test(body));
  });

  test("the fixed policy does not depend on the density module", () => {
    const zoom = read("src/shared/semanticZoom.ts");
    assert.ok(!/from "\.\/semanticDensity"/.test(zoom), "semanticZoom.ts never imports the density policy");
  });
});
