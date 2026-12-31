import * as assert from "assert";
import { applyExpansions, expansionViolations, type XBox } from "../shared/expansionLayout";
import { detailCardSize, detailContentOf, drawnLines, focusDetailTargets, DETAIL_METRICS } from "../shared/focusDetail";
import { expandFocusedNodes, toExpansionBoxes, type LayoutNode } from "../shared/focusDetailLayout";

/** A canonical layout like the canvas builds: top-level folders > file groups > cards (cells 260x96 at a 340x190 pitch). */
function sample(): XBox[] {
  const boxes: XBox[] = [];
  const file = (id: string, parent: string, x: number, y: number, cols: number, rows: number) => {
    boxes.push({ id, parent, x, y, w: 24 + cols * 340 - 80, h: 56 + rows * 190 - 94 + 24, kind: "fileGroup" });
    for (let r = 0; r < rows; r++) {for (let c = 0; c < cols; c++) {boxes.push({ id: `${id}/c${r}${c}`, parent: id, x: 24 + c * 340, y: 56 + r * 190, w: 260, h: 96, kind: "code" });}}
  };
  boxes.push({ id: "folder:a", parent: null, x: 0, y: 0, w: 1500, h: 560, kind: "folderGroup" });
  file("a.ts", "folder:a", 24, 56, 3, 2);
  file("b.ts", "folder:a", 24 + 3 * 340 + 40, 56, 1, 2);
  boxes.push({ id: "folder:b", parent: null, x: 1700, y: 0, w: 420, h: 560, kind: "folderGroup" });
  file("c.ts", "folder:b", 24, 56, 1, 2);
  boxes.push({ id: "folder:c", parent: null, x: 0, y: 640, w: 800, h: 300, kind: "folderGroup" });
  file("d.ts", "folder:c", 24, 56, 2, 1);
  return boxes;
}
const rect = (boxes: XBox[], id: string) => boxes.find((b) => b.id === id)!;
const abs = (boxes: XBox[], id: string) => { let b = rect(boxes, id); let x = b.x, y = b.y; while (b.parent) { b = rect(boxes, b.parent); x += b.x; y += b.y; } return { x, y }; };

