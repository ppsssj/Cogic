import * as assert from "assert";
import { bezierCommands } from "../shared/edgeRoute";
import { CrossingGrid, ObstacleIndex, affectedRoutes, analyzeRoute, cornerMetrics, evaluateRoutes, nudgeChannels, nudgeSelected, refineRoute, routeBatch, selectAndNudgeSteps, selectRoutes, simplifyRoute, HYBRID, type RouteObstacle, type RouteEnds } from "../shared/obstacleRoute";
import { flatten } from "../shared/pathGeometry";
import { segmentsCross } from "../shared/geometryMetrics";
import { ROUTING_CONFIG, RouteRefiner, parseEdgeRoutingMode, routeObstaclesOf } from "../shared/routeRefiner";
import type { LayoutBox } from "../shared/layoutTransition";
import type { Cmd } from "../shared/pathGeometry";

const card = (id: string, x: number, y: number, w = 200, h = 100): RouteObstacle => ({ id, owner: id, kind: "card", box: { x, y, w, h } });
/** source card A on the left, target card C on the right, unrelated card B in between on the straight line */
const scene = () => [card("A", 0, 0), card("B", 400, -20, 200, 140), card("C", 800, 0)];
const edge = (id = "e1"): RouteEnds => ({ id, source: "A", target: "C", cmds: bezierCommands(204, 50, "right", 796, 50, "left").cmds });
const ends_ = (cmds: readonly Cmd[]) => [cmds[0].p.slice(0, 2), cmds[cmds.length - 1].p.slice(-2)];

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
    assert.deepStrictEqual(ends_(a.cmds), ends_(edge().cmds));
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

  test("refiner: canonical first, one swap after the idle batch; candidates carried across states by corridor signature", () => {
    const box = (id: string, x: number, y: number, w = 200, h = 100): [string, LayoutBox] => [id, { id, parent: null, x, y, w, h, kind: "code" }];
    const boxes = new Map([box("A", 0, 0), box("B", 400, -20, 200, 140), box("C", 800, 0)]);
    const r = new RouteRefiner(boxes, new Map(), ROUTING_CONFIG.hybrid);
    const e = edge();
    const before = r.route("e1", "k", () => e.cmds, "A", "C");
    assert.strictEqual(before.method, "pending");
    assert.deepStrictEqual(before.cmds, e.cmds, "first usable view: canonical");
    assert.ok(r.drain(1e9), "one batch, one change");
    const after = r.route("e1", "k", () => e.cmds, "A", "C");
    assert.notDeepStrictEqual(after.cmds, e.cmds);
    assert.strictEqual(r.drain(1e9), false, "settled: no further change");
    const same = r.next(new Map(boxes), new Map());
    assert.strictEqual(same.stats.kept, 1);
    const gone = r.next(new Map([box("A", 0, 0), box("C", 800, 0)]), new Map());
    assert.strictEqual(gone.stats.kept, 0, "the obstacle in the corridor left: recompute");
    gone.route("e1", "k", () => e.cmds, "A", "C");
    gone.drain(1e9);
    assert.deepStrictEqual(gone.route("e1", "k", () => e.cmds, "A", "C").cmds, e.cmds, "the canonical route comes back");
  });

  test("refiner: a drawn subset (Edge Focus) after the swap changes no route and starts no batch", () => {
    const box = (id: string, x: number, y: number, w = 200, h = 100): [string, LayoutBox] => [id, { id, parent: null, x, y, w, h, kind: "code" }];
    const r = new RouteRefiner(new Map([box("A", 0, 0), box("B", 400, -20, 200, 140), box("C", 800, 0)]), new Map(), ROUTING_CONFIG.refined);
    const e1 = edge("e1"), e2: RouteEnds = { ...edge("e2"), cmds: bezierCommands(204, 60, "right", 796, 60, "left").cmds };
    for (const e of [e1, e2]) {r.route(e.id, e.id, () => e.cmds, "A", "C");}
    r.drain(1e9);
    const full = r.route("e1", "e1", () => e1.cmds, "A", "C").cmds;
    // only e1 drawn now (focus): same result, nothing pending
    assert.deepStrictEqual(r.route("e1", "e1", () => e1.cmds, "A", "C").cmds, full);
    assert.strictEqual(r.pending, 0);
    assert.strictEqual(r.drain(1e9), false);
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
      assert.deepStrictEqual(ends_(cmds), ends_(e.cmds));
      assert.ok(analyzeRoute({ ...e, cmds }, index).hits.length <= r.find((x) => x.e.id === e.id)!.r.after.length);
    }
    assert.deepStrictEqual(["canonical", "hybrid", "refined", "canonical"], [undefined, "hybrid", "refined", "x"].map(parseEdgeRoutingMode));
  });

  test("C3A2 simplification keeps anchors and stubs and never adds hits; corner metrics count direction changes", () => {
    const index = new ObstacleIndex(scene());
    const zig: Cmd[] = [{ c: "M", p: [204, 50] }, { c: "L", p: [260, 50] }, { c: "L", p: [260, -60] }, { c: "L", p: [300, -60] }, { c: "L", p: [300, -70] }, { c: "L", p: [700, -70] }, { c: "L", p: [700, 50] }, { c: "L", p: [796, 50] }];
    const pts = flatten(zig, 1000);
    const s = simplifyRoute(pts, edge(), index);
    assert.deepStrictEqual([s[0], s[s.length - 1]], [pts[0], pts[pts.length - 1]]);
    assert.ok(s.length <= pts.length);
    assert.ok(analyzeRoute({ ...edge(), cmds: s.map((p, i) => ({ c: i ? "L" : "M", p: [p.x, p.y] }) as Cmd) }, index).hits.length <= analyzeRoute({ ...edge(), cmds: zig }, index).hits.length);
    assert.strictEqual(cornerMetrics([{ c: "M", p: [0, 0] }, { c: "L", p: [10, 0] }, { c: "L", p: [10, 10] }]).directional, 1);
  });

  test("C3A2 crossing guard: deterministic; G1 never adds crossings against the other chosen routes", () => {
    const index = new ObstacleIndex(scene());
    const ends: RouteEnds[] = [edge("e1"), { id: "x", source: "B", target: "B", sameCard: false, cmds: [{ c: "M", p: [500, -200] }, { c: "L", p: [500, 300] }] }];
    const items = ends.map((e) => ({ e, r: refineRoute(e, index) }));
    const a = selectRoutes(items, "G2"), b = selectRoutes(items, "G2");
    assert.deepStrictEqual([...a.chosen], [...b.chosen]);
    const g1 = selectRoutes(items, "G1");
    const grid = new CrossingGrid();
    for (const [id, cmds] of g1.chosen) {grid.set(id, flatten(cmds, 8));}
    for (const d of g1.decisions) {if (d.accepted) {assert.ok(d.deltaCross <= 0);}}
    assert.ok(routeBatch(ends, index, { policy: HYBRID, guard: "G1", nudge: true }).final.size === 2);
  });

  test("C3A2 validated nudging: anchors kept; a nudge that would add hits, crossings or corners is not applied", () => {
    const index = new ObstacleIndex(scene());
    const ends = [edge("e1"), { ...edge("e2"), cmds: bezierCommands(204, 60, "right", 796, 60, "left").cmds }];
    const items = ends.map((e) => ({ e, r: refineRoute(e, index) }));
    const sel = selectRoutes(items, "G0");
    const n = nudgeSelected(items, sel.chosen, index);
    for (const e of ends) {assert.deepStrictEqual(ends_(n.final.get(e.id)!), ends_(e.cmds));}
    for (const o of n.outcomes) {if (o.applied) {assert.ok(analyzeRoute({ ...ends.find((x) => x.id === o.id)!, cmds: n.final.get(o.id)! }, index).hits.length <= items.find((x) => x.e.id === o.id)!.r.after.length);}}
  });

  test("C3B resumable batch: stepping one unit at a time gives exactly the synchronous result; refiner swaps once", () => {
    const index = new ObstacleIndex(scene());
    const ends: RouteEnds[] = [edge("e1"), { ...edge("e2"), cmds: bezierCommands(204, 60, "right", 796, 60, "left").cmds }, { ...edge("e3"), cmds: bezierCommands(204, 40, "right", 796, 70, "left").cmds }];
    const cfg = { policy: { ...HYBRID, simplify: true }, guard: "G2" as const, nudge: true };
    const sync = routeBatch(ends, index, cfg);
    const out = { decisions: [] as typeof sync.decisions, outcomes: [] as typeof sync.outcomes, final: new Map<string, Cmd[]>() };
    const g = selectAndNudgeSteps(sync.items, index, cfg, out);
    let steps = 0;
    while (!g.next().done) {steps++;}
    assert.ok(steps > 3, "work is split into steps");
    assert.deepStrictEqual([...out.final], [...sync.final]);
    assert.deepStrictEqual(out.decisions, sync.decisions);
    assert.deepStrictEqual(out.outcomes, sync.outcomes);
    const box = (id: string, x: number, y: number, w = 200, h = 100): [string, LayoutBox] => [id, { id, parent: null, x, y, w, h, kind: "code" }];
    let t = 0;
    const r = new RouteRefiner(new Map([box("A", 0, 0), box("B", 400, -20, 200, 140), box("C", 800, 0)]), new Map(), ROUTING_CONFIG.refined, () => t++);
    for (const e of ends) {r.route(e.id, e.id, () => e.cmds, "A", "C");}
    let swaps = 0;
    for (let i = 0; i < 500 && r.pending; i++) {if (r.drain(3)) {swaps++;}}
    assert.strictEqual(swaps, 1, "one swap");
    assert.ok(r.stats.batchSlices > 1, "the batch ran over several slices");
  });

  test("C3B §13: header obstacle sits where .cgDesign draws it (inside, top-left); a collapsed group is one box", () => {
    const o = routeObstaclesOf(new Map<string, LayoutBox>([["F", { id: "F", parent: null, x: 100, y: 200, w: 400, h: 300, kind: "folderGroup" }], ["K", { id: "K", parent: "F", x: 140, y: 330, w: 200, h: 100, kind: "code" }], ["G", { id: "G", parent: null, x: 700, y: 200, w: 360, h: 174, kind: "folderGroup" }]]), new Map());
    const h = o.find((x) => x.id === "header:F")!.box;
    // live (P18-C3B probe): drawn header at x + 15, y + 13, 47 px high, content width ≤ min(90 %, 520)
    assert.ok(h.x <= 115 && h.y <= 213 && h.y + h.h >= 260 && h.x + h.w >= 100 + 15 + 0.9 * 400 - 15 && h.y >= 200, JSON.stringify(h));
    assert.deepStrictEqual(o.find((x) => x.id === "G")!.box, { x: 700, y: 200, w: 360, h: 174 });
  });

  test("C3C crossing grid: packed, versioned, stamped grid counts exactly what a brute-force pair test counts", () => {
    let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const route = () => { const pts = [{ x: rnd() * 3000, y: rnd() * 2000 }]; for (let k = 0; k < 6; k++) {pts.push(k % 2 ? { x: pts[pts.length - 1].x, y: rnd() * 2000 } : { x: rnd() * 3000, y: pts[pts.length - 1].y });} if (rnd() < 0.3) {pts.push({ x: rnd() * 3000, y: rnd() * 2000 });} return pts; };
    const lines = new Map<string, Array<{ x: number; y: number }>>();
    const grid = new CrossingGrid();
    for (let i = 0; i < 60; i++) { const id = `r${i}`; const l = route(); lines.set(id, l); grid.set(id, l); }
    // replace and remove some (versioned entries must be ignored)
    for (let i = 0; i < 15; i++) { const id = `r${i * 3}`; const l = route(); lines.set(id, l); grid.set(id, l); }
    for (const id of ["r1", "r4"]) { lines.delete(id); grid.remove(id); }
    const brute = (pts: Array<{ x: number; y: number }>, self: string) => { let n = 0; for (const [id, q] of lines) { if (id === self) {continue;} let hit = false; for (let a = 1; a < pts.length && !hit; a++) {for (let b = 1; b < q.length && !hit; b++) {if (segmentsCross(pts[a - 1], pts[a], q[b - 1], q[b])) {hit = true;}}} if (hit) {n++;} } return n; };
    for (const [id, pts] of lines) {assert.strictEqual(grid.crossed(pts, id), brute(pts, id), id);}
    const probe = route();
    assert.strictEqual(grid.crossed(probe, "none"), brute(probe, "none"));
  });

  test("C3C header width: a reported drawn width narrows the header obstacle, never below the drawn header", () => {
    const boxes = new Map<string, LayoutBox>([["F", { id: "F", parent: null, x: 100, y: 200, w: 900, h: 300, kind: "folderGroup" }]]);
    const wide = routeObstaclesOf(boxes, new Map()).find((x) => x.id === "header:F")!.box;
    const tight = routeObstaclesOf(boxes, new Map(), () => 140).find((x) => x.id === "header:F")!.box;
    assert.ok(wide.w >= 520 && tight.w >= 140 && tight.w < 160, JSON.stringify({ wide, tight }));
    assert.strictEqual(tight.x, wide.x);
  });

  test("C3C R4-A spread: deterministic per edge id, obstacle-free, independent of the other edges of the state", () => {
    const index = new ObstacleIndex(scene());
    const pol = { ...HYBRID, simplify: true, spread: 4 };
    const a = refineRoute(edge("e1"), index, pol), b = refineRoute(edge("e1"), index, pol);
    assert.deepStrictEqual(a.cmds, b.cmds);
    assert.strictEqual(a.after.filter((h) => !h.own).length, 0);
    // the result is a function of the edge and the obstacles only (no channel state): same inside a batch of others
    const batch = routeBatch([edge("e1"), { ...edge("e2"), cmds: bezierCommands(204, 60, "right", 796, 60, "left").cmds }], index, { policy: pol, guard: "G0", nudge: false });
    assert.deepStrictEqual(batch.final.get("e1"), a.cmds);
  });

  test("C3C R4-C border: a run riding an unrelated card's border moves outside it; nothing else changes", () => {
    const obs: RouteObstacle[] = [
      { id: "A", owner: "A", kind: "card", box: { x: 0, y: 0, w: 100, h: 60 } },
      { id: "C", owner: "C", kind: "card", box: { x: 0, y: 400, w: 100, h: 60 } },
      { id: "K", owner: "K", kind: "card", box: { x: 300, y: 100, w: 200, h: 200 } },
    ];
    const index = new ObstacleIndex(obs);
    const cmds = [{ c: "M", p: [100, 30] }, { c: "L", p: [303, 30] }, { c: "L", p: [303, 430] }, { c: "L", p: [100, 430] }] as Cmd[];
    const e: RouteEnds = { id: "b1", cmds, source: "A", target: "C", sameCard: false };
    const off = routeBatch([e], index, { policy: { detour: false, search: false }, guard: "G0", nudge: false });
    assert.deepStrictEqual(off.final.get("b1"), cmds);
    const on = routeBatch([e], index, { policy: { detour: false, search: false }, guard: "G0", nudge: false, border: true });
    const moved = on.final.get("b1")!;
    assert.strictEqual(analyzeRoute({ ...e, cmds: moved }, index).hits.filter((h) => !h.own).length, 0);
    assert.deepStrictEqual(moved[1].p, [288, 30]);
    assert.deepStrictEqual(on.border.map((o) => o.applied), [true]);
  });
});
