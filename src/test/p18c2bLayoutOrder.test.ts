import * as assert from "assert";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import { canvasLayoutBoxes, computeCanvasLayout, type LayoutOrders, type LayoutProfile } from "../shared/canvasLayout";
import { containmentProblems, findOverlaps } from "../shared/layoutTransition";
import { measureGeometry } from "../shared/geometryMetrics";
import { drawnRoutes, guardGeometry, layoutObstacles } from "../shared/layoutQuality";
import { ORDER_BUDGET, boxesFor, computeRelationOrders, gateFailures, levelState, parseLayoutOrderMode, toLayoutOrdersReply } from "../shared/relationOrder";

const at = (line: number) => ({ start: { line, character: 0 }, end: { line, character: 1 } });
const node = (id: string, kind: GraphNode["kind"], file: string, line = 1, extra: Partial<GraphNode> = {}): GraphNode => ({ id, kind, name: id, file, range: at(line), ...extra });
const edge = (id: string, kind: GraphEdge["kind"], source: string, target: string): GraphEdge => ({ id, kind, source, target });
const R = "/w";
const P: LayoutProfile = { aspect: 1.6, revision: 1 };

/** Folders, files with classes and members, cross-file and member relations in an order the path order ignores. */
function fixture(): GraphPayload {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  for (const dir of ["a", "b", "c"]) {
    for (let k = 0; k < 3; k++) {
      const file = `${R}/src/${dir}/m${k}.ts`;
      nodes.push(node(`file:${dir}${k}`, "file", file));
      nodes.push(node(`C_${dir}${k}`, "class", file, 1));
      for (let m = 0; m < 3; m++) {nodes.push(node(`C_${dir}${k}.m${m}`, "method", file, 2 + m, { parentId: `C_${dir}${k}` }));}
      for (let i = 0; i < 3; i++) {nodes.push(node(`fn_${dir}${k}_${i}`, "function", file, 20 + i));}
    }
  }
  let n = 0;
  const rel = (kind: GraphEdge["kind"], s: string, t: string) => edges.push(edge(`r${n++}`, kind, s, t));
  // a(0) ↔ c(2), b(1) ↔ a(2): cross-folder relations the alphabetical order separates
  rel("calls", "C_a0.m0", "fn_c2_0"); rel("calls", "C_a0.m1", "fn_c2_1"); rel("dataflow", "fn_c2_2", "C_a0.m2");
  rel("calls", "fn_b1_0", "C_a2.m0"); rel("constructs", "fn_b1_1", "C_a2");
  // inside a file: the last function calls the class's members (member-aware card order)
  rel("calls", "fn_b0_2", "C_b0.m0"); rel("calls", "fn_b0_2", "C_b0.m1"); rel("calls", "fn_b0_0", "fn_b0_2");
  rel("references", "C_c0", "C_b2");
  return { nodes, edges };
}
const graph = fixture();
const none = new Set<string>();
const sameBoxes = (a: ReturnType<typeof canvasLayoutBoxes>, b: ReturnType<typeof canvasLayoutBoxes>) => {
  assert.strictEqual(a.size, b.size);
  for (const [id, x] of a) {assert.deepStrictEqual(b.get(id), x, id);}
};

