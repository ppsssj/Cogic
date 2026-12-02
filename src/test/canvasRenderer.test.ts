import * as assert from "assert";
import { DEFAULT_CANVAS_RENDERER, parseCanvasRenderer } from "../shared/canvasRenderer";

suite("P17-C canvas renderer setting", () => {
  test("WebGL unless React Flow is chosen explicitly", () => {
    assert.strictEqual(DEFAULT_CANVAS_RENDERER, "webgl");
    assert.strictEqual(parseCanvasRenderer("reactflow"), "reactflow");
    assert.strictEqual(parseCanvasRenderer("webgl"), "webgl");
    for (const v of [undefined, null, "", "ReactFlow", "canvas", 1, true, {}]) {
      assert.strictEqual(parseCanvasRenderer(v), "webgl", String(v));
    }
  });
});