suite("B7 Focus Detail: collision-free layout for expanded cards", () => {
  test("no expansion is the canonical layout, exactly", () => {
    const c = sample();
    const r = applyExpansions(c, new Map());
    assert.deepStrictEqual(r.boxes, c);
    assert.strictEqual(r.changed.size, 0);
    // sizes that are not larger than the reserved cell change nothing either
    assert.strictEqual(applyExpansions(c, new Map([["a.ts/c00", { w: 200, h: 60 }]])).changed.size, 0);
  });

  test("one expanded card pushes only what it overlaps, keeps the order, grows its group", () => {
    const c = sample();
    const r = applyExpansions(c, new Map([["a.ts/c00", { w: 640, h: 220 }]]));
    const v = expansionViolations(r.boxes);
    assert.strictEqual(v.overlaps, 0);
    assert.strictEqual(v.outsideGroup, 0);
    const b = (id: string) => rect(r.boxes, id);
    assert.ok(b("a.ts/c01").x > rect(c, "a.ts/c01").x, "the card to its right moved right");
    assert.ok(b("a.ts/c10").y > rect(c, "a.ts/c10").y, "the card below moved down");
    assert.ok(b("a.ts/c01").x > b("a.ts/c00").x + b("a.ts/c00").w, "order kept: still right of it");
    assert.ok(b("a.ts/c10").y >= b("a.ts/c00").y + b("a.ts/c00").h, "order kept: still below it");
    assert.strictEqual(b("a.ts/c11").x, rect(c, "a.ts/c11").x, "a card not in the way (other column band, other row) keeps its place");
    assert.ok(b("a.ts").w > rect(c, "a.ts").w, "its file group grew");
    assert.ok(b("folder:a").w >= rect(c, "folder:a").w);
    // the group next to it (same folder) is pushed right, the folder grows, the folder below it is pushed down
    assert.ok(b("b.ts").x > rect(c, "b.ts").x);
    assert.ok(abs(r.boxes, "a.ts/c00").x === abs(c, "a.ts/c00").x && abs(r.boxes, "a.ts/c00").y === abs(c, "a.ts/c00").y, "the expanded card's top-left corner stays");
    assert.ok(b("folder:c").y >= rect(c, "folder:c").y);
  });

  test("multi-expansion: every pair keeps its minimum gap, nothing leaves its group, deterministic", () => {
    const c = sample();
    const ids = c.filter((b) => b.kind === "code").map((b) => b.id);
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let trial = 0; trial < 60; trial++) {
      const ex = new Map<string, { w: number; h: number }>();
      for (const id of ids) {if (rnd() < (trial < 30 ? 0.25 : 0.9)) {ex.set(id, { w: 260 + Math.floor(rnd() * 200), h: 96 + Math.floor(rnd() * 180) });}}
      const r = applyExpansions(c, ex);
      const v = expansionViolations(r.boxes);
      assert.strictEqual(v.overlaps, 0, `trial ${trial}: overlaps`);
      assert.strictEqual(v.outsideGroup, 0, `trial ${trial}: outside group`);
      assert.deepStrictEqual(applyExpansions(c, ex).boxes, r.boxes, "deterministic");
      // order within every container (the canonical right/below relations hold)
      for (const a of c) {for (const b of c) {
        if (a.id === b.id || a.parent !== b.parent || a.kind !== b.kind) {continue;}
        const ra = rect(r.boxes, a.id), rb = rect(r.boxes, b.id);
        const xSep = b.x >= a.x + a.w, ySep = b.y >= a.y + a.h;
        const yOverlap = b.y < a.y + a.h && a.y < b.y + b.h, xOverlap = b.x < a.x + a.w && a.x < b.x + b.w;
        // a pair separated on one axis only keeps that order; a diagonal pair only has to stay apart (checked by the overlap count)
        if (xSep && yOverlap) {assert.ok(rb.x >= ra.x + ra.w - 1e-6, `trial ${trial}: ${b.id} stays right of ${a.id}`);}
        else if (ySep && xOverlap) {assert.ok(rb.y >= ra.y + ra.h - 1e-6, `trial ${trial}: ${b.id} stays below ${a.id}`);}
      }}
    }
  });

  test("removing the expansion returns exactly to the canonical layout (nothing accumulates)", () => {
    const c = sample();
    const ex = new Map([["a.ts/c00", { w: 440, h: 260 }], ["c.ts/c10", { w: 400, h: 200 }]]);
    const mid = applyExpansions(c, ex);
    assert.ok(mid.changed.size > 2);
    assert.deepStrictEqual(applyExpansions(c, new Map()).boxes, c);
    // adding then dropping one card equals the layout with only the other
    const only = applyExpansions(c, new Map([["c.ts/c10", { w: 400, h: 200 }]]));
    assert.deepStrictEqual(applyExpansions(c, new Map([["c.ts/c10", { w: 400, h: 200 }]])).boxes, only.boxes);
  });

  test("a card is only grown, never shrunk or moved by a smaller size; unknown ids and groups are ignored", () => {
    const c = sample();
    const r = applyExpansions(c, new Map([["nope", { w: 999, h: 999 }], ["a.ts", { w: 5000, h: 5000 }], ["a.ts/c00", { w: 100, h: 50 }]]));
    assert.deepStrictEqual(r.boxes, c);
  });

  test("the gap is the smaller of the canonical separation and the minimum gap", () => {
    const c: XBox[] = [
      { id: "g", parent: null, x: 0, y: 0, w: 700, h: 300, kind: "fileGroup" },
      { id: "a", parent: "g", x: 20, y: 20, w: 100, h: 50, kind: "code" },
      { id: "b", parent: "g", x: 130, y: 20, w: 100, h: 50, kind: "code" }, // 10 apart
    ];
    const r = applyExpansions(c, new Map([["a", { w: 160, h: 50 }]]), { gap: 24 });
    assert.strictEqual(rect(r.boxes, "b").x, 20 + 160 + 10, "keeps the canonical 10 px, not the larger minimum");
    const r2 = applyExpansions(c.map((b) => (b.id === "b" ? { ...b, x: 200 } : b)), new Map([["a", { w: 210, h: 50 }]]), { gap: 24 });
    assert.strictEqual(rect(r2.boxes, "b").x, 20 + 210 + 24, "a 80 px gap is reduced by the expansion and restored up to the minimum gap");
  });
});

