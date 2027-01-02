import * as assert from "assert";
import { DEFAULT_STRUCTURE as P, evaluateStructure, scrollLinkedLod, fileShare, gestureFavour, newStructureState, structureProgress, structureWanted, type StructureFile } from "../shared/fileStructure";
import { advanceProgress, newProgressState } from "../shared/fileProgress";
import { scrollProgress } from "../shared/scrollZoom";
import { dataArrived, initialAdoption, setGated, wantLayer, type Adoption } from "../shared/levelAdoption";

const pane = { w: 1456, h: 851 };
const big: StructureFile = { id: "file:big", x: 0, y: 0, w: 4476, h: 3030 }; // CanvasPane-like
const small: StructureFile = { id: "file:small", x: 6000, y: 0, w: 396, h: 342 };
const tall: StructureFile = { id: "file:tall", x: 0, y: 5000, w: 1756, h: 13127 };

suite("File structure: size-driven structure progress, retention, data need (pure)", () => {
  test("share is the whole box against the pane; a big file asks for structure well before the global band, a small one never does", () => {
    assert.ok(fileShare(big.w, big.h, 0.2, pane.w, pane.h) > 0.4);
    const st = newStructureState();
    let first = -1;
    for (let z = 0.05; z < 0.5; z *= 1.01) { if (structureProgress(big, z, pane, false, false) > 0) { first = z; break; } }
    assert.ok(first > 0 && first < 0.13, `first ${first}`);
    for (let z = 0.03; z < 1.2; z *= 1.02) { assert.strictEqual(structureProgress(small, z, pane, false, false) > 0 && z < 0.5, false, `small file at ${z}`); }
    assert.strictEqual(evaluateStructure([small], 0.3, pane, st).size, 0);
  });

  test("capped at the structure cap, monotone in the zoom, 0 while the outline is under the minimum height", () => {
    let prev = 0;
    for (let z = 0.01; z < 2; z *= 1.02) {
      const v = structureProgress(big, z, pane, false, false);
      assert.ok(v >= prev - 1e-12 && v <= P.max + 1e-12);
      prev = v;
    }
    assert.strictEqual(structureProgress(big, P.markMin / (2 * P.cardH) - 0.001, pane, false, false), 0);
  });

  test("names stay apart: the structure cap keeps the picture below the fully open one (the band alone reaches 1)", () => {
    const band = { start: 0.5, end: 1.0 };
    assert.strictEqual(scrollProgress(1.2, band, "none", "symbol"), 1);
    assert.ok(P.max < 0.5);
  });

  test("retention: a file that is on releases at 0.7 of where it started; a favoured one (zoom-out began over it, already shown) keeps down to half the share", () => {
    const st = newStructureState();
    const zOn = (() => { for (let z = 0.3; z > 0.02; z /= 1.01) { if (structureProgress(big, z, pane, false, false) <= 0) {return z * 1.01;} } return 0; })();
    // the plain threshold is where progress reaches 0 without memory
    assert.ok(structureProgress(big, zOn, pane, false, false) > 0);
    const zBelow = zOn * 0.9;
    assert.strictEqual(structureProgress(big, zBelow, pane, false, false), 0, "no memory: gone");
    assert.ok(structureProgress(big, zBelow, pane, true, false) > 0, "on: still there a little lower");
    assert.ok(structureProgress(big, zBelow * 0.75, pane, true, true) > 0, "favoured: much lower");
    assert.strictEqual(structureProgress(big, zBelow * 0.3, pane, true, true), 0, "and it does release when much smaller");
    void st;
  });

  test("evaluate is idempotent at one zoom and has hysteresis across a zoom-out (no flapping at the boundary)", () => {
    const st = newStructureState();
    const states: boolean[] = [];
    for (let z = 0.25; z > 0.04; z /= 1.02) {
      const a = evaluateStructure([big], z, pane, st).has(big.id), b = evaluateStructure([big], z, pane, st).has(big.id);
      assert.strictEqual(a, b, `idempotent at ${z}`);
      states.push(a);
    }
    let flips = 0; for (let i = 1; i < states.length; i++) {if (states[i] !== states[i - 1]) {flips++;}}
    assert.strictEqual(flips, 1, "on to off exactly once on the way out");
    // and once on the way back in
    const back: boolean[] = [];
    for (let z = 0.04; z < 0.25; z *= 1.02) {back.push(evaluateStructure([big], z, pane, st).has(big.id));}
    let flipsIn = 0; for (let i = 1; i < back.length; i++) {if (back[i] !== back[i - 1]) {flipsIn++;}}
    assert.strictEqual(flipsIn, 1);
  });

  test("structureWanted: any file with structure asks for the layer's data; none, none", () => {
    const st = newStructureState();
    assert.strictEqual(structureWanted(evaluateStructure([small], 0.2, pane, st)), false);
    assert.strictEqual(structureWanted(evaluateStructure([small, big], 0.2, pane, st)), true);
  });

  test("gesture favour: only a zoom-out over an already shown file; zoom-in, a gap or an unshown file clear it", () => {
    const st = newStructureState();
    const shown = (id: string) => (id === big.id ? 0.3 : 0);
    gestureFavour(st, [big, small], { x: 100, y: 100 }, true, shown);
    assert.strictEqual(st.favour, big.id);
    gestureFavour(st, [big, small], { x: 100, y: 100 }, false, shown);
    assert.strictEqual(st.favour, null, "zoom-in clears");
    gestureFavour(st, [big, small], { x: 6100, y: 100 }, true, shown);
    assert.strictEqual(st.favour, null, "over a file that is not shown");
    gestureFavour(st, [big, small], { x: 5500, y: 100 }, true, shown);
    assert.strictEqual(st.favour, null, "over a gap");
  });

  test("with the progress guard: a zoom-out over a big file keeps its structure across direction changes without going against the gesture", () => {
    const st = newStructureState(), ps = newProgressState();
    const band = { start: 0.5, end: 1.0 };
    const trace: number[] = [];
    const sweep = [...Array.from({ length: 40 }, (_, i) => 0.06 * Math.pow(1.05, i)), ...Array.from({ length: 40 }, (_, i) => 0.06 * Math.pow(1.05, 39 - i))];
    sweep.forEach((z, i) => {
      if (i === 40) { gestureFavour(st, [big], { x: 10, y: 10 }, true, () => ps.p.get(big.id) ?? 0); }
      const sm = evaluateStructure([big], z, pane, st);
      advanceProgress(ps, { zoom: z, holdKey: "none|0", files: [big.id], target: () => Math.max(scrollProgress(z, band, "none", "symbol"), sm.get(big.id) ?? 0) });
      trace.push(ps.p.get(big.id) ?? 0);
    });
    for (let i = 41; i < trace.length; i++) {assert.ok(trace[i] <= trace[i - 1] + 1e-9, `rose on the way out at ${i}`);}
    assert.ok(trace[79] === 0 || trace[79] < trace[40], "released when small");
    assert.ok(trace[45] > 0, "still shown just after the turn");
  });

  test("a very tall file is judged by its box like any other (no special case): it asks at the share, not at a fit", () => {
    assert.ok(structureProgress(tall, 0.2, pane, false, false) > 0);
  });

  test("layer decision: Symbol data from the band's earliest start, or while a file asks for structure; Detail untouched; no structure, no change", () => {
    const band = { start: 0.5 };
    const d = (base: "folder" | "file" | "symbol" | "detail", zoom: number, wants: boolean, current: "folder" | "file" | "symbol" | "detail" | null = null) => scrollLinkedLod({ base, current, zoom, band, earliestFactor: 0.65, wantsStructure: wants });
    assert.strictEqual(d("file", 0.2, false), "file");
    assert.strictEqual(d("file", 0.2, true), "symbol");
    assert.strictEqual(d("folder", 0.1, true), "symbol");
    assert.strictEqual(d("folder", 0.1, false), "folder");
    assert.strictEqual(d("detail", 0.1, true), "detail");
    assert.strictEqual(d("file", 0.33, false), "symbol", "the band's earliest start (0.5 x 0.65)");
    assert.strictEqual(d("file", 0.32, false, "symbol"), "symbol", "3% hysteresis on the way out");
    assert.strictEqual(scrollLinkedLod({ base: "file", current: null, zoom: 0.2, band: null, earliestFactor: 1, wantsStructure: true }), "symbol");
  });

  test("a zoom sweep through the whole chain (structure -> layer decision -> data arrival -> drawn layer): the drawn layer is always the data's; the layer is Symbol exactly while the file asks for structure or the band allows; one switch each way", () => {
    const st = newStructureState(), band = { start: 0.5, end: 1.0 };
    let a: Adoption = setGated(initialAdoption(), true);
    a = dataArrived(wantLayer(a, "folder"), "folder");
    let decided: "folder" | "file" | "symbol" | "detail" = "folder", dataLevel: "folder" | "file" | "symbol" | "detail" = "folder";
    const layers: string[] = [];
    const zs = [...Array.from({ length: 70 }, (_, i) => 0.04 * Math.pow(1.04, i)), ...Array.from({ length: 70 }, (_, i) => 0.04 * Math.pow(1.04, 69 - i))];
    zs.forEach((z, i) => {
      const base = z >= 0.27 ? "file" : "folder";
      const wants = structureWanted(evaluateStructure([big], z, pane, st));
      decided = scrollLinkedLod({ base, current: decided, zoom: z, band, earliestFactor: 0.65, wantsStructure: wants });
      a = wantLayer(a, decided);
      if (i % 2 === 0) { dataLevel = decided; a = dataArrived(a, dataLevel); } // data arrives a frame late
      assert.strictEqual(a.drawn, dataLevel, `drawn layer equals the data's at ${i}`);
      layers.push(decided);
    });
    const switches = layers.filter((l, i) => i > 0 && l !== layers[i - 1]).length;
    assert.ok(switches <= 4, `layer switches ${switches}: ${layers.join(",")}`);
    assert.strictEqual(layers[0], "folder");
    const firstSym = layers.indexOf("symbol"), lastSym = layers.lastIndexOf("symbol");
    assert.ok(firstSym > 0 && lastSym > firstSym, "Symbol data is prepared in the middle of the sweep");
    // on the way in the structure opens the layer well before the band (zoom 0.5 x 0.65 = 0.325)
    assert.ok(zs[firstSym] < 0.2, `first Symbol at ${zs[firstSym]}`);
  });
});
