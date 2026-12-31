import * as assert from "assert";
import { labelPointOnPath, obstacleCounter, placeLabels, type LabelBox } from "../shared/edgeLabel";

// Premise of the React Flow props label placement (issue #123): a label that is alone on its node pair and whose route is shorter than the label sits ON the route
// over the cards (labelPointOnPath), while the repair pass of placeLabels finds a clear place beside the route and joins it with a leader.
suite("props label alone between two adjacent cards (issue #123)", () => {
  const cards: LabelBox[] = [{ x: 0, y: 0, w: 200, h: 80 }, { x: 240, y: 0, w: 200, h: 80 }];
  const blocked = obstacleCounter((b) => cards.map((box) => ({ box })).filter((o) => b.x < o.box.x + o.box.w && o.box.x < b.x + b.w && b.y < o.box.y + o.box.h && o.box.y < b.y + b.h));
  const cmds = [{ c: "M" as const, p: [200, 40] as number[] }, { c: "L" as const, p: [240, 40] as number[] }];
  const size = { w: 130, h: 60 };

  test("on the route only: the label is over a card", () => {
    const p = labelPointOnPath(cmds, size, { blocked });
    assert.strictEqual(p.clear, false);
    assert.strictEqual(p.leader, undefined);
  });

  test("with the repair pass: a clear place and a leader", () => {
    const p = placeLabels([{ id: "e", cmds, size, priority: 0 }], blocked).get("e");
    assert.ok(p, "a placement");
    assert.strictEqual(p?.clear, true);
    assert.ok(p?.leader, "the label sits next to its route, joined by a leader");
    const box = { x: (p?.x ?? 0) - size.w / 2, y: (p?.y ?? 0) - size.h / 2, w: size.w, h: size.h };
    assert.strictEqual(blocked(box), 0);
  });
});