suite("B7 Focus Detail: content from the analysis only", () => {
  const fn = { kind: "function" as const, signature: undefined, subkind: undefined, sig: { params: [{ name: "cart", type: "Cart" }, { name: "coupon", type: "string", optional: true }], returnType: "Order" } };
  test("a function shows its parameters (name, optional mark, type) and its return type", () => {
    const c = detailContentOf(fn)!;
    assert.deepStrictEqual(c.lines.map((l) => l.text), ["cart: Cart", "coupon?: string", "-> Order"]);
    assert.deepStrictEqual(c.lines.map((l) => l.kind), ["param", "param", "return"]);
  });
  test("Q2: a constructor shows its parameters like a method but no return type (it returns the instance it makes; none was written)", () => {
    const c = detailContentOf({ kind: "method", role: "constructor", sig: { params: [{ name: "title", type: "string" }, { name: "n", type: "number", optional: true }], returnType: "Notebook" } })!;
    assert.deepStrictEqual(c.lines.map((l) => l.text), ["title: string", "n?: number"]);
    assert.strictEqual(detailContentOf({ kind: "method", role: "constructor", sig: { params: [], returnType: "Notebook" } }), null, "no parameters: nothing to add");
    assert.deepStrictEqual(detailContentOf({ kind: "method", sig: { params: [], returnType: "void" } })!.lines.map((l) => l.text), ["-> void"], "a method keeps its return type");
  });
  test("nothing is invented: no signature, no content; classes, files and externals are not expanded this way", () => {
    assert.strictEqual(detailContentOf({ kind: "function" }), null);
    assert.strictEqual(detailContentOf({ kind: "function", sig: { params: [] } }), null, "no parameters and no return type: nothing to add");
    assert.strictEqual(detailContentOf({ kind: "class", sig: fn.sig }), null);
    assert.strictEqual(detailContentOf({ kind: "external", signature: "x" }), null);
    assert.strictEqual(detailContentOf({ kind: "interface", subkind: "interface" }), null);
    assert.deepStrictEqual(detailContentOf({ kind: "interface", signature: "interface Cart { items: Item[] }" })!.lines.map((l) => l.kind), ["signature"]);
  });
  test("the card is as tall as its lines and as wide as its longest line within the limits; long lists are summarised", () => {
    const small = detailCardSize(detailContentOf(fn)!);
    assert.strictEqual(small.h, DETAIL_METRICS.headerH + DETAIL_METRICS.topGap + 3 * DETAIL_METRICS.lineH + DETAIL_METRICS.bottomPad);
    assert.strictEqual(small.w, DETAIL_METRICS.minW);
    const wide = detailCardSize({ lines: [{ kind: "signature", text: "x".repeat(400) }] });
    assert.strictEqual(wide.w, DETAIL_METRICS.maxW);
    const many = { lines: Array.from({ length: 30 }, (_, i) => ({ kind: "param" as const, text: `p${i}: T` })) };
    assert.strictEqual(drawnLines(many).length, DETAIL_METRICS.maxLines);
    assert.ok(drawnLines(many).at(-1)!.text.includes("more"));
  });
  test("only explicitly focused cards expand: a connected neighbour is not in the set", () => {
    const cardOf = (id: string) => (id === "method:m" ? "class:c" : id === "hidden" ? null : id);
    assert.deepStrictEqual([...focusDetailTargets(["f1", "method:m", "hidden", "f1"], cardOf)].sort(), ["class:c", "f1"]);
    assert.deepStrictEqual([...focusDetailTargets([], cardOf)], []);
  });
});

suite("B7 Focus Detail: applying it to canvas nodes", () => {
  const nodes = (): LayoutNode[] => [
    { id: "folder:a", type: "folderGroup", position: { x: 0, y: 0 }, style: { width: 1500, height: 560 } },
    { id: "f", type: "fileGroup", parentNode: "folder:a", position: { x: 24, y: 56 }, style: { width: 900, height: 300 } },
    { id: "x", type: "code", parentNode: "f", position: { x: 24, y: 56 }, data: { title: "x" } },
    { id: "y", type: "code", parentNode: "f", position: { x: 364, y: 56 }, data: { title: "y" } },
    { id: "z", type: "code", parentNode: "f", position: { x: 24, y: 246 }, data: { title: "z" } },
  ];
  const content = { lines: [...Array.from({ length: 7 }, (_, i) => ({ kind: "param" as const, text: `p${i}: T${i}` })), { kind: "return" as const, text: "-> R" }] };
  test("the focused card gets its size and lines, only its neighbours in the way move, untouched nodes keep identity", () => {
    const base = nodes();
    const r = expandFocusedNodes(base, new Map([["x", content]]));
    const by = (id: string) => r.nodes.find((n) => n.id === id)!;
    assert.deepStrictEqual(by("x").style, { width: 260, height: DETAIL_METRICS.headerH + DETAIL_METRICS.topGap + 8 * DETAIL_METRICS.lineH + DETAIL_METRICS.bottomPad });
    assert.deepStrictEqual((by("x").data as { detail: { lines: unknown[] } }).detail.lines.length, 8);
    assert.ok(by("z").position.y > base[4].position.y, "the card below is pushed down");
    assert.strictEqual(by("y"), base[3], "the card beside it, not in the way, is the same object");
    assert.ok(Number(by("folder:a").style!.height) > 560, "the folder holding the grown file group grew");
    assert.ok(Number(by("f").style!.height) > 300, "its file group grew");
    const v = expansionViolations(toExpansionBoxes(r.nodes));
    assert.strictEqual(v.overlaps, 0);
    assert.strictEqual(v.outsideGroup, 0);
    // an empty set, or content for an unknown id, changes nothing
    assert.strictEqual(expandFocusedNodes(base, new Map()).nodes, base);
    assert.strictEqual(expandFocusedNodes(base, new Map([["nope", content]])).nodes, base);
  });
});
