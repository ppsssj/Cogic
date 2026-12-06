import * as assert from "assert";
import {
  createSemanticZoom,
  nextSemanticLod,
  parseSemanticViewMode,
  DEFAULT_SEMANTIC_ZOOM_ENABLED,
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
const changes = (levels: SemanticLod[]) => levels.filter((l, i) => i > 0 && l !== levels[i - 1]).length;

suite("P17-A/D semantic zoom policy", () => {
  test("thresholds are ordered hysteresis bands inside the 0.1-2.2 zoom range", () => {
    assert.ok(validThresholds(T));
    assert.ok(T.folderEnter >= 0.1 && T.detailEnter <= 2.2);
    assert.ok(!validThresholds({ ...T, fileExit: T.fileEnter }));
    assert.ok(!validThresholds({ ...T, folderExit: T.folderEnter }));
    assert.ok(!validThresholds({ ...T, folderExit: T.fileEnter }), "folder band must end below the file band");
    assert.ok(!validThresholds({ ...T, detailExit: T.fileExit }));
    assert.throws(() => createSemanticZoom({ ...T, detailEnter: Number.NaN }));
  });

  test("initial camera: decided from Symbol with the enter rules", () => {
    assert.strictEqual(nextSemanticLod(null, 0.1), "folder");
    assert.strictEqual(nextSemanticLod(null, T.folderEnter), "folder");
    assert.strictEqual(nextSemanticLod(null, 0.23), "file", "inside the folder band starts as File");
    assert.strictEqual(nextSemanticLod(null, T.fileEnter), "file");
    assert.strictEqual(nextSemanticLod(null, 0.45), "symbol", "inside the file band starts as Symbol");
    assert.strictEqual(nextSemanticLod(null, 1), "symbol");
    assert.strictEqual(nextSemanticLod(null, 1.5), "symbol", "inside the detail band starts as Symbol");
    assert.strictEqual(nextSemanticLod(null, T.detailEnter), "detail");
    assert.strictEqual(nextSemanticLod(null, 2.2), "detail");
  });

  test("entering and leaving each level at the exact boundaries", () => {
    assert.strictEqual(nextSemanticLod("file", T.folderEnter + 1e-9), "file");
    assert.strictEqual(nextSemanticLod("file", T.folderEnter), "folder");
    assert.strictEqual(nextSemanticLod("folder", T.folderExit - 1e-9), "folder");
    assert.strictEqual(nextSemanticLod("folder", T.folderExit), "file");
    assert.strictEqual(nextSemanticLod("symbol", T.fileEnter + 1e-9), "symbol");
    assert.strictEqual(nextSemanticLod("symbol", T.fileEnter), "file");
    assert.strictEqual(nextSemanticLod("file", T.fileExit - 1e-9), "file");
    assert.strictEqual(nextSemanticLod("file", T.fileExit), "symbol");
    assert.strictEqual(nextSemanticLod("symbol", T.detailEnter - 1e-9), "symbol");
    assert.strictEqual(nextSemanticLod("symbol", T.detailEnter), "detail");
    assert.strictEqual(nextSemanticLod("detail", T.detailExit + 1e-9), "detail");
    assert.strictEqual(nextSemanticLod("detail", T.detailExit), "symbol");
  });

  test("hysteresis: a zoom inside a band keeps the level it came from", () => {
    for (const z of [0.21, 0.23, 0.25]) {
      assert.strictEqual(nextSemanticLod("folder", z), "folder");
      assert.strictEqual(nextSemanticLod("file", z), "file");
    }
    for (const z of [0.41, 0.45, 0.49]) {
      assert.strictEqual(nextSemanticLod("file", z), "file");
      assert.strictEqual(nextSemanticLod("symbol", z), "symbol");
    }
    for (const z of [1.41, 1.5, 1.59]) {
      assert.strictEqual(nextSemanticLod("detail", z), "detail");
      assert.strictEqual(nextSemanticLod("symbol", z), "symbol");
    }
  });

  test("large jumps cross several levels directly in both directions", () => {
    assert.strictEqual(nextSemanticLod("folder", 2), "detail");
    assert.strictEqual(nextSemanticLod("folder", 1), "symbol");
    assert.strictEqual(nextSemanticLod("detail", 0.15), "folder");
    assert.strictEqual(nextSemanticLod("detail", 0.3), "file");
  });

  test("rapid zoom in and out around each threshold changes level only when a band edge is crossed", () => {
    const fileJitter = [0.39, 0.42, 0.47, 0.43, 0.49, 0.41, 0.5, 0.45, 0.41, 0.4, 0.44];
    assert.deepStrictEqual(walk("symbol", fileJitter), [
      "file", "file", "file", "file", "file", "file", "symbol", "symbol", "symbol", "file", "file",
    ]);
    assert.strictEqual(changes(walk("symbol", fileJitter)), 2);
    const folderJitter = [0.2, 0.22, 0.25, 0.21, 0.24, 0.26, 0.23, 0.21, 0.2];
    assert.deepStrictEqual(walk("file", folderJitter), [
      "folder", "folder", "folder", "folder", "folder", "file", "file", "file", "folder",
    ]);
    // A wheel-like ladder from Folder to Detail and back: one change per crossing, mirrored.
    const ladder = [0.15, 0.18, 0.22, 0.26, 0.31, 0.37, 0.45, 0.54, 0.65, 1, 1.2, 1.44, 1.73, 2.07];
    const up = walk(null, ladder);
    const down = walk(up.at(-1) ?? null, [...ladder].reverse());
    assert.strictEqual(changes(up), 3);
    assert.strictEqual(changes(down), 3);
    assert.deepStrictEqual(new Set(up), new Set(["folder", "file", "symbol", "detail"]));
  });

  test("unusable zoom values keep the current level", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -1]) {
      assert.strictEqual(nextSemanticLod("folder", bad), "folder");
      assert.strictEqual(nextSemanticLod("detail", bad), "detail");
      assert.strictEqual(nextSemanticLod(null, bad), "symbol");
    }
  });

  test("the same input always gives the same decision", () => {
    const zooms = Array.from({ length: 200 }, (_, i) => 0.1 + ((i * 37) % 210) / 100);
    assert.deepStrictEqual(walk(null, zooms), walk(null, zooms));
  });

  test("setting and view mode parsers", () => {
    // 0.1.0: on unless the setting is explicitly false.
    assert.strictEqual(DEFAULT_SEMANTIC_ZOOM_ENABLED, true);
    for (const v of [undefined, null, true, "true", "false", 0, 1, {}]) {assert.strictEqual(parseSemanticZoomEnabled(v), true, String(v));}
    assert.strictEqual(parseSemanticZoomEnabled(false), false);
    for (const m of ["auto", "folder", "file", "symbol", "detail"]) {assert.strictEqual(parseSemanticViewMode(m), m);}
    for (const v of [undefined, "overview", "structure", 1, null]) {assert.strictEqual(parseSemanticViewMode(v), "auto");}
  });
});

