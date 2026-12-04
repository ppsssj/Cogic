import * as assert from "assert";
import { badgeSize, labelPointOnPath, obstacleCounter, placeLabels, type LabelBox } from "../shared/edgeLabel";
import { badgeShownInOverview, createOverviewBadgeMode, nextOverviewBadges } from "../shared/edgeDetail";
import { isDataflowMuted } from "../shared/focusNeighborhood";
import type { Cmd } from "../shared/pathGeometry";

const over = (a: LabelBox, b: LabelBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

suite("P18-D follow-up (P18-E)", () => {
  // demo-d2 Folder, canonical: a horizontal run through three collapsed cards in one row (gaps 394-564, 924-1094)
  const cards = [{ x: 34, y: 476, w: 360, h: 174 }, { x: 564, y: 476, w: 360, h: 174 }, { x: 1094, y: 476, w: 360, h: 174 }];
  const blocked = obstacleCounter((b) => cards.filter((c) => over(b, c)).map((box) => ({ box, kind: "group" })));
  const route: Cmd[] = [{ c: "M", p: [214, 299] }, { c: "L", p: [214, 545] }, { c: "Q", p: [214, 563, 232, 563] }, { c: "L", p: [1256, 563] }, { c: "Q", p: [1274, 563, 1274, 581] }, { c: "L", p: [1274, 827] }];
  const size = badgeSize("dataflow ×2");

  test("A: a gap between cards that the coarse fractions miss is found; the badge box touches no card", () => {
    const coarse = labelPointOnPath(route, size, { blocked, search: "coarse" });
    assert.strictEqual(coarse.clear, false, "the shipped P18-D rule fell back into a card (the reproduced defect)");
    const p = labelPointOnPath(route, size, { blocked });
    assert.strictEqual(p.clear, true);
    const box = { x: p.x - size.w / 2, y: p.y - size.h / 2, w: size.w, h: size.h };
    assert.ok(!cards.some((c) => over(box, c)), `box ${JSON.stringify(box)} must not touch a card`);
    assert.strictEqual(p.y, 563, "on the horizontal run");
    assert.ok((p.x > 394 && p.x < 564) || (p.x > 924 && p.x < 1094), `inside a gap, got x = ${p.x}`);
  });

  test("A: a clear coarse candidate is kept as before (no change where nothing was wrong)", () => {
    const free: Cmd[] = [{ c: "M", p: [0, 0] }, { c: "L", p: [1000, 0] }];
    const a = labelPointOnPath(free, size, { blocked: () => 0, search: "coarse" });
    const b = labelPointOnPath(free, size, { blocked: () => 0 });
    assert.deepStrictEqual(b, a);
    assert.strictEqual(b.x, 500);
  });

  test("A: placeLabels uses the same search in one pass (deterministic)", () => {
    const items = [{ id: "e", cmds: route, size, priority: 2 }];
    const a = placeLabels(items, blocked), b = placeLabels(items, blocked);
    assert.deepStrictEqual([...a], [...b]);
    assert.strictEqual(a.get("e")!.clear, true);
  });

  test("B: a dataflow relation the Focus counts as related is never muted by the selection rule", () => {
    // a focused file group: the group id is selected, the member starts at a symbol inside the file
    assert.strictEqual(isDataflowMuted({ isDataflow: true, highlighted: false, isHighlightedFlow: false, focus: { related: true, relatedIds: ["m"] }, anySelected: true, isSelectedFlow: false }), false);
    assert.strictEqual(isDataflowMuted({ isDataflow: true, highlighted: false, isHighlightedFlow: false, focus: { related: false, relatedIds: [] }, anySelected: true, isSelectedFlow: false }), true, "context stays muted");
    // without a Focus the old rule holds
    assert.strictEqual(isDataflowMuted({ isDataflow: true, highlighted: false, isHighlightedFlow: false, anySelected: true, isSelectedFlow: false }), true);
    assert.strictEqual(isDataflowMuted({ isDataflow: true, highlighted: false, isHighlightedFlow: false, anySelected: true, isSelectedFlow: true }), false);
    // an explicit highlight decides first; other kinds are never muted
    assert.strictEqual(isDataflowMuted({ isDataflow: true, highlighted: true, isHighlightedFlow: false, focus: { related: true, relatedIds: ["m"] }, anySelected: false, isSelectedFlow: false }), true);
    assert.strictEqual(isDataflowMuted({ isDataflow: false, highlighted: true, isHighlightedFlow: false, anySelected: true, isSelectedFlow: false }), false);
  });

  test("C: overview badges below the legibility zoom with hysteresis; selected and Focus-related stay", () => {
    assert.strictEqual(nextOverviewBadges(false, 0.56), false);
    assert.strictEqual(nextOverviewBadges(false, 0.54), true);
    assert.strictEqual(nextOverviewBadges(true, 0.58), true, "hysteresis");
    assert.strictEqual(nextOverviewBadges(true, 0.6), false);
    const m = createOverviewBadgeMode();
    assert.deepStrictEqual([m.update(0.5), m.update(0.57), m.update(0.62), m.update(0.7)], [true, null, false, null]);
    assert.strictEqual(badgeShownInOverview({}), false);
    assert.strictEqual(badgeShownInOverview({ focusRelated: 0 }), false, "Focus context");
    assert.strictEqual(badgeShownInOverview({ focusRelated: 3 }), true);
    assert.strictEqual(badgeShownInOverview({ selected: true }), true);
  });
});
