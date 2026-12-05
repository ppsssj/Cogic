import * as assert from "assert";
import { clearSelectionFocus, escapeAction } from "../shared/selectionEscape";

suite("Selection escape policy", () => {
  test("lens closes before selection, then selection clears, then escape does nothing", () => {
    assert.strictEqual(escapeAction(true, 2), "close-lens");
    assert.strictEqual(escapeAction(false, 2), "clear-selection");
    assert.strictEqual(escapeAction(false, 0), "none");
  });
  test("only selection-owned focus nodes are removed", () => {
    assert.deepStrictEqual(clearSelectionFocus({ nodes: ["selected-a", "explicit", "selected-b"], edges: ["explicit-edge"] }, new Set(["selected-a", "selected-b"])), { nodes: ["explicit"], edges: ["explicit-edge"] });
  });
});
