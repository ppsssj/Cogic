import * as assert from "assert";
import { clearSelectionFocus, escapeAction, releaseSelectedNodeFocus } from "../shared/selectionEscape";

suite("Selection escape policy", () => {
  test("lens closes before selection, then selection clears, then escape does nothing", () => {
    assert.strictEqual(escapeAction(true, 2), "close-lens");
    assert.strictEqual(escapeAction(false, 2), "clear-selection");
    assert.strictEqual(escapeAction(false, 0), "none");
  });
  test("only selection-owned focus nodes are removed", () => {
    assert.deepStrictEqual(clearSelectionFocus({ nodes: ["selected-a", "explicit", "selected-b"], edges: ["explicit-edge"] }, new Set(["selected-a", "selected-b"])), { nodes: ["explicit"], edges: ["explicit-edge"] });
  });
  test("removing one selected node from the Inspector list releases the focus the selection added, and only that node's", () => {
    const focus = { nodes: ["a", "b", "c"], edges: ["e"] };
    assert.deepStrictEqual(releaseSelectedNodeFocus(focus, "b", new Set(["a", "b", "c"])), { nodes: ["a", "c"], edges: ["e"] });
    assert.deepStrictEqual(releaseSelectedNodeFocus(focus, "a", new Set(["a", "b", "c"])), { nodes: ["b", "c"], edges: ["e"] });
  });
  test("a focus the user added on its own (not owned by the selection) stays when the node leaves the selection", () => {
    const focus = { nodes: ["a", "b"], edges: [] };
    assert.strictEqual(releaseSelectedNodeFocus(focus, "b", new Set(["a"])), focus, "same object: nothing changes");
    assert.strictEqual(releaseSelectedNodeFocus(focus, "zzz", new Set(["zzz"])), focus, "not in the focus: nothing to release");
  });
});
