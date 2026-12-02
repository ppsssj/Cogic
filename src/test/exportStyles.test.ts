import * as assert from "assert";
import { referencedCustomProperties, selectExportStyleProperties } from "../shared/exportStyles";

suite("P17-G.2b export style properties", () => {
  const computed = ["color", "background-color", "--vscode-editor-background", "--vscode-foreground", "stroke", "--canvasBg", "font-size", "--cg-ov-ring"];

  test("standard properties are all kept, in the computed style's order", () => {
    const s = selectExportStyleProperties(computed, []);
    assert.deepStrictEqual(s.properties, ["color", "background-color", "stroke", "font-size"]);
    assert.strictEqual(s.standard, 4);
    assert.strictEqual(s.customDropped, 4);
    assert.deepStrictEqual(s.customKept, []);
  });

  test("a custom property referenced verbatim (attribute, style attribute, <style> text) is kept", () => {
    const s = selectExportStyleProperties(computed, ['stroke: var(--vscode-foreground)', '<path stroke="var( --cg-ov-ring , #fff)">', ".a{fill:var(--canvasBg)}"]);
    assert.deepStrictEqual(s.customKept, ["--vscode-foreground", "--canvasBg", "--cg-ov-ring"]);
    assert.ok(s.properties.includes("--vscode-foreground") && s.properties.includes("--canvasBg") && s.properties.includes("--cg-ov-ring"));
    assert.ok(!s.properties.includes("--vscode-editor-background"));
    assert.strictEqual(s.customDropped, 1);
  });

  test("a referenced variable the root does not list is still kept; duplicates are listed once", () => {
    const s = selectExportStyleProperties(["color", "color", "--a"], ["fill: var(--defined-lower)"]);
    assert.deepStrictEqual(s.properties, ["color", "--defined-lower"]);
    assert.deepStrictEqual(s.customKept, ["--defined-lower"]);
  });

  test("references are found only in var() calls", () => {
    assert.deepStrictEqual([...referencedCustomProperties(["--not-a-ref", "x var(--b) y var(--c,var(--d))", ""])], ["--b", "--c", "--d"]);
  });
});
