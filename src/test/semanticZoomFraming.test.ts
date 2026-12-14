import * as assert from "assert";
import { createSemanticZoom, framingStep, framingLevel, FRAMING_START_LOD, SEMANTIC_ZOOM_THRESHOLDS, type SemanticLod } from "../shared/semanticZoom";

// PIT-02D/E: Fit Graph against Semantic Zoom. The zooms are ones measured in VS Code, where a level's own layout fits
// at a zoom belonging to another level, so following the zoom never settles.
type Fits = Record<SemanticLod, number>;
const NO_FIXED_POINT: Fits = { detail: 0.15, symbol: 0.196, file: 0.767, folder: 0.737 };
const SMALL: Fits = { detail: 0.8, symbol: 0.9, file: 1.2, folder: 1.5 };

type Zoom = ReturnType<typeof createSemanticZoom>;
function zoomAt(zoom: number): Zoom {
  const sz = createSemanticZoom();
  sz.setEnabled(true);
  sz.attach("reactflow", zoom);
  return sz;
}
/** A framing as CanvasPane runs it: choose level by level, then move the camera once. */
function fit(sz: Zoom, fits: Fits) {
  if (sz.holdFraming(FRAMING_START_LOD)) {
    for (let next = framingStep(sz.applied!, fits[sz.applied!]); next; next = framingStep(sz.applied!, fits[sz.applied!])) { sz.holdFraming(next); }
  }
  sz.updateZoom("reactflow", fits[sz.applied!]);
  return [sz.applied, sz.state.zoom];
}
const userZoom = (sz: Zoom, factor: number) => {
  sz.noteWheelInput("reactflow", false);
  sz.updateZoom("reactflow", sz.state.zoom! * factor);
  return sz.applied;
};

suite("PIT-02E framing and Semantic Zoom", () => {
  test("negative control: a level that follows the fit of its own layout never settles", () => {
    const sz = zoomAt(0.48);
    const seen = [1, 2, 3, 4, 5, 6].map(() => { sz.resetLodHolds(); sz.attach("reactflow", NO_FIXED_POINT[sz.applied!]); return sz.applied; });
    assert.notStrictEqual(seen[4], seen[5], seen.join(","));
  });
  test("framing gives one result whatever the history, and repeating it changes nothing", () => {
    for (const from of [0.1, 0.3, 0.48, 0.9, 2.2]) {
      const sz = zoomAt(from);
      for (let i = 0; i < 3; i++) { assert.deepStrictEqual(fit(sz, NO_FIXED_POINT), ["file", 0.767], `from ${from}`); }
    }
  });
  test("a graph that fits at a readable zoom keeps its symbols; a very large one reaches Folder", () => {
    assert.deepStrictEqual(fit(zoomAt(0.15), SMALL), ["symbol", 0.9]);
    assert.strictEqual(fit(zoomAt(0.9), { detail: 0.1, symbol: 0.1, file: 0.18, folder: 0.3 })[0], "folder");
    assert.strictEqual(framingStep("symbol", 1.8), "detail");
  });
  test("after a framing, zooming out never adds detail and zooming in never removes it", () => {
    for (const fits of [NO_FIXED_POINT, SMALL, { detail: 0.2, symbol: 0.2, file: 0.45, folder: 0.737 }]) {
      for (const factor of [0.95, 1 / 0.95]) {
        const sz = zoomAt(0.48);
        fit(sz, fits);
        const order = ["folder", "file", "symbol", "detail"];
        let last = order.indexOf(sz.applied!);
        for (let i = 0; i < 30; i++) {
          const now = order.indexOf(userZoom(sz, factor)!);
          assert.ok(factor < 1 ? now <= last : now >= last, `${factor} step ${i}`);
          last = now;
        }
      }
    }
  });
  test("a camera report without a zoom change keeps the framed level", () => {
    const sz = zoomAt(0.48);
    fit(sz, NO_FIXED_POINT);
    sz.releaseFraming();
    sz.updateZoom("reactflow", sz.state.zoom!);
    assert.strictEqual(sz.applied, "file");
  });
  test("the framed level carries to the other renderer", () => {
    const sz = zoomAt(0.48);
    fit(sz, NO_FIXED_POINT);
    sz.attach("webgl", 0.767);
    assert.strictEqual(sz.applied, "file");
  });
  test("manual level, selection lock and Semantic Zoom off are not reframed", () => {
    const manual = zoomAt(0.48);
    manual.setMode("detail");
    assert.strictEqual(manual.holdFraming("symbol"), false);
    const locked = zoomAt(0.48);
    locked.setSelectionLocked(true);
    assert.strictEqual(locked.holdFraming("file"), false);
    const off = createSemanticZoom();
    off.attach("reactflow", 0.48);
    assert.strictEqual(off.holdFraming("symbol"), false);
  });
  test("a selection released while framed keeps the framed level", () => {
    const sz = zoomAt(0.48);
    fit(sz, NO_FIXED_POINT);
    sz.setSelectionLocked(true);
    sz.setSelectionLocked(false);
    assert.strictEqual(sz.applied, "file");
  });

  test("PIT-02F: the level is decided from sizes alone, the same whatever was applied before", () => {
    const t = SEMANTIC_ZOOM_THRESHOLDS;
    const fit = (zooms: Partial<Record<SemanticLod, number>>) => (level: SemanticLod) => zooms[level] ?? 1;
    assert.strictEqual(framingLevel(fit({ symbol: 0.9 }), t), "symbol");
    assert.strictEqual(framingLevel(fit({ symbol: 2 }), t), "detail");
    assert.strictEqual(framingLevel(fit({ symbol: 0.2, file: 0.45 }), t), "file");
    assert.strictEqual(framingLevel(fit({ symbol: 0.1, file: 0.15, folder: 0.44 }), t), "folder");
    const asked: SemanticLod[] = [];
    framingLevel((level) => { asked.push(level); return 0.1; }, t);
    assert.deepStrictEqual(asked, ["symbol", "file", "folder"], "each level's layout is measured once");
  });

  test("PIT-02F: a selection, a manual level or the setting off leaves nothing to decide", () => {
    const zoom = createSemanticZoom();
    zoom.setEnabled(true);
    assert.strictEqual(zoom.canHoldFraming(), true);
    zoom.setSelectionLocked(true);
    assert.strictEqual(zoom.canHoldFraming(), false);
    zoom.setSelectionLocked(false);
    zoom.setMode("file");
    assert.strictEqual(zoom.canHoldFraming(), false);
    zoom.setMode("auto");
    zoom.setEnabled(false);
    assert.strictEqual(zoom.canHoldFraming(), false);
  });
});
