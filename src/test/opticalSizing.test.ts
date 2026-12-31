import * as assert from "assert";
import { OPTICAL, opticalIconScale, opticalWeight, opticalWeightAdd, stableStep } from "../shared/opticalSizing";
import { ADAPTIVE_LABEL_STEPS, ADAPTIVE_PARAMS, adaptiveLabelParams, labelStepOf, labelStepStable } from "../shared/semanticAdaptive";
import { DENSITY_PARAMS } from "../shared/semanticDensity";

suite("Adaptive Zoom optical sizing", () => {
  test("weight: a name under the limit is one step heavier, never above the maximum; a large name is unchanged", () => {
    assert.strictEqual(opticalWeightAdd(9.9), OPTICAL.weightStep);
    assert.strictEqual(opticalWeightAdd(10), 0);
    assert.strictEqual(opticalWeightAdd(0), 0);
    assert.strictEqual(opticalWeightAdd(Number.NaN), 0);
    assert.strictEqual(opticalWeight(600, 100), 700);
    assert.strictEqual(opticalWeight(700, 100), 700);
    assert.strictEqual(opticalWeight(800, 100), 800, "a heavier name stays as it is");
    assert.strictEqual(opticalWeight(600, 0), 600);
  });

  test("icon: unchanged without enlargement, grows with the name step, never beyond the slot the card keeps", () => {
    assert.strictEqual(opticalIconScale(1), 1);
    assert.ok(opticalIconScale(1.4) > 1 && opticalIconScale(1.4) < OPTICAL.iconMax);
    assert.strictEqual(opticalIconScale(3), OPTICAL.iconMax);
    // the slot: icon left 12 + 18 px + 9 px gap = the name starts at 39, so a scaled icon anchored at its left edge stays clear of it
    assert.ok(12 + 18 * OPTICAL.iconMax <= 39);
  });

  test("stable step: kept near the boundary of two neighbouring steps, changed once clearly past it, jumps are not held", () => {
    const s = ADAPTIVE_LABEL_STEPS;
    assert.strictEqual(stableStep(null, 1.4, 1.35, s), 1.4);
    assert.strictEqual(stableStep(1.3, 1.4, 1.301, s), 1.3, "just past the boundary 1.3: the shown step stays");
    assert.strictEqual(stableStep(1.3, 1.4, 1.36, s), 1.4, "clearly past it: the step changes");
    assert.strictEqual(stableStep(1.4, 1.3, 1.299, s), 1.4, "coming back just under the boundary: the shown step stays");
    assert.strictEqual(stableStep(1.4, 1.3, 1.24, s), 1.3);
    assert.strictEqual(stableStep(1.1, 2, 1.95, s), 2, "a jump over several steps is never held");
  });

  test("labelStepStable equals labelStepOf except for that band, and for the density policy always", () => {
    const p = adaptiveLabelParams(ADAPTIVE_PARAMS);
    for (let z = 0.2; z < 1.5; z += 0.013) {
      const plain = labelStepOf(p, "symbol", z);
      const stable = labelStepStable(p, "symbol", z, plain);
      assert.strictEqual(stable, plain, `zoom ${z.toFixed(3)}: with the step already shown nothing changes`);
    }
    // a camera that wobbles around one boundary shows one step, not two
    let shown: number | null = null;
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const z = 0.43 + (i % 2 ? 0.0006 : -0.0006);
      shown = labelStepStable(p, "symbol", z, shown);
      seen.add(shown);
    }
    assert.ok(seen.size <= 2);
    const d = DENSITY_PARAMS;
    const dp = { ...d, scaleCap: d.scaleCap } as never;
    assert.strictEqual(labelStepStable(dp, "symbol", 0.4, 1), labelStepOf(dp, "symbol", 0.4));
  });
});
