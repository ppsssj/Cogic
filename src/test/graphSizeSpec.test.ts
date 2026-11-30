import * as assert from "assert";
import { CLASS_ROWS, classCardHeight, CODE_CARD, codeRowHeight } from "../shared/graphSizeSpec";

suite("P17-C graph size specification", () => {
  test("class card height follows the measured row metrics", () => {
    assert.strictEqual(classCardHeight(0), 0);
    assert.strictEqual(classCardHeight(1), 172); // 104 + 56.5 + 11
    assert.strictEqual(classCardHeight(16), 1139); // the Hono Context class, measured 1139 px drawn
    for (let n = 1; n < 40; n++) {
      assert.strictEqual(classCardHeight(n + 1) - classCardHeight(n) >= Math.floor(CLASS_ROWS.pitch), true);
    }
  });

  test("a row always holds its card plus slack, and plain cards keep the minimum row", () => {
    assert.strictEqual(codeRowHeight(0), CODE_CARD.minRowHeight);
    assert.strictEqual(CODE_CARD.classWidth, 260, ".cgNode max-width");
    for (let n = 1; n < 40; n++) {assert.ok(codeRowHeight(n) >= classCardHeight(n) + CODE_CARD.rowSlack);}
  });
});
