import * as assert from "assert";
import { bezierCommands } from "../shared/edgeRoute";
import { ENDPOINT_CLEAR, badgeSize, labelPointOnPath, obstacleCounter, placeLabels, type LabelBox } from "../shared/edgeLabel";
import { flatten, type Cmd } from "../shared/pathGeometry";

const distToPath = (cmds: Cmd[], p: { x: number; y: number }) => {
  const pts = flatten(cmds, 2); let d = Infinity;
  for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k]; const vx = b.x - a.x, vy = b.y - a.y; const L = vx * vx + vy * vy || 1; const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L)); d = Math.min(d, Math.hypot(a.x + t * vx - p.x, a.y + t * vy - p.y)); }
  return d;
};
const boxes = (list: LabelBox[]) => obstacleCounter((b) => list.filter((o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h).map((box) => ({ box })));

suite("P18-D edge label placement", () => {
  const curve = bezierCommands(0, 0, "right", 800, 300, "left").cmds;
  const size = badgeSize("calls ×4");

  test("the point lies on the drawn route, away from both ends, and is deterministic", () => {
    const a = labelPointOnPath(curve, size), b = labelPointOnPath(curve, size);
    assert.deepStrictEqual(a, b);
    assert.ok(distToPath(curve, a) < 2, `on path (${distToPath(curve, a)})`);
    assert.ok(Math.hypot(a.x, a.y) > ENDPOINT_CLEAR && Math.hypot(a.x - 800, a.y - 300) > ENDPOINT_CLEAR);
    assert.strictEqual(a.clear, true);
  });

  test("a card on the preferred point moves the label along the route, still on it", () => {
    const mid = labelPointOnPath(curve, size);
    const card = { x: mid.x - 60, y: mid.y - 40, w: 120, h: 80 };
    const p = labelPointOnPath(curve, size, { blocked: boxes([card]) });
    assert.strictEqual(p.clear, true);
    assert.ok(distToPath(curve, p) < 2);
    assert.ok(!(p.x > card.x && p.x < card.x + card.w && p.y > card.y && p.y < card.y + card.h));
  });

  test("the refined route, not the canonical one, carries the badge (the C3A defect)", () => {
    const refined = [{ c: "M", p: [0, 0] }, { c: "L", p: [0, 600] }, { c: "L", p: [800, 600] }, { c: "L", p: [800, 300] }] as Cmd[];
    const p = labelPointOnPath(refined, size);
    assert.ok(distToPath(refined, p) < 2);
    assert.ok(distToPath(curve, p) > 100);
  });

  test("placeLabels: siblings on one route do not overlap; the result does not depend on the input order", () => {
    const items = ["a", "b", "c"].map((id, i) => ({ id, cmds: curve, size, slot: i, priority: 3 - i }));
    const p1 = placeLabels(items), p2 = placeLabels([...items].reverse());
    assert.deepStrictEqual([...p1].sort(), [...p2].sort());
    const bx = [...p1.values()].map((p) => ({ x: p.x - size.w / 2, y: p.y - size.h / 2, w: size.w, h: size.h }));
    for (let i = 0; i < bx.length; i++) {for (let j = i + 1; j < bx.length; j++) {assert.ok(!(bx[i].x < bx[j].x + bx[j].w && bx[j].x < bx[i].x + bx[i].w && bx[i].y < bx[j].y + bx[j].h && bx[j].y < bx[i].y + bx[i].h), `${i}/${j} overlap`);}}
    for (const p of p1.values()) {assert.ok(distToPath(curve, p) < 2);}
  });

  test("placeLabels: the badge with more relations gets the preferred point when two routes compete", () => {
    const other = bezierCommands(0, 300, "right", 800, 0, "left").cmds; // crosses `curve` near its middle
    const big = { id: "big", cmds: curve, size, priority: 9 }, small = { id: "small", cmds: other, size, priority: 2 };
    const p = placeLabels([small, big]);
    assert.deepStrictEqual(p.get("big"), labelPointOnPath(curve, size));
  });
});