suite("P18-C2B guarded relation order", () => {
  test("no orders, null, empty orders or no profile: coordinates identical to the product layout", () => {
    const base = canvasLayoutBoxes(graph, computeCanvasLayout(graph, none, none, R, P));
    sameBoxes(base, canvasLayoutBoxes(graph, computeCanvasLayout(graph, none, none, R, P, null)));
    sameBoxes(base, canvasLayoutBoxes(graph, computeCanvasLayout(graph, none, none, R, P, { version: 1, cards: {}, folderItems: {}, tops: null })));
    const orders = computeRelationOrders({ graph, root: R, profile: P, mode: "guarded", ignoreBudget: true }).candidates!.c5lite;
    const fixedWidth = canvasLayoutBoxes(graph, computeCanvasLayout(graph, none, none, R, null));
    sameBoxes(fixedWidth, canvasLayoutBoxes(graph, computeCanvasLayout(graph, none, none, R, null, orders)));
  });

  test("deterministic: the same input gives the same orders and decision", () => {
    const a = computeRelationOrders({ graph, root: R, profile: P, mode: "guarded" });
    const b = computeRelationOrders({ graph, root: R, profile: P, mode: "guarded" });
    assert.deepStrictEqual(toLayoutOrdersReply(a), toLayoutOrdersReply(b));
    assert.deepStrictEqual(a.candidates, b.candidates);
  });

  test("orders keep every node, the hierarchy, sizes and member rows; no overlap, no containment problem", () => {
    const r = computeRelationOrders({ graph, root: R, profile: P, mode: "guarded", ignoreBudget: true });
    for (const o of [r.candidates!.c5lite, r.candidates!.cards]) {
      for (const level of ["symbol", "file", "folder"] as const) {
        const st = levelState(graph, level, R);
        const base = boxesFor(graph, st, R, P);
        const ordered = canvasLayoutBoxes(graph, computeCanvasLayout(graph, st.files, st.folders, R, P, o));
        assert.deepStrictEqual([...ordered.keys()].sort(), [...base.keys()].sort(), level);
        for (const [id, b] of ordered) {
          const b0 = base.get(id)!;
          assert.strictEqual(b.parent, b0.parent, `${id} parent`);
          assert.strictEqual(b.kind, b0.kind);
          if (b.kind === "code") {assert.deepStrictEqual([b.w, b.h], [b0.w, b0.h], `${id} size`);}
        }
        assert.deepStrictEqual(findOverlaps(ordered), [], level);
        assert.deepStrictEqual(containmentProblems(ordered), [], level);
        const rel = (bx: typeof base) => drawnRoutes(graph, bx, st.files, st.folders, R).flatMap((x) => x.members).sort();
        assert.deepStrictEqual(rel(ordered), rel(base), `${level}: relation set unchanged`);
      }
    }
    // member rows are not reordered: they are drawn in graph order inside their card (no hook reaches them)
    const layout = computeCanvasLayout(graph, none, none, R, P, r.candidates!.c5lite);
    assert.deepStrictEqual(layout.childItemsByParentId.get("C_a0")!.map((n) => n.id), ["C_a0.m0", "C_a0.m1", "C_a0.m2"]);
  });

  test("stored orders: unknown items keep the product order after the known ones; missing ids are skipped", () => {
    const orders: LayoutOrders = { version: 1, cards: { [`${R}/src/b/m0.ts`]: [["fn_b0_2", "gone"], ["C_b0"]] }, folderItems: { [`${R}/src/b`]: [`file:${R}/src/b/m2.ts`] }, tops: null };
    const layout = computeCanvasLayout(graph, none, none, R, P, orders);
    const g = layout.groupByFile.get(`${R}/src/b/m0.ts`)!;
    const pos = (id: string) => g.positions.get(id)!;
    assert.ok(pos("fn_b0_2").x < pos("C_b0").x, "first stored column");
    assert.strictEqual(pos("fn_b0_0").x, pos("C_b0").x, "new cards appended to the last column");
    assert.ok(pos("fn_b0_0").y < pos("fn_b0_1").y, "appended in source order");
    assert.strictEqual(g.positions.size, 4, "no card dropped or invented");
    const f = layout.folders.get(`${R}/src/b`)!;
    const x = (file: string) => f.localFilePositions.get(file)!;
    assert.deepStrictEqual(x(`${R}/src/b/m2.ts`), { x: 34, y: 122 }, "the stored item first");
  });

  test("guardGeometry equals measureGeometry (crossings, through-node edges, bends, length)", () => {
    for (const level of ["symbol", "file"] as const) {
      const st = levelState(graph, level, R);
      const b = boxesFor(graph, st, R, P);
      const edges = drawnRoutes(graph, b, st.files, st.folders, R).map((r) => ({ id: r.id, cmds: r.cmds, ends: [r.source, r.target] }));
      const obs = layoutObstacles(b, graph);
      const m = measureGeometry(edges, obs), g = guardGeometry(edges, obs);
      assert.deepStrictEqual([g.crossings, g.throughEdges, g.bends, g.totalLength], [m.crossings, m.intersectingEdges, m.bends, m.totalLength], level);
    }
  });

  test("global guard: a decision is never worse than the original in crossings or through-node edges on any level", () => {
    const r = computeRelationOrders({ graph, root: R, profile: P, mode: "guarded", exhaustive: true });
    if (r.decision !== "original") {
      for (const level of ["symbol", "file", "folder"] as const) {
        const q = r.quality[level]!;
        const chosen = q[r.decision === "c5lite" ? "c5lite" : "cards"]!;
        assert.ok(chosen.crossings <= q.c0.crossings && chosen.throughEdges <= q.c0.throughEdges, level);
      }
    }
    assert.strictEqual(r.orders === null, r.decision === "original");
  });

  test("G1 adds bends ≤ 1.25 × C0 + 10 and area ≤ 1.15 × C0; G0 does not", () => {
    const c0 = { edges: 1, crossings: 10, throughEdges: 2, bends: 20, totalLength: 1, bboxArea: 100, aspect: 1, relationIds: ["a"] };
    const q = { ...c0, bends: 36, bboxArea: 116 };
    assert.deepStrictEqual(gateFailures("symbol", "c5lite", q, c0, "G0"), []);
    assert.deepStrictEqual(gateFailures("symbol", "c5lite", q, c0, "G1").map((f) => f.gate), ["bends", "area"]);
    assert.deepStrictEqual(gateFailures("symbol", "c5lite", { ...q, relationIds: ["b"] }, c0, "G0").map((f) => f.gate), ["relations"]);
  });

  test("budget, mode and profile are checked before any work", () => {
    const big: GraphPayload = { nodes: graph.nodes, edges: Array.from({ length: ORDER_BUDGET.maxRelations + 1 }, (_, i) => edge(`x${i}`, "calls", "fn_a0_0", "fn_c2_0")) };
    const r = computeRelationOrders({ graph: big, root: R, profile: P, mode: "guarded" });
    assert.deepStrictEqual([r.decision, r.reason, r.orders, Object.keys(r.timings).length], ["original", "budget", null, 0]);
    assert.strictEqual(computeRelationOrders({ graph, root: R, profile: P, mode: "original" }).reason, "mode-original");
    assert.strictEqual(computeRelationOrders({ graph, root: R, profile: null, mode: "guarded" }).reason, "no-profile");
    assert.deepStrictEqual(["original", "cards", "guarded", "original", "original"], [undefined, "cards", "guarded", "other", true].map(parseLayoutOrderMode));
  });

  test("inherited orders (root / depth change): no new search, the guard still decides", () => {
    const first = computeRelationOrders({ graph, root: R, profile: P, mode: "guarded", ignoreBudget: true });
    const r = computeRelationOrders({ graph, root: R, profile: P, mode: "guarded", inherit: first.candidates!.c5lite, now: () => 0 });
    assert.strictEqual(r.timings.groupOrder, undefined, "no search");
    assert.ok(r.reason === "accepted" || r.reason === "fallback");
  });
});
