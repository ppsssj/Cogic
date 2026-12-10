import * as assert from "assert";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import { canvasLayoutBoxes, computeCanvasLayout } from "../shared/canvasLayout";
import {
  boundingBox,
  buildTransition,
  cardCrossings,
  chooseAnchor,
  compensateViewport,
  containmentProblems,
  groupBodyStale,
  createLayoutRevisions,
  findOverlaps,
  layoutSignature,
  screenOf,
  type LayoutBox,
} from "../shared/layoutTransition";
import { checkEdgePartition, levelGroupState, projectEdges } from "../shared/semanticProjection";
import { computeFocusScope, focusOnly } from "../shared/edgeFocus";

const R = "/w";
const at = (line: number) => ({ start: { line, character: 0 }, end: { line, character: 1 } });
const node = (id: string, kind: GraphNode["kind"], file: string, line = 1, extra: Partial<GraphNode> = {}): GraphNode =>
  ({ id, kind, name: id, file, range: at(line), ...extra });
const edge = (id: string, kind: GraphEdge["kind"], source: string, target: string): GraphEdge => ({ id, kind, source, target });

// /w/main.ts (root file), /w/src/a.ts, /w/src/b.ts (class K), /w/src/util/c.ts, /w/src/util/deep/e.ts, /w/lib/d.ts
const M = `${R}/main.ts`, A = `${R}/src/a.ts`, B = `${R}/src/b.ts`, C = `${R}/src/util/c.ts`, E = `${R}/src/util/deep/e.ts`, D = `${R}/lib/d.ts`;
const files = [M, A, B, C, E, D];
const graph: GraphPayload = {
  nodes: [
    ...files.map((f) => node(`file:${f}`, "file", f)),
    node("main", "function", M),
    node("fa1", "function", A, 1), node("fa2", "function", A, 5), node("fa3", "function", A, 9),
    node("K", "class", B), ...Array.from({ length: 6 }, (_, i) => node(`K.m${i}`, "method", B, 2 + i, { parentId: "K" })),
    node("fc", "function", C), node("fe", "function", E), node("fd", "function", D), node("fd2", "function", D, 4),
  ],
  edges: [
    edge("e1", "calls", "main", "fa1"), edge("e2", "calls", "fa1", "fa2"), edge("e3", "calls", "fa2", "K.m1"),
    edge("e4", "references", "fc", "fd"), edge("e5", "calls", "fe", "fc"), edge("e6", "dataflow", "fa3", "fd2"),
  ],
};
const none = { files: new Set<string>(), folders: new Set<string>() };
const boxesFor = (collapsedFiles: Iterable<string>, collapsedFolders: Iterable<string>, g = graph) =>
  canvasLayoutBoxes(g, computeCanvasLayout(g, new Set(collapsedFiles), new Set(collapsedFolders), R));
const level = (l: "folder" | "file" | "symbol", user = none) => {
  const s = levelGroupState(l, files, user, none, R);
  return boxesFor(s.files, s.folders);
};
const sound = (b: Map<string, LayoutBox>, name: string) => {
  assert.deepStrictEqual(findOverlaps(b), [], `${name}: no overlap between independent boxes`);
  assert.deepStrictEqual(containmentProblems(b), [], `${name}: every child inside its group`);
};

