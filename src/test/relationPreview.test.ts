import * as assert from "assert";
import { isPreviewedRelation, relationHighlightId, RELATION_PREVIEW_STYLE } from "../shared/relationPreview";
import { aggregateEdges, type VisualEdge } from "../shared/edgeAggregation";
import type { GraphEdgeKind } from "../shared/protocol";

suite("Inspector relation preview", () => {
  const kinds: GraphEdgeKind[] = ["calls", "constructs", "dataflow", "updates", "references"];
  for (const kind of kinds) {
    test(`${kind}: original member maps to projected aggregate and clears on leave`, () => {
      const edge = (id: string): VisualEdge => ({ id, kind, source: "projected-source", target: "projected-target", originalSource: `source-${id}`, originalTarget: `target-${id}`, collapsedBridge: true });
      const drawn = aggregateEdges([edge("one"), edge("two")]);
      assert.strictEqual(drawn.length, 1);
      assert.notStrictEqual(drawn[0].id, "two");
      assert.strictEqual(isPreviewedRelation(drawn[0].members, "two", drawn[0].id), true);
      assert.strictEqual(isPreviewedRelation(drawn[0].members, drawn[0].id, drawn[0].id), true);
      assert.strictEqual(isPreviewedRelation(drawn[0].members, "other"), false);
      assert.strictEqual(isPreviewedRelation(drawn[0].members, null), false);
    });
  }
  test("preview style is visible and renderer-neutral", () => {
    assert.strictEqual(RELATION_PREVIEW_STYLE.opacity, 1);
    assert.ok(RELATION_PREVIEW_STYLE.strokeWidth > 2.6);
    assert.ok(RELATION_PREVIEW_STYLE.stroke);
  });
  test("hover overrides the selected lens and leave restores it until close", () => {
    assert.strictEqual(relationHighlightId("hover", null, null), "hover");
    assert.strictEqual(relationHighlightId("hover", "selected", null), "hover");
    assert.strictEqual(relationHighlightId(null, "selected", null), "selected");
    assert.strictEqual(relationHighlightId("other", "selected", null), "other");
    assert.strictEqual(relationHighlightId(null, "selected", null), "selected");
    assert.strictEqual(relationHighlightId(null, null, null), null);
    assert.strictEqual(relationHighlightId(null, null, "canvas"), "canvas");
  });
});
