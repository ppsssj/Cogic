import * as assert from "assert";
import { SYMBOL_CLICK_ZOOM, symbolClickZoom, groupMoveDuration, easeInOutCubic, TRANSITION_MS, transitionDuration, wipeBoundary, wipeLegDuration, wipeLegPosition } from "../shared/transitionMath";

suite("B7 Symbol click zoom (adaptive)", () => {
  test("below 1.2 the click zooms in to 1.2; at or above it the zoom is kept (never zoomed out)", () => {
    assert.strictEqual(SYMBOL_CLICK_ZOOM, 1.2);
    for (const z of [0.05, 0.3, 0.8, 1.19]) { assert.strictEqual(symbolClickZoom(z), 1.2); }
    for (const z of [1.2, 1.2000001, 1.8, 2.2]) { assert.ok(symbolClickZoom(z) >= 1.2 && symbolClickZoom(z) === Math.max(z, 1.2)); }
    assert.strictEqual(symbolClickZoom(1.8), 1.8);
    assert.strictEqual(symbolClickZoom(2.2), 2.2);
    assert.strictEqual(symbolClickZoom(Number.NaN), 1.2, "a bad zoom falls back to 1.2");
  });
});

suite("B7 D2 Wipe Reveal timing", () => {
  test("the camera move of a group click: 180-450 ms by its distance, none when already in place, and 450 ms is the long-move candidate beside the 350 ms wipe", () => {
    assert.strictEqual(groupMoveDuration(0), 0);
    assert.strictEqual(groupMoveDuration(0.005), 0);
    assert.strictEqual(groupMoveDuration(0.02), 185);
    assert.ok(groupMoveDuration(0.2) > 180 && groupMoveDuration(0.2) < groupMoveDuration(0.6));
    assert.strictEqual(groupMoveDuration(1), 450);
    assert.strictEqual(groupMoveDuration(5), 450);
    let last = 0;
    for (let m = 0.02; m < 3; m += 0.05) { const d = groupMoveDuration(m); assert.ok(d >= last && d >= 180 && d <= 450); last = d; }
  });

  test("a leg that goes on from the current boundary: same path shape, time by the distance left, never a jump", () => {
    // fresh Hidden = the boundary from the right edge to the left edge
    assert.strictEqual(wipeLegPosition(500, 100, 0), 500);
    assert.strictEqual(wipeLegPosition(500, 100, 1), 100);
    assert.ok(Math.abs(wipeLegPosition(500, 100, 0.3) - wipeBoundary(100, 500, 0.3, true)) < 1e-9);
    assert.ok(Math.abs(wipeLegPosition(100, 500, 0.3) - wipeBoundary(100, 500, 0.3, false)) < 1e-9);
    // a Show started when a Hidden has the boundary at x = 340: it starts exactly there and ends at the right edge
    assert.strictEqual(wipeLegPosition(340, 500, 0), 340);
    assert.strictEqual(wipeLegPosition(340, 500, 1), 500);
    // the time follows the distance, within 40 % .. 100 % of the full duration
    assert.strictEqual(wipeLegDuration(350, 100, 500, 100, 500), 350);
    assert.strictEqual(wipeLegDuration(350, 100, 500, 340, 500), 350 * 0.4);
    assert.strictEqual(wipeLegDuration(350, 100, 500, 450, 500), 350 * 0.4, "never below 40 %");
    assert.ok(Math.abs(wipeLegDuration(350, 100, 500, 200, 500) - 350 * 0.75) < 1e-9);
  });

  test("the wipe lasts 350 ms and reduced motion turns it off", () => {
    assert.strictEqual(TRANSITION_MS.wipe, 350);
    assert.strictEqual(transitionDuration("wipe", false), 350);
    assert.strictEqual(transitionDuration("wipe", true), 0);
  });

  test("the easing is smooth at both ends, monotone, and has no overshoot", () => {
    assert.strictEqual(easeInOutCubic(0), 0);
    assert.strictEqual(easeInOutCubic(1), 1);
    assert.strictEqual(easeInOutCubic(0.5), 0.5);
    let last = -1;
    for (let i = 0; i <= 100; i++) {
      const v = easeInOutCubic(i / 100);
      assert.ok(v >= last && v >= 0 && v <= 1);
      last = v;
    }
    assert.ok(easeInOutCubic(0.1) < 0.1 && easeInOutCubic(0.9) > 0.9, "slow at the ends, quick in the middle");
    assert.strictEqual(easeInOutCubic(-1), 0);
    assert.strictEqual(easeInOutCubic(2), 1);
  });

  test("Show is Hidden run backwards: the boundary goes from the left edge to the right edge, along the same path", () => {
    assert.strictEqual(wipeBoundary(100, 500, 0, false), 100);
    assert.strictEqual(wipeBoundary(100, 500, 1, false), 500);
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      assert.ok(Math.abs(wipeBoundary(100, 500, t, false) - wipeBoundary(100, 500, 1 - t, true)) < 1e-9, "same path, reversed in time");
    }
    let last = -Infinity;
    for (let i = 0; i <= 50; i++) {
      const x = wipeBoundary(100, 500, i / 50, false);
      assert.ok(x >= last && x >= 100 && x <= 500);
      last = x;
    }
  });

  test("the boundary runs from the right edge to the left edge of the group, never outside it", () => {
    assert.strictEqual(wipeBoundary(100, 500, 0), 500);
    assert.strictEqual(wipeBoundary(100, 500, 1), 100);
    let last = Infinity;
    for (let i = 0; i <= 50; i++) {
      const x = wipeBoundary(100, 500, i / 50);
      assert.ok(x <= last && x >= 100 && x <= 500);
      last = x;
    }
  });
});
