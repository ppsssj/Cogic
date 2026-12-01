import * as assert from "assert";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import { canvasLayoutBoxes, chooseRowWidth, computeCanvasLayout, layoutProfileFor, type LayoutProfile } from "../shared/canvasLayout";
import { boundingBox, buildTransition, containmentProblems, findOverlaps, layoutSignature, type LayoutBox } from "../shared/layoutTransition";
import { levelGroupState } from "../shared/semanticProjection";

const at = (line: number) => ({ start: { line, character: 0 }, end: { line, character: 1 } });
const node = (id: string, kind: GraphNode["kind"], file: string, line = 1, extra: Partial<GraphNode> = {}): GraphNode =>
  ({ id, kind, name: id, file, range: at(line), ...extra });
const edge = (id: string, kind: GraphEdge["kind"], source: string, target: string): GraphEdge => ({ id, kind, source, target });
const R = "/w";

/** A workspace with many folders and files, a large class file, a file with internal calls, nested folders. */
function fixture(): GraphPayload {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  for (let f = 0; f < 9; f++) {
    for (let k = 0; k < 4; k++) {
      const file = `${R}/src/f${f}/m${k}.ts`;
      nodes.push(node(`file:${f}.${k}`, "file", file));
      for (let i = 0; i < 3; i++) {nodes.push(node(`fn${f}.${k}.${i}`, "function", file, i * 5));}
    }
  }
  const big = `${R}/src/context.ts`;
  nodes.push(node("file:ctx", "file", big), node("Ctx", "class", big, 1));
  for (let i = 0; i < 24; i++) {nodes.push(node(`Ctx.m${i}`, "method", big, 2 + i, { parentId: "Ctx" }));}
  for (let i = 0; i < 10; i++) {nodes.push(node(`ctxfn${i}`, "function", big, 60 + i));}
  // internal calls: a hub calling many functions in the same depth level
  const flow = `${R}/src/flow.ts`;
  nodes.push(node("file:flow", "file", flow), node("hub", "function", flow, 1));
  for (let i = 0; i < 14; i++) {
    nodes.push(node(`leaf${i}`, "function", flow, 10 + i));
    edges.push(edge(`c${i}`, "calls", "hub", `leaf${i}`));
  }
  const deep = `${R}/src/a/b/c/deep.ts`;
  nodes.push(node("file:deep", "file", deep), node("deepfn", "function", deep));
  return { nodes, edges };
}
const graph = fixture();
const none = new Set<string>();
const boxes = (profile: LayoutProfile | null, files: ReadonlySet<string> = none, folders: ReadonlySet<string> = none, g = graph) =>
  canvasLayoutBoxes(g, computeCanvasLayout(g, files, folders, R, profile));
const P = (aspect: number): LayoutProfile => ({ aspect, revision: 1 });
const sound = (b: Map<string, LayoutBox>, name: string) => {
  assert.deepStrictEqual(findOverlaps(b), [], `${name}: no overlap`);
  assert.deepStrictEqual(containmentProblems(b), [], `${name}: containment`);
};
const aspectOf = (b: Map<string, LayoutBox>) => { const bb = boundingBox(b); return bb.w / bb.h; };

