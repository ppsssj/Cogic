import * as assert from "assert";
import { architectureFocusBounds } from "../architecture/architectureFocus";

suite("Architecture dependency camera bounds", () => {
  test("includes selected and related displayed node bounds", () => {
    assert.deepStrictEqual(architectureFocusBounds([
      { x: 20, y: 30, width: 40, height: 50 },
      { x: 100, y: 60, width: 20, height: 20 },
    ]), { x: 20, y: 30, width: 100, height: 50 });
  });

  test("includes edge path points beyond the endpoint nodes", () => {
    assert.deepStrictEqual(architectureFocusBounds(
      [{ x: 0, y: 0, width: 10, height: 10 }, { x: 90, y: 0, width: 10, height: 10 }],
      [{ x: 50, y: -25 }],
    ), { x: 0, y: -25, width: 100, height: 35 });
  });

  test("returns null when no displayed geometry is available", () => {
    assert.strictEqual(architectureFocusBounds([], [{ x: Number.NaN, y: 0 }]), null);
  });
});
