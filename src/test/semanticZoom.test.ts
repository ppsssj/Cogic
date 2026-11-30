import * as assert from "assert";
import {
  createSemanticZoom,
  nextSemanticLod,
  parseSemanticZoomEnabled,
  SEMANTIC_ZOOM_THRESHOLDS as T,
  validThresholds,
  type SemanticLod,
} from "../shared/semanticZoom";

/** Applies a zoom sequence from a starting level and returns every level after each step. */
const walk = (start: SemanticLod | null, zooms: number[]) => {
  const out: SemanticLod[] = [];
  let lod = start;
  for (const z of zooms) {
    lod = nextSemanticLod(lod, z);
    out.push(lod);
  }
  return out;
};

suite("P17-A semantic zoom policy", () => {
  test("thresholds are ordered hysteresis bands inside the 0.1-2.2 zoom range", () => {
    assert.ok(validThresholds(T));
    assert.ok(T.overviewEnter >= 0.1 && T.detailEnter <= 2.2);
    assert.ok(!validThresholds({ ...T, overviewExit: T.overviewEnter }));
    assert.ok(!validThresholds({ ...T, detailExit: T.overviewExit }));
    assert.throws(() => createSemanticZoom({ ...T, detailEnter: Number.NaN }));
  });

  test("initial camera: decided from Structure with the enter rules", () => {
    assert.strictEqual(nextSemanticLod(null, 0.1), "overview");
    assert.strictEqual(nextSemanticLod(null, T.overviewEnter), "overview");
    assert.strictEqual(nextSemanticLod(null, 0.45), "structure", "inside the overview band starts as Structure");
    assert.strictEqual(nextSemanticLod(null, 1), "structure");
    assert.strictEqual(nextSemanticLod(null, 1.5), "structure", "inside the detail band starts as Structure");
    assert.strictEqual(nextSemanticLod(null, T.detailEnter), "detail");
    assert.strictEqual(nextSemanticLod(null, 2.2), "detail");
  });

  test("entering and leaving each level at the exact boundaries", () => {
    assert.strictEqual(nextSemanticLod("structure", T.overviewEnter + 1e-9), "structure");
    assert.strictEqual(nextSemanticLod("structure", T.overviewEnter), "overview");
    assert.strictEqual(nextSemanticLod("overview", T.overviewExit - 1e-9), "overview");
    assert.strictEqual(nextSemanticLod("overview", T.overviewExit), "structure");
    assert.strictEqual(nextSemanticLod("structure", T.detailEnter - 1e-9), "structure");
    assert.strictEqual(nextSemanticLod("structure", T.detailEnter), "detail");
    assert.strictEqual(nextSemanticLod("detail", T.detailExit + 1e-9), "detail");
    assert.strictEqual(nextSemanticLod("detail", T.detailExit), "structure");
  });

  test("hysteresis: a zoom inside a band keeps the level it came from", () => {
    for (const z of [0.41, 0.45, 0.49]) {
      assert.strictEqual(nextSemanticLod("overview", z), "overview");
      assert.strictEqual(nextSemanticLod("structure", z), "structure");
    }
    for (const z of [1.41, 1.5, 1.59]) {
      assert.strictEqual(nextSemanticLod("detail", z), "detail");
      assert.strictEqual(nextSemanticLod("structure", z), "structure");
    }
  });

  test("large jumps cross levels directly in both directions", () => {
    assert.strictEqual(nextSemanticLod("overview", 2), "detail");
    assert.strictEqual(nextSemanticLod("detail", 0.2), "overview");
  });

  test("rapid zoom in and out around one threshold changes level only when a band edge is crossed", () => {
    const jitter = [0.39, 0.42, 0.47, 0.43, 0.49, 0.41, 0.5, 0.45, 0.41, 0.4, 0.44];
    assert.deepStrictEqual(walk("structure", jitter), [
      "overview", "overview", "overview", "overview", "overview", "overview",
      "structure", "structure", "structure", "overview", "overview",
    ]);
    const changes = (levels: SemanticLod[]) => levels.filter((l, i) => i > 0 && l !== levels[i - 1]).length;
    assert.strictEqual(changes(walk("structure", jitter)), 2);
    // A wheel-like ladder in and back out: one change per crossing, mirrored.
    const ladder = [1, 1.2, 1.44, 1.73, 2.07, 1.73, 1.44, 1.2, 1];
    assert.deepStrictEqual(walk("structure", ladder), [
      "structure", "structure", "structure", "detail", "detail", "detail", "detail", "structure", "structure",
    ]);
  });

  test("unusable zoom values keep the current level", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -1]) {
      assert.strictEqual(nextSemanticLod("overview", bad), "overview");
      assert.strictEqual(nextSemanticLod("detail", bad), "detail");
      assert.strictEqual(nextSemanticLod(null, bad), "structure");
    }
  });

  test("the same input always gives the same decision", () => {
    const zooms = Array.from({ length: 200 }, (_, i) => 0.1 + ((i * 37) % 210) / 100);
    assert.deepStrictEqual(walk(null, zooms), walk(null, zooms));
  });

  test("setting parser: only true enables", () => {
    assert.strictEqual(parseSemanticZoomEnabled(true), true);
    for (const v of [undefined, null, false, "true", 1, {}]) {assert.strictEqual(parseSemanticZoomEnabled(v), false);}
  });
});

