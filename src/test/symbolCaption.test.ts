import * as assert from "assert";
import { splitSymbolCaption } from "../shared/symbolCaption";

suite("P17-C.1 symbol caption", () => {
  test("splits a card subtitle into kind and location", () => {
    assert.deepStrictEqual(splitSymbolCaption("function - index.ts:27"), { kind: "function", location: "index.ts:27" });
    assert.deepStrictEqual(splitSymbolCaption("method - context.ts:448"), { kind: "method", location: "context.ts:448" });
    // only the first separator splits (a location may contain one)
    assert.deepStrictEqual(splitSymbolCaption("type - a - b.ts:3"), { kind: "type", location: "a - b.ts:3" });
  });

  test("a subtitle without a kind stays whole", () => {
    assert.deepStrictEqual(splitSymbolCaption("index.ts:27"), { kind: "", location: "index.ts:27" });
    assert.deepStrictEqual(splitSymbolCaption(""), { kind: "", location: "" });
    assert.deepStrictEqual(splitSymbolCaption(" - x"), { kind: "", location: " - x" });
  });
});
