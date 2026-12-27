import * as assert from "assert";
import { easeInOutCubic, TRANSITION_MS, transitionDuration, wipeBoundary } from "../shared/transitionMath";

suite("B7 D2 Wipe Reveal timing", () => {
  test("the wipe lasts 190 ms (inside the 150-220 ms candidate range) and reduced motion turns it off", () => {
    assert.strictEqual(TRANSITION_MS.wipe, 190);
    assert.ok(TRANSITION_MS.wipe >= 150 && TRANSITION_MS.wipe <= 220);
    assert.strictEqual(transitionDuration("wipe", false), 190);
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
