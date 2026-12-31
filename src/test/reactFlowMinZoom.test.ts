import * as assert from "assert";
import { D2_MIN_ZOOM, DEFAULT_MIN_ZOOM, minZoomFor, reactFlowMinZoom } from "../shared/transitionMath";

suite("React Flow minZoom (issue #122)", () => {
  test("no zoom-out floor: the default floor of the mode", () => {
    assert.strictEqual(reactFlowMinZoom(null, 0.3, true), D2_MIN_ZOOM);
    assert.strictEqual(reactFlowMinZoom(null, 0.3, false), DEFAULT_MIN_ZOOM);
    assert.strictEqual(reactFlowMinZoom(null, undefined, true), minZoomFor(true));
  });

  test("with a floor: the floor, lowered to the current zoom when the camera is already below it", () => {
    assert.strictEqual(reactFlowMinZoom(0.2, 1.5, true), 0.2);
    assert.strictEqual(reactFlowMinZoom(0.2, 0.0955, true), 0.0955);
    assert.strictEqual(reactFlowMinZoom(0.2, undefined, false), 0.2);
  });

  test("a current zoom that is NaN or infinite never becomes the minZoom (it locked the camera: d3-zoom turns every zoom and pan into NaN)", () => {
    for (const bad of [NaN, Infinity, -Infinity]) {
      const z = reactFlowMinZoom(0.05, bad, true);
      assert.ok(Number.isFinite(z), `minZoom ${z} for a viewport zoom of ${bad}`);
      assert.strictEqual(z, 0.05);
    }
  });

  test("a floor that is not a finite number falls back to the default floor", () => {
    assert.strictEqual(reactFlowMinZoom(NaN, 0.5, true), D2_MIN_ZOOM);
    assert.strictEqual(reactFlowMinZoom(Infinity, 0.5, false), DEFAULT_MIN_ZOOM);
  });

  test("the result is always a finite number", () => {
    for (const floor of [null, 0.05, NaN, 0.5]) {
      for (const zoom of [undefined, NaN, 0.01, 1, Infinity]) {
        for (const mode of [true, false]) {
          assert.ok(Number.isFinite(reactFlowMinZoom(floor, zoom, mode)));
        }
      }
    }
  });
});
