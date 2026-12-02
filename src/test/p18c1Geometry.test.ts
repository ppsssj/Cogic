import * as assert from "assert";
import { parsePath } from "../shared/pathGeometry";
import { bezierCommands, commandsToPath, routeEdgeCommands, smoothStepCommands } from "../shared/edgeRoute";
import { measureGeometry, segmentHitsBox, segmentsCross } from "../shared/geometryMetrics";

const close = (a: number[], b: number[], eps = 1e-9) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= eps);

suite("P18-C1 canonical route: React Flow parity", () => {
  test("bezierCommands = React Flow getBezierPath (curvature 0.25), ahead and going back", () => {
    const a = bezierCommands(0, 0, "right", 100, 50, "left");
    assert.deepStrictEqual(a.cmds.map((c) => [c.c, ...c.p]), [["M", 0, 0], ["C", 50, 0, 50, 50, 100, 50]]);
    assert.deepStrictEqual([a.labelX, a.labelY], [50, 25]);
    const b = bezierCommands(100, 0, "right", 0, 0, "left");
    assert.deepStrictEqual(b.cmds[1].p, [162.5, 0, -62.5, 0, 0, 0], "a bow of curvature*25*sqrt(distance) when the target is behind");
  });

  test("smoothStepCommands = React Flow getSmoothStepPath (reference outputs of reactflow 11)", () => {
    const refs: Array<[[number, number, "left" | "right" | "top" | "bottom", number, number, "left" | "right" | "top" | "bottom"], string, number, number]> = [
      [[0, 0, "bottom", 200, 300, "top"], "M0 0L0 30L 0,132Q 0,150 18,150L 182,150Q 200,150 200,168L200 270L200 300", 100, 150],
      [[0, 0, "right", -150, 120, "left"], "M0 0L 15,0Q 30,0 30,15L 30,42Q 30,60 12,60L -162,60Q -180,60 -180,78L -180,105Q -180,120 -165,120L-150 120", -75, 60],
      [[10, 10, "bottom", 25, 20, "bottom"], "M10 10L10 20L 10,42.5Q 10,50 17.5,50L 17.5,50Q 25,50 25,42.5L25 20", 10, 35],
    ];
    for (const [[sx, sy, sp, tx, ty, tp], d, lx, ly] of refs) {
      const mine = smoothStepCommands(sx, sy, sp, tx, ty, tp, 18, 30);
      const rf = parsePath(d);
      assert.deepStrictEqual(mine.cmds.map((c) => c.c), rf.map((c) => c.c), d);
      mine.cmds.forEach((c, i) => assert.ok(close(c.p, rf[i].p), `${d} @${i}`));
      assert.deepStrictEqual([mine.labelX, mine.labelY], [lx, ly]);
    }
  });

  test("the SVG string of the canonical route parses back to the same commands (2 decimals)", () => {
    const r = routeEdgeCommands({ x: 104.123, y: 200.5, pos: "right", exitX: 118 }, { x: 396, y: 260.25, pos: "left", exitX: 382, dy: 9 }, { kind: "bezier" });
    const back = parsePath(commandsToPath(r.cmds));
    assert.deepStrictEqual(back.map((c) => c.c), r.cmds.map((c) => c.c));
    back.forEach((c, i) => assert.ok(close(c.p, r.cmds[i].p, 0.006)));
  });

  test("dataflow routes use the numeric smooth-step (no string round trip) with lanes along the border", () => {
    const r = routeEdgeCommands({ x: 0, y: 0, pos: "bottom" }, { x: 200, y: 300, pos: "top" }, { kind: "smoothstep", lane: 1 });
    assert.deepStrictEqual(r.cmds[0].p, [18, 0], "lane shift along the bottom border");
    assert.deepStrictEqual(r.cmds.at(-1)?.p, [218, 300]);
  });
});

suite("P18-C1 geometry metrics (for P18-C2 / C3)", () => {
  const line = (x0: number, y0: number, x1: number, y1: number) => [{ c: "M" as const, p: [x0, y0] }, { c: "L" as const, p: [x1, y1] }];
  test("segment primitives", () => {
    assert.ok(segmentsCross({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }));
    assert.ok(!segmentsCross({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 5 }), "touching ends do not cross");
    assert.ok(segmentHitsBox({ x: -5, y: 5 }, { x: 15, y: 5 }, { x: 0, y: 0, w: 10, h: 10 }));
    assert.ok(!segmentHitsBox({ x: -5, y: 15 }, { x: 15, y: 15 }, { x: 0, y: 0, w: 10, h: 10 }));
  });

  test("crossings, obstacle intersections (own ends excluded), bends, length and overlap", () => {
    const m = measureGeometry([
      { id: "a", cmds: line(0, 0, 200, 200), ends: ["A1", "A2"] },
      { id: "b", cmds: line(0, 200, 200, 0), ends: ["B1", "B2"] },
      { id: "c", cmds: [{ c: "M", p: [0, 300] }, { c: "L", p: [100, 300] }, { c: "L", p: [100, 400] }], ends: ["C1", "C2"] },
      { id: "d", cmds: line(0, 300, 100, 300), ends: ["D1", "D2"] },
    ], [
      { id: "X", box: { x: 140, y: 40, w: 20, h: 20 } }, // crossed by b only (y = 200 - x)
      { id: "A1", box: { x: 90, y: 90, w: 20, h: 20 } }, // a's own end: not counted for a; crossed by b
      { id: "row:r", owner: "C1", box: { x: 40, y: 290, w: 20, h: 20 } }, // c's own row; d passes it
    ]);
    const by = Object.fromEntries(m.perEdge.map((e) => [e.id, e]));
    assert.strictEqual(m.crossings, 1);
    assert.strictEqual(by.a.intersections, 0);
    assert.strictEqual(by.b.intersections, 2);
    assert.strictEqual(by.c.intersections, 0);
    assert.strictEqual(by.d.intersections, 1);
    assert.strictEqual(by.c.bends, 1);
    assert.ok(Math.abs(by.c.length - 200) < 1e-9);
    assert.ok(by.d.overlap > 90 && by.c.overlap > 90, "c and d run on the same 100 px");
    assert.strictEqual(m.intersectingEdges, 2);
  });
});
