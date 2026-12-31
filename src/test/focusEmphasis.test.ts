import * as assert from "assert";
import { connectedRelationText, FOCUS_EMPHASIS_ADAPTIVE, FOCUS_EMPHASIS_LEGACY, focusEmphasisVars, focusNodeAlpha } from "../shared/focusEmphasis";

suite("Focus emphasis (shared table, relation text)", () => {
  test("legacy keeps the numbers the product drew; adaptive is softer, never fully hidden or fully opaque", () => {
    assert.deepStrictEqual(FOCUS_EMPHASIS_LEGACY, { nodeContext: 0.25, nodeDim: 0.5, edgeContext: 0.12, rowContext: 0.35, badgeContext: 0.3 });
    for (const k of Object.keys(FOCUS_EMPHASIS_LEGACY) as Array<keyof typeof FOCUS_EMPHASIS_LEGACY>) {
      assert.ok(FOCUS_EMPHASIS_ADAPTIVE[k] > FOCUS_EMPHASIS_LEGACY[k], `${k} is softer in adaptive`);
      assert.ok(FOCUS_EMPHASIS_ADAPTIVE[k] < 1 && FOCUS_EMPHASIS_ADAPTIVE[k] >= 0.15, `${k} stays visible`);
    }
    assert.ok(FOCUS_EMPHASIS_ADAPTIVE.nodeContext < FOCUS_EMPHASIS_ADAPTIVE.nodeDim, "context is dimmer than dim");
  });

  test("node alpha follows the class; unrelated classes draw at 1", () => {
    assert.strictEqual(focusNodeAlpha("cgFocus--context", FOCUS_EMPHASIS_ADAPTIVE), 0.4);
    assert.strictEqual(focusNodeAlpha("cgFocus--dim", FOCUS_EMPHASIS_ADAPTIVE), 0.65);
    assert.strictEqual(focusNodeAlpha("cgFocus--connected", FOCUS_EMPHASIS_ADAPTIVE), 1);
    assert.strictEqual(focusNodeAlpha("cgFocus--center", FOCUS_EMPHASIS_ADAPTIVE), 1);
    assert.strictEqual(focusNodeAlpha(undefined, FOCUS_EMPHASIS_ADAPTIVE), 1);
    assert.strictEqual(focusNodeAlpha("cgFocus--dim", FOCUS_EMPHASIS_LEGACY), 0.5);
  });

  test("the stylesheet variables carry the same numbers", () => {
    assert.deepStrictEqual(focusEmphasisVars(FOCUS_EMPHASIS_ADAPTIVE), { "--cg-fe-node-ctx": "0.4", "--cg-fe-node-dim": "0.65", "--cg-fe-edge-ctx": "0.2", "--cg-fe-row-ctx": "0.5", "--cg-fe-badge-ctx": "0.4" });
  });

  const names: Record<string, string> = { A: "process", B: "save", C: "load", D: "Book" };
  const nameOf = (id: string) => names[id];
  const edges = [
    { source: "A", target: "B", kind: "calls" as const },
    { source: "B", target: "C", kind: "calls" as const },
    { source: "A", target: "C", kind: "dataflow" as const },
    { source: "D", target: "B", kind: "constructs" as const },
  ];
  test("a directly connected node names how it relates to the focus; with Multi-Focus the first is named and the rest counted", () => {
    assert.strictEqual(connectedRelationText("B", new Set(["A"]), edges, nameOf), "called by process");
    assert.strictEqual(connectedRelationText("A", new Set(["B"]), edges, nameOf), "calls save");
    assert.strictEqual(connectedRelationText("C", new Set(["A", "B"]), edges, nameOf), "called by save +1", "union of two focus targets, the node is connected to both");
    assert.strictEqual(connectedRelationText("D", new Set(["A", "B"]), edges, nameOf), "creates save");
  });

  test("nothing for a focused node, an unconnected node or an unnamed end; a repeated relation is said once", () => {
    assert.strictEqual(connectedRelationText("A", new Set(["A"]), edges, nameOf), null);
    assert.strictEqual(connectedRelationText("D", new Set(["C"]), edges, nameOf), null);
    assert.strictEqual(connectedRelationText("B", new Set(["A"]), edges, () => undefined), null);
    assert.strictEqual(connectedRelationText("B", new Set(["A"]), [...edges, { source: "A", target: "B", kind: "calls" }], nameOf), "called by process");
  });
});