suite("P17-G.1b adaptive layout", () => {
  test("a profile only exists for a usable canvas size; tall, balanced and wide canvases", () => {
    assert.strictEqual(layoutProfileFor(0, 600), null);
    assert.strictEqual(layoutProfileFor(800, 0), null);
    assert.strictEqual(layoutProfileFor(Number.NaN, 10), null);
    assert.ok(layoutProfileFor(500, 1000)!.aspect < 1 && layoutProfileFor(1600, 600)!.aspect > 2);
  });

  test("the layout follows the canvas: tall < balanced < wide, each sound, each closer to its target than the fixed widths", () => {
    const base = aspectOf(boxes(null));
    const tall = boxes(P(0.6)), bal = boxes(P(1.4)), wide = boxes(P(2.4));
    for (const [n, b] of [["tall", tall], ["balanced", bal], ["wide", wide], ["baseline", boxes(null)]] as const) {sound(b, n);}
    assert.ok(aspectOf(tall) < aspectOf(bal) && aspectOf(bal) < aspectOf(wide), `${aspectOf(tall)} < ${aspectOf(bal)} < ${aspectOf(wide)}`);
    for (const [target, b] of [[0.6, tall], [1.4, bal], [2.4, wide]] as const) {
      const miss = Math.abs(Math.log(aspectOf(b) / target)), baseMiss = Math.abs(Math.log(base / target));
      assert.ok(miss <= baseMiss + 1e-9, `aspect ${target}: ${aspectOf(b).toFixed(2)} vs baseline ${base.toFixed(2)}`);
    }
  });

  test("rows are as tall as their own cards: a large class card no longer sets every row's height", () => {
    const base = boxes(null), adaptive = boxes(P(1.4));
    const h = (b: Map<string, LayoutBox>) => b.get("file:ctx")!.h;
    assert.ok(h(adaptive) < h(base), `context.ts height ${h(adaptive)} < ${h(base)}`);
    // Plain functions in context.ts sit in rows of their own height, not the class's.
    const fns = Array.from({ length: 10 }, (_, i) => adaptive.get(`ctxfn${i}`)!);
    const classY = adaptive.get("Ctx")!.y;
    const ys = [...new Set(fns.map((b) => b.y).filter((y) => y > classY))].sort((a, c) => a - c);
    // After the class's own row, rows of plain functions are a plain card's row tall (190 px), not the class's.
    for (let i = 1; i < ys.length; i++) {assert.ok(ys[i] - ys[i - 1] <= 190 + 1e-9, `row pitch ${ys[i] - ys[i - 1]}`);}
  });

  test("files with internal calls keep their direction; a crowded depth level is split, not stacked into one tall column", () => {
    const base = boxes(null), adaptive = boxes(P(1.4));
    for (const e of graph.edges) {assert.ok(adaptive.get(e.source)!.x < adaptive.get(e.target)!.x, `${e.id}: caller left of callee`);}
    const ratio = (b: Map<string, LayoutBox>) => b.get("file:flow")!.h / b.get("file:flow")!.w;
    assert.ok(ratio(adaptive) < ratio(base), `flow.ts less elongated (${ratio(adaptive).toFixed(2)} < ${ratio(base).toFixed(2)})`);
  });

  test("deterministic: the same state and profile give the same coordinates, independent of input order", () => {
    const a = layoutSignature(boxes(P(1.4)));
    assert.strictEqual(layoutSignature(boxes(P(1.4))), a);
    const shuffled: GraphPayload = { nodes: [...graph.nodes].reverse(), edges: [...graph.edges].reverse() };
    assert.strictEqual(layoutSignature(boxes(P(1.4), none, none, shuffled)), a);
  });

  test("a fixed profile keeps world coordinates whatever the canvas does later (Inspector, window resize)", () => {
    const profile = layoutProfileFor(1200, 800)!;
    const before = layoutSignature(boxes(profile));
    // The canvas changes size (Inspector opened, resized, moved; window resized): the profile is not recomputed.
    for (const [w, h] of [[600, 800], [1200, 400], [300, 900]]) {
      void layoutProfileFor(w, h);
      assert.strictEqual(layoutSignature(boxes(profile)), before);
    }
  });

  test("group toggles and level changes with a fixed profile: sound, no drift, nested folders contained", () => {
    const p = P(1.4);
    const start = layoutSignature(boxes(p));
    const files = graph.nodes.filter((n) => n.kind === "file").map((n) => n.file);
    for (let i = 0; i < 4; i++) {
      for (const l of ["folder", "file", "symbol"] as const) {
        const s = levelGroupState(l, files, { files: none, folders: none }, { files: none, folders: none }, R);
        sound(boxes(p, s.files, s.folders), `${l} round ${i}`);
      }
      sound(boxes(p, new Set([`${R}/src/context.ts`])), "context.ts collapsed");
      sound(boxes(p, none, new Set([`${R}/src/a/b`])), "nested folder collapsed");
    }
    assert.strictEqual(layoutSignature(boxes(p)), start);
  });

  test("opening the large file moves less than with the fixed widths", () => {
    const shift = (profile: LayoutProfile | null) => buildTransition(0, boxes(profile, new Set([`${R}/src/context.ts`])), boxes(profile), null).maxShift;
    assert.ok(shift(P(1.4)) < shift(null), `max shift ${Math.round(shift(P(1.4)))} < ${Math.round(shift(null))}`);
  });

  test("candidate row widths are deterministic and never narrower than the widest item", () => {
    const items = [{ width: 900, height: 400 }, { width: 300, height: 200 }, { width: 500, height: 700 }, { width: 400, height: 300 }];
    const w = chooseRowWidth(items, 170, 180, 1.4);
    assert.strictEqual(chooseRowWidth(items, 170, 180, 1.4), w);
    assert.ok(w >= 900);
    assert.strictEqual(chooseRowWidth([{ width: 320, height: 100 }], 170, 180, 1.4), 320);
  });
});