suite("P17-A semantic zoom controller", () => {
  test("disabled by default: tracks the level but applies nothing", () => {
    const sz = createSemanticZoom();
    const heard: Array<SemanticLod | null> = [];
    sz.subscribe((l) => heard.push(l));
    sz.attach("reactflow", 0.2);
    assert.strictEqual(sz.state.lod, "overview");
    assert.strictEqual(sz.applied, null);
    assert.deepStrictEqual(heard, []);
    sz.setEnabled(true);
    assert.strictEqual(sz.applied, "overview");
    sz.setEnabled(false);
    assert.strictEqual(sz.applied, null);
    assert.deepStrictEqual(heard, ["overview", null]);
  });

  test("zoom before attach and from another renderer is ignored", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.updateZoom("webgl", 1);
    assert.strictEqual(sz.state.lod, null);
    sz.attach("reactflow", 0.45);
    assert.strictEqual(sz.applied, "structure");
    sz.updateZoom("webgl", 0.2);
    assert.strictEqual(sz.applied, "structure");
    assert.strictEqual(sz.state.ignoredZooms, 2);
  });

  test("renderer switch keeps the level and its hysteresis", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("reactflow", 0.3);
    sz.updateZoom("reactflow", 0.45); // inside the band, still Overview
    assert.strictEqual(sz.applied, "overview");
    // The new renderer's default zoom 1 is not reported; it attaches with the kept camera.
    sz.updateZoom("webgl", 1);
    sz.attach("webgl", 0.45);
    assert.strictEqual(sz.applied, "overview", "a fresh decision at 0.45 would be Structure");
    assert.strictEqual(sz.state.transitions, 0);
    sz.attach("reactflow", 0.45);
    assert.strictEqual(sz.applied, "overview");
  });

  test("suspension shows the existing representation and resumes the tracked level", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("webgl", 0.2);
    const heard: Array<SemanticLod | null> = [];
    sz.subscribe((l) => heard.push(l));
    sz.setSuspended("export");
    assert.strictEqual(sz.applied, null);
    sz.updateZoom("webgl", 1); // tracking goes on while suspended
    sz.setSuspended(null);
    assert.strictEqual(sz.applied, "structure");
    assert.deepStrictEqual(heard, [null, "structure"]);
  });

  test("listeners hear only changes; transitions count level changes after the first decision", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    let calls = 0;
    sz.subscribe(() => calls++);
    sz.attach("reactflow", 1);
    for (const z of [1.01, 1.02, 1.1, 1.2, 1.3]) {sz.updateZoom("reactflow", z);}
    assert.strictEqual(calls, 1, "first decision only");
    sz.updateZoom("reactflow", 1.7);
    sz.updateZoom("reactflow", 0.2);
    assert.strictEqual(calls, 3);
    assert.strictEqual(sz.state.transitions, 2);
    sz.updateZoom("reactflow", Number.NaN);
    assert.strictEqual(sz.applied, "overview");
  });
});
