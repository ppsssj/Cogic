import * as assert from "assert";
import { bezierCommands } from "../shared/edgeRoute";
import { CENTER_LABEL_MAX_SCALE, CENTER_LABEL_PAD, centerLabelBox, centerLabelProtected, centerLabelScale, centerLabelTextBlock } from "../shared/centerLabel";
import { ObstacleIndex, analyzeRoute, refineRoute, type RouteEnds } from "../shared/obstacleRoute";
import type { LayoutBox } from "../shared/layoutTransition";
import { ROUTING_CONFIG, RouteRefiner, routeObstaclesOf } from "../shared/routeRefiner";

const M = { titleW: 120, countW: 150, lineT: 28, lineC: 18 };
const group = (id: string, x: number, y: number, w: number, h: number, kind: LayoutBox["kind"] = "fileGroup"): [string, LayoutBox] => [id, { id, parent: null, x, y, w, h, kind }];
const code = (id: string, x: number, y: number, w = 200, h = 100): [string, LayoutBox] => [id, { id, parent: null, x, y, w, h, kind: "code" }];

suite("B7 D2 centred group label: protected region for routes and labels", () => {
  test("the label block is centred, capped, and its protected region is the text at the largest scale plus a pad, inside the group", () => {
    const b = centerLabelBox(800, 600);
    assert.deepStrictEqual([b.x + b.w / 2, b.y + b.h / 2], [400, 300]);
    assert.ok(b.w <= 900 && b.h <= 220);
    const p = centerLabelProtected(800, 600, M);
    const s = centerLabelScale(b, M, CENTER_LABEL_MAX_SCALE);
    assert.ok(s > 1 && s <= CENTER_LABEL_MAX_SCALE);
    const t = centerLabelTextBlock(b, M, s);
    assert.ok(Math.abs(p.x - (t.x - CENTER_LABEL_PAD)) < 1e-9 && Math.abs(p.w - (t.w + 2 * CENTER_LABEL_PAD)) < 1e-9);
    assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= 800 && p.y + p.h <= 600, "inside the group");
    // a larger scale never gives a smaller region: the protected region does not depend on the zoom
    assert.ok(p.w >= centerLabelTextBlock(b, M, 1).w);
  });

  test("a small group holds a smaller block: the scale is limited by its box, the region stays inside it", () => {
    const p = centerLabelProtected(160, 90, M);
    assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= 160 && p.y + p.h <= 90);
  });

  test("obstacles: a group with a centred label is ONE small obstacle (no whole-box group, no top-left header); other groups keep theirs", () => {
    const boxes = new Map([group("G", 100, 100, 800, 600), group("H", 1200, 100, 400, 300), code("C", 0, 0)]);
    const labels = new Map([["G", centerLabelProtected(800, 600, M)]]);
    const o = routeObstaclesOf(boxes, new Map(), undefined, labels);
    const ofG = o.filter((x) => x.owner === "G");
    assert.deepStrictEqual(ofG.map((x) => x.kind), ["label"]);
    assert.ok(ofG[0].box.w < 800 && ofG[0].box.h < 600, "not the whole group");
    assert.deepStrictEqual(o.filter((x) => x.owner === "H").map((x) => x.kind).sort(), ["group", "header"], "a group without a centred label is as before");
    assert.strictEqual(o.filter((x) => x.owner === "C").length, 1);
    const only = routeObstaclesOf(boxes, new Map(), undefined, labels, true);
    assert.deepStrictEqual(only.map((x) => x.kind), ["label"], "labels-only mode: nothing else is an obstacle");
  });

  test("a canonical route across a centred label is led around its protected region; a route that does not touch it stays as it is", () => {
    const boxes = new Map([group("G", 400, 0, 800, 400), code("A", 0, 150), code("Z", 1500, 150)]);
    const labels = new Map([["G", centerLabelProtected(800, 400, M)]]);
    const index = new ObstacleIndex(routeObstaclesOf(boxes, new Map(), undefined, labels, true));
    const across: RouteEnds = { id: "e1", source: "A", target: "Z", cmds: bezierCommands(204, 200, "right", 1496, 200, "left").cmds };
    assert.ok(analyzeRoute(across, index).hits.some((h) => !h.own && h.kind === "label"), "the canonical route crosses the label");
    const r = refineRoute(across, index, ROUTING_CONFIG.labels.policy);
    assert.notStrictEqual(r.method, "fallback");
    assert.strictEqual(r.after.length, 0, "no hit left");
    assert.deepStrictEqual([r.cmds[0].p.slice(0, 2), r.cmds[r.cmds.length - 1].p.slice(-2)], [[204, 200], [1496, 200]], "the same two ends (the same relation, the same arrow)");
    const clear: RouteEnds = { id: "e2", source: "A", target: "Z", cmds: bezierCommands(204, 40, "right", 1496, 40, "left").cmds };
    const r2 = refineRoute(clear, index, ROUTING_CONFIG.labels.policy);
    assert.strictEqual(r2.method, "reuse");
    assert.deepStrictEqual(r2.cmds, clear.cmds, "a route that does not touch the label is not changed");
  });

  test("a relation between two groups, leaving one at its right border and entering the other at its left, crosses a label at each end and one between: it is led around all of them", () => {
    const m = { titleW: 40, countW: 30, lineT: 28, lineC: 18 };
    const boxes = new Map([group("G", 400, 0, 155, 96), group("I", 700, 0, 90, 96)]);
    const labels = new Map([["G", centerLabelProtected(155, 96, m)], ["I", centerLabelProtected(90, 96, m)]]);
    const index = new ObstacleIndex(routeObstaclesOf(boxes, new Map(), undefined, labels, true));
    const e: RouteEnds = { id: "e", source: "I", target: "G", cmds: bezierCommands(790, 48, "right", 400, 48, "left").cmds };
    const before = analyzeRoute(e, index);
    assert.ok(before.hits.length >= 2, "own labels at both ends are crossed");
    const r = refineRoute(e, index, ROUTING_CONFIG.labels.policy);
    assert.strictEqual(r.method, "detour");
    assert.strictEqual(r.after.length, 0);
    assert.deepStrictEqual([r.cmds[0].p.slice(0, 2), r.cmds[r.cmds.length - 1].p.slice(-2)], [[790, 48], [400, 48]], "ends and direction kept");
  });

  test("the labels mode in a refiner: canonical first, then one swap with the detour; the label region of a group that is open again is gone", () => {
    const boxes = new Map([group("G", 400, 0, 800, 400), code("A", 0, 150), code("Z", 1500, 150)]);
    const labels = new Map([["G", centerLabelProtected(800, 400, M)]]);
    const e = bezierCommands(204, 200, "right", 1496, 200, "left").cmds;
    const r = new RouteRefiner(boxes, new Map(), ROUTING_CONFIG.labels, () => 0, undefined, undefined, labels);
    assert.strictEqual(r.route("e", "k", () => e, "A", "Z").method, "pending");
    assert.ok(r.drain(1e9));
    assert.notDeepStrictEqual(r.route("e", "k", () => e, "A", "Z").cmds, e);
    const open = r.next(boxes, new Map(), ROUTING_CONFIG.labels, undefined, new Map());
    open.route("e", "k", () => e, "A", "Z");
    open.drain(1e9);
    assert.deepStrictEqual(open.route("e", "k", () => e, "A", "Z").cmds, e, "no label region: the canonical route comes back");
  });
});
