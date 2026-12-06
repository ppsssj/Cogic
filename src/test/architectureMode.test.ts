import * as assert from "assert";
import { toggleArchitectureInspector } from "../shared/architectureMode";

suite("Architecture Inspector mode", () => {
  test("entry opens a closed Inspector; exit preserves the current open state", () => {
    assert.deepStrictEqual(toggleArchitectureInspector(false, false), { active: true, inspectorOpen: true });
    assert.deepStrictEqual(toggleArchitectureInspector(false, true), { active: true, inspectorOpen: true });
    assert.deepStrictEqual(toggleArchitectureInspector(true, false), { active: false, inspectorOpen: false });
    assert.deepStrictEqual(toggleArchitectureInspector(true, true), { active: false, inspectorOpen: true });
  });
});