suite("P17-E canonical layout", () => {
  test("the same state always gives the same layout", () => {
    const a = boxesFor([A], [`${R}/lib`]);
    const b = boxesFor([A], [`${R}/lib`]);
    assert.strictEqual(layoutSignature(a), layoutSignature(b));
    const shuffled: GraphPayload = { nodes: [...graph.nodes].reverse(), edges: [...graph.edges].reverse() };
    assert.strictEqual(layoutSignature(boxesFor([A], [`${R}/lib`], shuffled)), layoutSignature(a), "independent of input order");
  });

  test("File and Folder levels reclaim the space of hidden symbols", () => {
    const sym = boundingBox(level("symbol")), file = boundingBox(level("file")), folder = boundingBox(level("folder"));
    assert.ok(file.area < sym.area, `file ${file.area} < symbol ${sym.area}`);
    assert.ok(folder.area <= file.area, `folder ${folder.area} <= file ${file.area}`);
    for (const [n, b] of [["symbol", level("symbol")], ["file", level("file")], ["folder", level("folder")]] as const) {sound(b, n);}
  });

  test("expanding and collapsing a group: room is made and reclaimed, nested boundaries hold, nothing overlaps", () => {
    const open = boxesFor([], []);
    const closed = boxesFor([A], []);
    sound(open, "open");
    sound(closed, "a.ts collapsed");
    assert.ok(open.get("file:" + A)!.h > closed.get("file:" + A)!.h, "collapsed a.ts is smaller");
    assert.ok(open.get(`folder:${R}/src`)!.w * open.get(`folder:${R}/src`)!.h >= closed.get(`folder:${R}/src`)!.w * closed.get(`folder:${R}/src`)!.h, "its folder gives the space back");
    const nested = boxesFor([], [`${R}/src/util/deep`]);
    sound(nested, "nested folder collapsed");
    assert.strictEqual(nested.get("fe"), undefined, "e.ts hidden in the collapsed nested folder");
  });

  test("a change moves only what follows it; what comes before keeps its exact position", () => {
    const open = boxesFor([], []);
    const closed = boxesFor([B], []); // b.ts comes after a.ts in src
    const aOpen = open.get("file:" + A)!, aClosed = closed.get("file:" + A)!;
    assert.deepStrictEqual([aClosed.x, aClosed.y], [aOpen.x, aOpen.y], "a.ts (before b.ts) did not move");
    for (const id of ["fa1", "fa2", "fa3"]) {assert.deepStrictEqual(closed.get(id), open.get(id), `${id} unchanged`);}
    const t = buildTransition(1, open, closed, null);
    assert.ok(t.moved.length < t.persisting.length, `moved ${t.moved.length} of ${t.persisting.length}`);
    assert.ok(t.exiting.includes("K"), "the class card leaves with its collapsed file");
  });

  test("relative order is kept: siblings stay in the same order in every state", () => {
    const order = (b: Map<string, LayoutBox>, parent: string) => [...b.values()].filter((x) => x.parent === parent).sort((p, q) => p.y - q.y || p.x - q.x).map((x) => x.id);
    const src = `folder:${R}/src`;
    const before = order(boxesFor([], []), src);
    for (const state of [[[A], []], [[B], []], [[A, B], []], [[], [`${R}/src/util`]]] as const) {
      const after = order(boxesFor(state[0], state[1]), src).filter((id) => before.includes(id));
      assert.deepStrictEqual(after, before.filter((id) => after.includes(id)), `order in ${JSON.stringify(state)}`);
    }
  });

  test("no drift: any sequence of changes back to a state restores its exact layout", () => {
    const start = layoutSignature(boxesFor([C], []));
    const steps: Array<[string[], string[]]> = [[[C, A], []], [[A], [`${R}/lib`]], [[], [`${R}/src`]], [[C, B, D], [`${R}/src/util/deep`]], [[C], []]];
    let last = "";
    for (let round = 0; round < 5; round++) {for (const [f, d] of steps) {last = layoutSignature(boxesFor(f, d));}}
    assert.strictEqual(last, start);
    for (let i = 0; i < 10; i++) {level("folder"); level("file");}
    assert.strictEqual(layoutSignature(level("symbol")), layoutSignature(boxesFor([], [])), "Symbol after level round trips");
  });

  test("manual collapse survives every level; the layout never changes graph data or relations", () => {
    const user = { files: new Set([A]), folders: new Set([`${R}/lib`]) };
    const copy = JSON.stringify(graph);
    for (const l of ["folder", "file", "symbol"] as const) {
      const s = levelGroupState(l, files, user, none, R);
      assert.ok(s.files.has(A) && s.folders.has(`${R}/lib`), `${l}: user collapse kept`);
      const b = boxesFor(s.files, s.folders);
      assert.strictEqual(b.get("fa1"), undefined, `${l}: a.ts stays collapsed`);
      sound(b, l);
      assert.deepStrictEqual(checkEdgePartition(graph, projectEdges(graph, new Set(s.files), new Set(s.folders), R)), [], `${l}: partition`);
    }
    assert.strictEqual(JSON.stringify(graph), copy, "graph unchanged");
  });

  test("a focus change has no input into the layout", () => {
    const before = layoutSignature(boxesFor([], []));
    computeFocusScope(graph, focusOnly("fa1"), R);
    assert.strictEqual(layoutSignature(boxesFor([], [])), before);
  });
});

