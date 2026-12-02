import * as assert from "assert";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import { controlSpan, groupAnchor, labelWorldScale } from "../shared/edgeAnchors";
import { canvasLayoutBoxes, computeCanvasLayout, layoutChildrenByFlow, CANVAS_LAYOUT, PLAIN_CARD_HEIGHT } from "../shared/canvasLayout";
import { containmentProblems } from "../shared/layoutTransition";
import { classCardHeight, CODE_CARD } from "../shared/graphSizeSpec";
import { easeOutCubic, frameAlpha, insideBox, lerpBox, planNodes, type TreeBox } from "../shared/transitionMath";

const at = (line: number) => ({ start: { line, character: 0 }, end: { line, character: 1 } });
const node = (id: string, kind: GraphNode["kind"], file: string, line = 1, extra: Partial<GraphNode> = {}): GraphNode =>
  ({ id, kind, name: id, file, range: at(line), ...extra });
const edge = (id: string, kind: GraphEdge["kind"], source: string, target: string): GraphEdge => ({ id, kind, source, target });

suite("P17-F.1 semantic edge anchors", () => {
  const group = { x: 100, y: 200, w: 900, h: 700 };
  const header = { x: 18, y: 14, w: 300, h: 56 }; // left-aligned file header (P17-C)
  const box = (pos: "left" | "right" | "top" | "bottom", x: number, y: number) => ({ x, y, pos });

  test("a file's top-level code starts at its file header, never across the file name", () => {
    const control = groupAnchor(group, header, "out-module", box("bottom", 550, 228))!;
    assert.deepStrictEqual(control, { x: 100 + 18 + 300, y: 200 + 14 + 28, pos: "right" }, "right of the header box, at its middle");
    const flow = groupAnchor(group, header, "out-module-dataflow", null)!;
    assert.deepStrictEqual(flow, { x: 100 + 18 + 150, y: 200 + 14 + 56, pos: "bottom" }, "just below the header");
    for (const p of [control, flow]) {
      const insideText = p.x > group.x + header.x && p.x < group.x + header.x + header.w && p.y > group.y + header.y && p.y < group.y + header.y + header.h;
      assert.ok(!insideText, "not inside the header box");
    }
  });

  test("a file or folder group's own relations meet its side border at the header row", () => {
    const outC = groupAnchor(group, header, "out-control", box("right", 1000, 550))!;
    assert.deepStrictEqual(outC, { x: 1000, y: 200 + 14 + 28, pos: "right" });
    const inC = groupAnchor(group, header, "in-control", box("left", 100, 550))!;
    assert.deepStrictEqual(inC, { x: 100, y: 242, pos: "left" });
    // Dataflow keeps the measured top/bottom points; without a header the measured point is used as is.
    assert.deepStrictEqual(groupAnchor(group, header, "in-dataflow", box("top", 550, 200)), { x: 550, y: 200, pos: "top" });
    assert.deepStrictEqual(groupAnchor(group, null, "out-control", box("right", 1000, 550)), { x: 1000, y: 550, pos: "right" });
  });

  test("a class card's own relations meet its header; a plain card uses its full height", () => {
    const tall = classCardHeight(16);
    assert.strictEqual(controlSpan({ h: tall, members: 16 }, 84), 84, "class: the header area");
    assert.strictEqual(controlSpan({ h: 84, members: 0 }, 84), 84, "function card: its own height");
    assert.ok(controlSpan({ h: tall, members: 16 }, 84) / 2 < CANVAS_LAYOUT.headerH, "the class anchor lies above its first member row");
  });
});

suite("P17-F.1 edge badges scale like nodes", () => {
  test("world-space labels: on screen they scale with the zoom exactly like a node", () => {
    const nodeW = 260, badgeW = 64;
    for (const zoom of [0.25, 0.5, 0.75, 1]) {
      const badgeScreen = badgeW * labelWorldScale(zoom, false) * zoom;
      const nodeScreen = nodeW * zoom;
      assert.ok(Math.abs(badgeScreen / nodeScreen - badgeW / nodeW) < 1e-12, `zoom ${zoom}: same ratio as at 100 %`);
    }
    // The old policy (screen-size floor) made a badge 4x larger relative to nodes at 25 %.
    assert.strictEqual((badgeW * labelWorldScale(0.25, true) * 0.25) / (nodeW * 0.25) / (badgeW / nodeW), 4);
  });
});

