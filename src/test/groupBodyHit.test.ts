import * as assert from "assert";
import { resolveGroupBodyHit } from "../shared/groupBodyHit";

suite("Expanded group body hit testing", () => {
  test("empty expanded group body follows the canvas background path", () => {
    assert.deepStrictEqual(resolveGroupBodyHit(true, null), { type: "background" });
  });

  test("a real edge inside the body keeps edge selection priority", () => {
    assert.deepStrictEqual(resolveGroupBodyHit(true, "edge-1"), { type: "edge", edgeId: "edge-1" });
  });

  test("collapsed groups retain node/card click behavior", () => {
    assert.deepStrictEqual(resolveGroupBodyHit(false, null), { type: "node" });
  });
});
