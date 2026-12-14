import * as assert from "assert";
import { createSemanticZoom, framingLod, type SemanticLod } from "../shared/semanticZoom";

// PIT-02D: the Fit Graph oscillation. The zooms are the ones measured in VS Code: the Symbol layout of the fixture fits
// at 0.196 (a Folder zoom) and its Folder layout at 0.737 (a Symbol zoom), so no level agrees with its own fit.
const FIT: Record<SemanticLod, number> = { detail: 0.15, symbol: 0.196, file: 0.45, folder: 0.737 };

function zoomAt(zoom: number) {
  const sz = createSemanticZoom();
  sz.setEnabled(true);
  sz.attach("reactflow", zoom);
  return sz;
}
/** The camera moves to the fit of the drawn layout in animation steps; the level may change the layout on the way. */
function animate(sz: ReturnType<typeof createSemanticZoom>, to: number) {
  const from = sz.state.zoom!;
  for (let i = 1; i <= 8; i++) { sz.updateZoom("reactflow", from + (to - from) * (i / 8)); }
}
/** Fit Graph as CanvasPane does it: choose and hold, frame, then frame again against the layout that came out. */
function fitGraph(sz: ReturnType<typeof createSemanticZoom>) {
  sz.holdFraming(framingLod(sz.applied, FIT[sz.applied!], true));
  animate(sz, FIT[sz.applied!]);
  return { level: sz.applied, zoom: sz.state.zoom };
}

suite("PIT-02D Fit Graph and Semantic Zoom", () => {
  test("negative control: following the zoom through repeated framing never settles", () => {
    const sz = zoomAt(0.48);
    const seen = [1, 2, 3, 4, 5, 6].map(() => { animate(sz, FIT[sz.applied!]); return sz.applied; });
    assert.ok(new Set(seen).size > 1, seen.join(","));
    assert.notStrictEqual(seen[4], seen[5]);
  });
  test("repeated Fit Graph gives the same level and zoom", () => {
    const sz = zoomAt(0.48);
    const seen = [1, 2, 3, 4, 5, 6].map(() => fitGraph(sz));
    assert.deepStrictEqual(seen, Array(6).fill({ level: "folder", zoom: FIT.folder }));
  });
  test("Fit never adds detail, from any starting level", () => {
    for (const [zoom, level] of [[0.15, "folder"], [0.3, "file"], [0.8, "folder"], [2, "folder"]] as const) {
      const sz = zoomAt(zoom);
      assert.strictEqual(fitGraph(sz).level, level, `from ${zoom}`);
      assert.strictEqual(fitGraph(sz).level, level, `again from ${zoom}`);
    }
  });
  test("an automatic framing may add detail, and is then held", () => {
    assert.strictEqual(framingLod("folder", 0.8, false), "symbol");
    assert.strictEqual(framingLod(null, 0.196, true), "folder");
  });
  test("a framing that began on a preliminary layout still settles when the final one arrives", () => {
    const sz = zoomAt(0.48);
    sz.holdFraming(framingLod(sz.applied, 0.489, false)); // the preliminary layout fits at a Symbol zoom
    animate(sz, FIT.symbol);
    for (let i = 0; i < 2; i++) { // CanvasPane frames at most twice more, never adding detail
      sz.holdFraming(framingLod(sz.applied, FIT[sz.applied!], true));
      animate(sz, FIT[sz.applied!]);
    }
    assert.deepStrictEqual([sz.applied, sz.state.zoom], ["folder", FIT.folder]);
  });
  test("the level does not change by itself; the next wheel zoom decides it again", () => {
    const sz = zoomAt(0.48);
    fitGraph(sz);
    sz.releaseFraming();
    assert.strictEqual(sz.applied, "folder");
    fitGraph(sz);
    sz.noteWheelInput("reactflow", false);
    sz.updateZoom("reactflow", 0.8);
    assert.strictEqual(sz.applied, "symbol");
  });
  test("a selection released while framed keeps the framed level", () => {
    const sz = zoomAt(0.48);
    fitGraph(sz);
    sz.setSelectionLocked(true);
    sz.setSelectionLocked(false);
    assert.strictEqual(sz.applied, "folder");
  });
  test("a group drill, a level button, or turning Semantic Zoom off ends the hold", () => {
    for (const end of [
      (sz: ReturnType<typeof createSemanticZoom>) => { sz.requestSelectionDrill(); },
      (sz: ReturnType<typeof createSemanticZoom>) => { sz.setMode("detail"); sz.setMode("auto"); },
      (sz: ReturnType<typeof createSemanticZoom>) => { sz.setEnabled(false); },
      (sz: ReturnType<typeof createSemanticZoom>) => { sz.resetLodHolds(); },
    ]) {
      const sz = zoomAt(0.48);
      fitGraph(sz);
      end(sz);
      assert.strictEqual(sz.state.framingLodHeld, false);
    }
  });
  test("a manual level and Semantic Zoom off are not held", () => {
    const manual = zoomAt(0.48);
    manual.setMode("symbol");
    manual.holdFraming("folder");
    assert.strictEqual(manual.applied, "symbol");
    const off = createSemanticZoom();
    off.attach("reactflow", 0.48);
    off.holdFraming("folder");
    assert.strictEqual(off.applied, null);
  });
});