suite("P17-F.1 group containment", () => {
  // One file whose symbols call each other (the flow layout), with a tall class card: the case that overflowed.
  const F = "/w/src/context.ts";
  const members = Array.from({ length: 16 }, (_, i) => node(`C.m${i}`, "method", F, 10 + i, { parentId: "C" }));
  const graph: GraphPayload = {
    nodes: [node("file:ctx", "file", F), node("f1", "function", F, 1), node("C", "class", F, 5), ...members, node("f2", "function", F, 40)],
    edges: [edge("e1", "calls", "f1", "C"), edge("e2", "calls", "C", "f2"), edge("e3", "calls", "f1", "f2")],
  };

  test("cards laid out by the flow layout stay inside their file group (tall class card)", () => {
    const layout = computeCanvasLayout(graph, new Set(), new Set(), "/w");
    const boxes = canvasLayoutBoxes(graph, layout);
    assert.deepStrictEqual(containmentProblems(boxes), []);
    const c = boxes.get("C")!, g = boxes.get("file:ctx")!;
    assert.ok(c.y + c.h <= g.y + g.h, `class bottom ${c.y + c.h} within group bottom ${g.y + g.h}`);
  });

  test("the old fixed 210 x 72 centring overflowed (regression guard)", () => {
    const children = graph.nodes.filter((n) => n.kind !== "file" && !n.parentId);
    const rowH = classCardHeight(16) + CODE_CARD.rowSlack;
    const opts = { pad: 28, headerH: 96, colW: CODE_CARD.columnWidth, rowH };
    const old = layoutChildrenByFlow(children, graph, opts); // without sizes: the old behaviour
    const fixed = layoutChildrenByFlow(children, graph, { ...opts, sizeOf: (n) => (n.id === "C" ? { w: 260, h: classCardHeight(16) } : { w: 260, h: PLAIN_CARD_HEIGHT }) });
    const bottom = (r: typeof old) => r.positions.get("C")!.y + classCardHeight(16);
    assert.ok(bottom(old) > old.height, "old: the class card ran out of the group");
    assert.ok(bottom(fixed) <= fixed.height, "fixed: inside");
  });

  test("nested folders contain their files and files their cards in every state", () => {
    const g2: GraphPayload = { nodes: [...graph.nodes, node("file:x", "file", "/w/src/util/x.ts"), node("fx", "function", "/w/src/util/x.ts")], edges: graph.edges };
    for (const [files, folders] of [[[], []], [[F], []], [[], ["/w/src/util"]], [[F], ["/w/src"]]] as Array<[string[], string[]]>) {
      const b = canvasLayoutBoxes(g2, computeCanvasLayout(g2, new Set(files), new Set(folders), "/w"));
      assert.deepStrictEqual(containmentProblems(b), [], JSON.stringify([files, folders]));
    }
  });
});

suite("P17-F.1 in-between frames", () => {
  test("a growing group never shows a new child outside its current box", () => {
    const displayed = new Map<string, TreeBox>([["G", { x: 0, y: 0, w: 320, h: 176, alpha: 1, parent: null }]]);
    const target = new Map<string, TreeBox>([
      ["G", { x: 0, y: 0, w: 1200, h: 900, alpha: 1, parent: null }],
      ["a", { x: 40, y: 130, w: 260, h: 96, alpha: 1, parent: "G" }],
      ["b", { x: 900, y: 700, w: 260, h: 96, alpha: 1, parent: "G" }],
    ]);
    const plans = planNodes(displayed, target);
    const g = plans.find((p) => p.id === "G")!;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, k = easeOutCubic(t);
      const gb = lerpBox(g.from, g.to, k);
      for (const id of ["a", "b"]) {
        const p = plans.find((x) => x.id === id)!;
        const b = lerpBox(p.from, p.to, k);
        const alpha = frameAlpha(p, t, k, b, gb);
        if (alpha > 0) {assert.ok(insideBox(b, gb), `t=${t}: ${id} visible outside its group`);}
      }
    }
    // At the end everything is shown.
    const last = plans.find((x) => x.id === "b")!;
    assert.strictEqual(frameAlpha(last, 1, 1, last.to, g.to), 1);
  });

  test("a shrinking group: leaving children are gone before they would stick out", () => {
    const displayed = new Map<string, TreeBox>([
      ["G", { x: 0, y: 0, w: 1200, h: 900, alpha: 1, parent: null }],
      ["a", { x: 900, y: 700, w: 260, h: 96, alpha: 1, parent: "G" }],
    ]);
    const target = new Map<string, TreeBox>([["G", { x: 0, y: 0, w: 320, h: 176, alpha: 1, parent: null }]]);
    const plans = planNodes(displayed, target);
    const g = plans.find((p) => p.id === "G")!, a = plans.find((p) => p.id === "a")!;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, k = easeOutCubic(t);
      const gb = lerpBox(g.from, g.to, k), b = lerpBox(a.from, a.to, k);
      if (frameAlpha(a, t, k, b, gb) > 0) {assert.ok(insideBox(b, gb), `t=${t}`);}
    }
  });

  test("rapid retargets: each new plan starts where the last frame was and ends exactly on the newest target", () => {
    let displayed = new Map<string, TreeBox>([["n", { x: 0, y: 0, w: 100, h: 50, alpha: 1, parent: null }]]);
    const targets = [400, -300, 1200, 50].map((x) => new Map<string, TreeBox>([["n", { x, y: 0, w: 100, h: 50, alpha: 1, parent: null }]]));
    for (const target of targets) {
      const p = planNodes(displayed, target)[0];
      const mid = lerpBox(p.from, p.to, easeOutCubic(0.3)); // interrupted at 30 %
      assert.strictEqual(p.from.x, displayed.get("n")!.x, "starts from the displayed position");
      displayed = new Map([["n", { ...mid, parent: null }]]);
    }
    const final = planNodes(displayed, targets.at(-1)!)[0];
    assert.strictEqual(lerpBox(final.from, final.to, 1).x, 50);
  });
});
