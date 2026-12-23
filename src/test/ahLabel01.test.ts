import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import { badgeKindText } from "../shared/edgeLabel";
import { aggregateEdges, type VisualEdge } from "../shared/edgeAggregation";
import { aggregateArchitectureVisualEdges } from "../architecture/architectureVisualization";

// AH-LABEL-01: an Architecture Health dependency made of `references` relations must not be badged "calls".
const member = (id: string): VisualEdge => ({
  id, kind: "references", source: "file:a.ts:0", target: "file:b.ts:0", originalSource: "file:a.ts:0", originalTarget: "file:b.ts:0", collapsedBridge: false,
});
const webview = (p: string) => fs.readFileSync(path.resolve(__dirname, "../../webview-ui/src", p), "utf8");

suite("AH-LABEL-01 badge kind text", () => {
  test("the badge word is the kind label when there is one, else the kind", () => {
    assert.strictEqual(badgeKindText("calls", "dependency"), "dependency");
    assert.strictEqual(badgeKindText("references"), "references");
    assert.strictEqual(badgeKindText("calls"), "calls");
    assert.strictEqual(badgeKindText("constructs", undefined), "constructs");
  });

  test("an architecture aggregate of references keeps the dependency label, not its styling kind", () => {
    const [edge] = aggregateArchitectureVisualEdges([member("r1"), member("r2")]);
    assert.strictEqual(edge.members.length, 2);
    assert.strictEqual(edge.kind, "calls");
    assert.strictEqual(badgeKindText(edge.kind, edge.kindLabel), "dependency");
  });

  test("a normal references aggregate is still badged references (no kindLabel)", () => {
    const [edge] = aggregateEdges([member("r1"), member("r2")]);
    assert.strictEqual(edge.kind, "references");
    assert.strictEqual(badgeKindText(edge.kind, edge.kindLabel), "references");
  });

  test("both renderers draw/size/name the badge from the kind label", () => {
    const scene = webview("webgl/scene.ts"), model = webview("webgl/model.ts"), rf = webview("components/AggregateEdge.tsx");
    assert.ok(!/\$\{agg\.kind\} ×/.test(scene) && !/\$\{agg\.kind\} ×/.test(rf), "badge size text must not use the raw kind");
    assert.ok(!/info\.count \+ " " \+ info\.kind \+/.test(scene), "accessible name must not use the raw kind");
    assert.ok(/kindLabel \?\? b\.kind/.test(model), "WebGL badge text must prefer kindLabel");
    assert.ok(/kindLabel: agg\.kindLabel/.test(scene), "WebGL badge info must carry kindLabel");
  });
});
