import * as assert from "assert";
import { bezierCommands } from "../shared/edgeRoute";
import { ObstacleIndex, affectedRoutes, analyzeRoute, evaluateRoutes, nudgeChannels, refineRoute, type RouteObstacle, type RouteEnds } from "../shared/obstacleRoute";
import { RouteRefiner, parseEdgeRoutingMode, routeObstaclesOf } from "../shared/routeRefiner";
import type { LayoutBox } from "../shared/layoutTransition";
import type { Cmd } from "../shared/pathGeometry";

const card = (id: string, x: number, y: number, w = 200, h = 100): RouteObstacle => ({ id, owner: id, kind: "card", box: { x, y, w, h } });
/** source card A on the left, target card C on the right, unrelated card B in between on the straight line */
const scene = () => [card("A", 0, 0), card("B", 400, -20, 200, 140), card("C", 800, 0)];
const edge = (id = "e1"): RouteEnds => ({ id, source: "A", target: "C", cmds: bezierCommands(204, 50, "right", 796, 50, "left").cmds });
const ends = (cmds: readonly Cmd[]) => [cmds[0].p.slice(0, 2), cmds[cmds.length - 1].p.slice(-2)];

suite("P18-C3A selective obstacle-aware routing", () => {
  test("a canonical route through an unrelated card is detected with its blocker", () => {
    const index = new ObstacleIndex(scene());
    const an = analyzeRoute(edge(), index);
    assert.deepStrictEqual(an.blockers, ["B"]);
    assert.ok(an.hits.every((h) => !h.own));
  });

  test("hybrid routing removes the hit, keeps both anchors, no NaN, deterministic", () => {
    const index = new ObstacleIndex(scene());
    const a = refineRoute(edge(), index), b = refineRoute(edge(), index);
    assert.notStrictEqual(a.method, "fallback");
    assert.strictEqual(a.after.length, 0);
    assert.deepStrictEqual(ends(a.cmds), ends(edge().cmds));
    assert.ok(a.cmds.every((c) => c.p.every(Number.isFinite)));
    assert.deepStrictEqual(a.cmds, b.cmds);
    // the drawn (rounded) result is re-checked: its flattened curve passes nothing
    assert.strictEqual(analyzeRoute({ ...edge(), cmds: a.cmds }, index).hits.length, 0);
  });

  test("a clear route is reused unchanged; same-card brackets are never re-routed", () => {
    const index = new ObstacleIndex([card("A", 0, 0), card("C", 800, 0)]);
    const r = refineRoute(edge(), index);
    assert.strictEqual(r.method, "reuse");
    assert.deepStrictEqual(r.cmds, edge().cmds);
    const same = refineRoute({ ...edge(), target: "A", sameCard: true }, new ObstacleIndex(scene()));
    assert.strictEqual(same.method, "samecard");
  });

  test("an end's own card is passable only on its stub: re-entering it on the interior counts as own re-entry", () => {
    const index = new ObstacleIndex(scene());
    // a route that leaves A to the right and comes back through A before going to C
    const cmds: Cmd[] = [{ c: "M", p: [204, 50] }, { c: "L", p: [260, 50] }, { c: "L", p: [260, -40] }, { c: "L", p: [100, -40] }, { c: "L", p: [100, 50] }, { c: "L", p: [100, 160] }, { c: "L", p: [796, 160] }, { c: "L", p: [796, 50] }];
    const an = analyzeRoute({ ...edge(), cmds }, index);
    assert.ok(an.hits.some((h) => h.own && h.owner === "A"));
  });

  test("spatial invalidation: only routes whose corridor meets the old or new obstacle box are affected", () => {
    const index = new ObstacleIndex(scene());
    const r1 = refineRoute(edge("e1"), index);
    const far = { id: "far", corridor: { x: 5000, y: 5000, w: 100, h: 100 } };
    assert.deepStrictEqual(affectedRoutes([r1, far], { x: 400, y: -20, w: 200, h: 140 }, { x: 3000, y: 3000, w: 10, h: 10 }), ["e1"]);
    // the index signature over the corridor changes when an obstacle there moves, appears or leaves
    const moved = new ObstacleIndex([card("A", 0, 0), card("B", 420, -20, 200, 140), card("C", 800, 0)]);
    const removed = new ObstacleIndex([card("A", 0, 0), card("C", 800, 0)]);
    assert.notStrictEqual(moved.signature(r1.corridor), r1.signature);
    assert.notStrictEqual(removed.signature(r1.corridor), r1.signature);
    assert.strictEqual(new ObstacleIndex(scene()).signature(r1.corridor), r1.signature);
  });

  test("refiner: cache per edge, kept across states when the corridor is unchanged, recomputed when an obstacle left", () => {
    const box = (id: string, x: number, y: number, w = 200, h = 100): [string, LayoutBox] => [id, { id, parent: null, x, y, w, h, kind: "code" }];
    const boxes = new Map([box("A", 0, 0), box("B", 400, -20, 200, 140), box("C", 800, 0)]);
    const r = new RouteRefiner(boxes, new Map(), { frameBudgetMs: 1e9, policy: { detour: true, search: true }, now: () => 0 });
    const e = edge();
    const first = r.route("e1", "k", () => e.cmds, "A", "C");
    assert.notDeepStrictEqual(first.cmds, e.cmds);
    assert.strictEqual(r.route("e1", "k", () => e.cmds, "A", "C").serial, first.serial, "cache hit");
    const same = r.next(new Map(boxes), new Map());
    assert.strictEqual(same.stats.kept, 1);
    const gone = r.next(new Map([box("A", 0, 0), box("C", 800, 0)]), new Map());
    assert.strictEqual(gone.stats.kept, 0, "the obstacle in the corridor left: recompute (a shorter route may come back)");
    assert.deepStrictEqual(gone.route("e1", "k", () => e.cmds, "A", "C").cmds, e.cmds);
  });

  test("refiner budget: over the frame budget the canonical route is drawn and the edge is refined later", () => {
    const box = (id: string, x: number, y: number, w = 200, h = 100): [string, LayoutBox] => [id, { id, parent: null, x, y, w, h, kind: "code" }];
    let clock = 0;
    const r = new RouteRefiner(new Map([box("A", 0, 0), box("B", 400, -20, 200, 140), box("C", 800, 0)]), new Map(), { frameBudgetMs: 0, policy: { detour: true, search: true }, now: () => clock++ });
    r.beginFrame();
    const e = edge();
    const now = r.route("e1", "k", () => e.cmds, "A", "C");
    assert.strictEqual(now.method, "pending");
    assert.deepStrictEqual(now.cmds, e.cmds);
    assert.strictEqual(r.pending, 1);
    assert.ok(r.drain(1e9));
    assert.strictEqual(r.pending, 0);
    assert.notStrictEqual(r.route("e1", "k", () => e.cmds, "A", "C").method, "pending");
  });

  test("obstacles of a box set: cards, rows (owned by their card), headers, collapsed group bodies only", () => {
    const boxes = new Map<string, LayoutBox>([
      ["F", { id: "F", parent: null, x: 0, y: 0, w: 500, h: 400, kind: "fileGroup" }],
      ["K", { id: "K", parent: "F", x: 20, y: 120, w: 340, h: 200, kind: "code" }],
      ["G", { id: "G", parent: null, x: 600, y: 0, w: 320, h: 150, kind: "fileGroup" }],
    ]);
    const o = routeObstaclesOf(boxes, new Map([["K", 2]]));
    assert.deepStrictEqual(o.map((x) => `${x.kind}:${x.id}`).sort(), ["card:K", "group:G", "header:header:F", "header:header:G", "row:row:K:0", "row:row:K:1"]);
    assert.ok(o.filter((x) => x.kind === "row").every((x) => x.owner === "K"));
  });

  test("evaluation reports hits by kind and crossing positions; nudging keeps anchors and never adds hits", () => {
    const index = new ObstacleIndex(scene());
    const q = evaluateRoutes([edge()], index);
    assert.strictEqual(q.hits.card, 1);
    const e1 = edge("e1"), e2: RouteEnds = { ...edge("e2"), cmds: bezierCommands(204, 60, "right", 796, 60, "left").cmds };
    const r = [e1, e2].map((e) => ({ e, r: refineRoute(e, index) }));
    const out = nudgeChannels(r, index);
    for (const { e } of r) {
      const cmds = out.get(e.id)!;
      assert.deepStrictEqual(ends(cmds), ends(e.cmds));
      assert.ok(analyzeRoute({ ...e, cmds }, index).hits.length <= r.find((x) => x.e.id === e.id)!.r.after.length);
    }
    assert.deepStrictEqual(["canonical", "hybrid", "canonical"], [undefined, "hybrid", "x"].map(parseEdgeRoutingMode));
  });
});