suite("P17-A/D semantic zoom controller", () => {
  test("disabled by default: tracks the level but applies nothing", () => {
    const sz = createSemanticZoom();
    const heard: Array<SemanticLod | null> = [];
    sz.subscribe((l) => heard.push(l));
    sz.attach("reactflow", 0.3);
    assert.strictEqual(sz.state.lod, "file");
    assert.strictEqual(sz.applied, null);
    assert.deepStrictEqual(heard, []);
    sz.setEnabled(true);
    assert.strictEqual(sz.applied, "file");
    sz.setEnabled(false);
    assert.strictEqual(sz.applied, null);
    assert.deepStrictEqual(heard, ["file", null]);
  });

  test("zoom before attach and from another renderer is ignored", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.updateZoom("webgl", 1);
    assert.strictEqual(sz.state.lod, null);
    sz.attach("reactflow", 0.45);
    assert.strictEqual(sz.applied, "symbol");
    sz.updateZoom("webgl", 0.15);
    assert.strictEqual(sz.applied, "symbol");
    assert.strictEqual(sz.state.ignoredZooms, 2);
  });

  test("renderer switch keeps the level and its hysteresis", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("reactflow", 0.3);
    sz.updateZoom("reactflow", 0.45); // inside the band, still File
    assert.strictEqual(sz.applied, "file");
    sz.updateZoom("webgl", 1);
    sz.attach("webgl", 0.45);
    assert.strictEqual(sz.applied, "file", "a fresh decision at 0.45 would be Symbol");
    assert.strictEqual(sz.state.transitions, 0);
  });

  test("suspension shows the existing representation and resumes the tracked level", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("webgl", 0.15);
    const heard: Array<SemanticLod | null> = [];
    sz.subscribe((l) => heard.push(l));
    sz.setSuspended("export");
    assert.strictEqual(sz.applied, null);
    sz.updateZoom("webgl", 1); // tracking goes on while suspended
    sz.setSuspended(null);
    assert.strictEqual(sz.applied, "symbol");
    assert.deepStrictEqual(heard, [null, "symbol"]);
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
    sz.updateZoom("reactflow", 0.15);
    assert.strictEqual(calls, 3);
    assert.strictEqual(sz.state.transitions, 2);
    sz.updateZoom("reactflow", Number.NaN);
    assert.strictEqual(sz.applied, "folder");
  });

  test("manual level ignores the zoom; Auto returns to the level of the current zoom", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("webgl", 1);
    const heard: Array<SemanticLod | null> = [];
    sz.subscribe((l) => heard.push(l));
    sz.setMode("folder");
    assert.strictEqual(sz.applied, "folder");
    for (const z of [0.15, 0.3, 0.6, 1.2, 1.8, 2.2, 0.8]) {sz.updateZoom("webgl", z);}
    assert.strictEqual(sz.applied, "folder", "zooming never changes a manual level");
    assert.deepStrictEqual(heard, ["folder"], "no listener call while zooming in a manual level");
    assert.strictEqual(sz.state.lod, "symbol", "the Auto level is still tracked");
    sz.setMode("detail");
    sz.setMode("auto");
    assert.strictEqual(sz.applied, "symbol");
    assert.deepStrictEqual(heard, ["folder", "detail", "symbol"]);
  });

  test("manual level before any camera, and while suspended", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.setMode("file");
    assert.strictEqual(sz.applied, "file", "a manual level needs no camera");
    sz.setSuspended("trace");
    assert.strictEqual(sz.applied, null);
    sz.setSuspended(null);
    assert.strictEqual(sz.applied, "file");
    sz.setEnabled(false);
    assert.strictEqual(sz.applied, null, "disabled always shows the existing representation");
  });

  test("Alt wheel holds Auto LOD through key release and resumes only on a real ordinary wheel zoom", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("webgl", 1);
    sz.noteWheelInput("webgl", true);
    sz.updateZoom("webgl", 0.15);
    assert.strictEqual(sz.applied, "symbol");
    assert.strictEqual(sz.state.geometricLodHeld, true);
    sz.setGeometricZoomActive(false); // Alt/Option keyup ends the indicator, not the hold.
    sz.updateZoom("webgl", 1.8); // unrelated camera synchronization remains held.
    assert.strictEqual(sz.applied, "symbol");
    sz.noteWheelInput("webgl", false);
    sz.updateZoom("webgl", 0.3);
    assert.strictEqual(sz.state.geometricLodHeld, false);
    assert.strictEqual(sz.applied, "file");
  });

  test("Selection Lock and geometric hold are independent and Auto resumes after both clear", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("reactflow", 1);
    sz.setSelectionLocked(true);
    sz.noteWheelInput("reactflow", true);
    sz.updateZoom("reactflow", 0.15);
    assert.strictEqual(sz.applied, "symbol");
    sz.setGeometricZoomActive(false);
    sz.noteWheelInput("reactflow", false);
    sz.updateZoom("reactflow", 0.3);
    assert.strictEqual(sz.state.geometricLodHeld, false);
    assert.strictEqual(sz.state.selectionLodHeld, true);
    assert.strictEqual(sz.applied, "symbol");
    sz.setSelectionLocked(false);
    assert.strictEqual(sz.applied, "file");
  });

  test("an explicit Auto group drill advances Selection Lock once and re-locks the new LOD", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("reactflow", 0.15);
    assert.strictEqual(sz.applied, "folder");
    sz.setSelectionLocked(true);
    const request = sz.requestSelectionDrill();
    sz.updateZoom("reactflow", 1.02);
    assert.strictEqual(sz.applied, "file", "one group drill advances only one semantic level, despite the large zoom jump");
    assert.strictEqual(sz.state.selectionLodHeld, true);
    assert.strictEqual(sz.state.selectionDrillPending, false);
    sz.updateZoom("reactflow", 0.15);
    assert.strictEqual(sz.applied, "file", "selection remains locked to the drilled level");
    sz.cancelSelectionDrill(request);
    assert.strictEqual(sz.applied, "file");
  });

  test("a geometric LOD hold still blocks an explicit Selection Lock drill request", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("webgl", 0.15);
    sz.setSelectionLocked(true);
    sz.noteWheelInput("webgl", true);
    sz.updateZoom("webgl", 0.16);
    const request = sz.requestSelectionDrill();
    sz.updateZoom("webgl", 1.02);
    assert.strictEqual(sz.state.geometricLodHeld, true);
    assert.strictEqual(sz.applied, "folder");
    sz.cancelSelectionDrill(request);
    assert.strictEqual(sz.state.selectionDrillPending, false);
  });

  test("manual View and explicit graph reset do not leave stale geometric locks", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("webgl", 1);
    sz.noteWheelInput("webgl", true);
    sz.updateZoom("webgl", 0.15);
    sz.setMode("folder");
    assert.strictEqual(sz.applied, "folder");
    sz.setMode("auto");
    assert.strictEqual(sz.state.geometricLodHeld, false);
    assert.strictEqual(sz.applied, "folder");
  });

  test("disabling Semantic Zoom clears geometric hold and re-enabling uses the current camera zoom", () => {
    const sz = createSemanticZoom();
    sz.setEnabled(true);
    sz.attach("webgl", 1);
    sz.noteWheelInput("webgl", true);
    sz.updateZoom("webgl", 0.15);
    sz.setEnabled(false);
    assert.strictEqual(sz.state.geometricLodHeld, false);
    sz.setEnabled(true);
    assert.strictEqual(sz.applied, "folder");
  });
});