suite("P17-E anchor and transition contract", () => {
  const prev = boxesFor([], []);
  const next = boxesFor([A], []);
  const vp = { x: 120, y: -40, zoom: 0.8 };

  test("anchor priority: toggled group, then selection representative, then the viewport centre", () => {
    const pane = { w: 1000, h: 700 };
    assert.strictEqual(chooseAnchor(prev, next, { toggled: "file:" + A, selection: { previousId: "fd", nextId: "fd" }, viewport: vp, pane })?.reason, "toggle");
    assert.strictEqual(chooseAnchor(prev, next, { toggled: "gone", selection: { previousId: "fa1", nextId: "file:" + A }, viewport: vp, pane })?.reason, "selection", "hidden selection: its representative");
    const v = chooseAnchor(prev, next, { viewport: vp, pane });
    assert.strictEqual(v?.reason, "viewport");
    assert.ok(next.has(v!.nextId) && prev.has(v!.previousId));
    assert.strictEqual(chooseAnchor(prev, next, {}), null);
  });

  test("the camera keeps the anchor's screen position (zoom unchanged, nodes not moved)", () => {
    for (const anchor of [
      chooseAnchor(prev, next, { toggled: `folder:${R}/src` })!,
      chooseAnchor(prev, next, { selection: { previousId: "fa2", nextId: "file:" + A } })!,
    ]) {
      const after = compensateViewport(vp, anchor);
      const before = screenOf(vp, anchor.previous), now = screenOf(after, anchor.next);
      assert.ok(Math.hypot(before.x - now.x, before.y - now.y) < 1e-9, "same screen point");
      assert.strictEqual(after.zoom, vp.zoom);
    }
  });

  test("transition: entering, persisting, exiting, previous and target boxes", () => {
    const t = buildTransition(7, prev, next, null);
    assert.strictEqual(t.revision, 7);
    assert.ok(t.exiting.includes("fa1") && t.exiting.includes("fa3"), "a.ts cards exit");
    assert.deepStrictEqual(t.entering, [], "nothing new appears");
    for (const id of t.persisting) {assert.ok(t.previous[id] && t.next[id]);}
    const back = buildTransition(8, next, prev, null);
    assert.deepStrictEqual(back.entering, t.exiting, "reverse change: the same elements enter");
  });

  test("an older layout result never overrides a newer one", () => {
    const r = createLayoutRevisions();
    const first = r.begin();
    const second = r.begin();
    assert.ok(!r.isCurrent(first) && r.isCurrent(second));
  });

  test("card crossings: through an unrelated card counts; its own ends and group areas do not", () => {
    const cards = [{ id: "a", x: 0, y: 0, w: 100, h: 50 }, { id: "b", x: 300, y: 0, w: 100, h: 50 }, { id: "c", x: 150, y: 0, w: 100, h: 50 }];
    const line = (y: number) => Array.from({ length: 21 }, (_, i) => ({ x: 50 + i * 15, y }));
    assert.deepStrictEqual(cardCrossings([{ id: "e", source: "a", target: "b", points: line(25) }], cards), [{ edge: "e", card: "c" }]);
    assert.deepStrictEqual(cardCrossings([{ id: "e", source: "a", target: "b", points: line(80) }], cards), []);
  });
});

suite("P23-C.2 group body size sync", () => {
  test("a height-only change makes the drawn body stale, so it is repainted without a key change", () => {
    assert.strictEqual(groupBodyStale({ w: 300, h: 160 }, { w: 300, h: 160 }), false);
    assert.strictEqual(groupBodyStale({ w: 300, h: 160 }, { w: 300, h: 290 }), true);
    assert.strictEqual(groupBodyStale({ w: 300, h: 160 }, { w: 300, h: 160.4 }), false);
  });
  test("a width change, and a body that was never drawn, are stale too", () => {
    assert.strictEqual(groupBodyStale({ w: 300, h: 160 }, { w: 420, h: 160 }), true);
    assert.strictEqual(groupBodyStale(undefined, { w: 300, h: 160 }), true);
  });
});
