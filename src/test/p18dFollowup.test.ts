import * as assert from "assert";
import { badgeSize, labelPointOnPath, labelWrapLines, obstacleCounter, placeLabels, type LabelBox } from "../shared/edgeLabel";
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

suite("B7 edge labels: second tier on short routes, focus first", () => {
  const route = (len: number) => [{ c: "M" as const, p: [0, 0] }, { c: "L" as const, p: [len, 0] }];
  const size = { w: 100, h: 20 };
  const overlap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < size.w && Math.abs(a.y - b.y) < size.h;

  test("two labels on one short route: the strict end distance leaves room for one, the relaxed tier finds the second a clear place on the route", () => {
    // 260 px route: 44 px + half the label (50) from each end leaves a 72 px window, narrower than one label
    const items = [
      { id: "a", cmds: route(260), size, priority: 2 },
      { id: "b", cmds: route(260), size, priority: 1 },
    ];
    const out = placeLabels(items, () => 0);
    const a = out.get("a")!, b = out.get("b")!;
    assert.ok(a.clear && b.clear, "both are placed clear of each other");
    assert.ok(!overlap(a, b), "no overlap");
    for (const p of [a, b]) { assert.ok(p.x >= 18 - 1e-6 && p.x <= 260 - 18 + 1e-6, "never closer to an end than the relaxed distance"); assert.strictEqual(p.y, 0, "on the route"); }
    assert.deepStrictEqual([...placeLabels(items, () => 0)].map(([k, v]) => [k, v.x, v.y]), [...out].map(([k, v]) => [k, v.x, v.y]), "deterministic");
  });

  test("a route that fits the strict distance keeps its place (no change for the ordinary case)", () => {
    const p = labelPointOnPath(route(600), size, {});
    assert.strictEqual(p.t, 0.5);
    assert.ok(p.clear);
  });

  test("a label of the Focus is placed first and keeps the best position; the others give way", () => {
    const items = [
      { id: "plain", cmds: route(260), size, priority: 1 },
      { id: "focus", cmds: route(260), size, priority: 1 + 1000 },
    ];
    const out = placeLabels(items, () => 0);
    assert.strictEqual(out.get("focus")!.t, 0.5, "the Focus label sits at the preferred point");
    assert.notStrictEqual(out.get("plain")!.t, 0.5);
  });

  test("when nothing is clear anywhere the label is still placed (never dropped), reported as not clear", () => {
    const p = labelPointOnPath(route(260), size, { blocked: () => 1 });
    assert.strictEqual(p.clear, false);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  });
});

suite("B7 edge labels: repair pass", () => {
  const size = { w: 100, h: 20 };
  test("a label with a short route takes the place a label with a long route can give up: both clear, nothing dropped", () => {
    const long = [{ c: "M" as const, p: [0, 0] }, { c: "L" as const, p: [1000, 0] }];
    const short = [{ c: "M" as const, p: [440, 0] }, { c: "L" as const, p: [560, 0] }];
    const items = [{ id: "A", cmds: long, size, priority: 2 }, { id: "B", cmds: short, size, priority: 1 }];
    const out = placeLabels(items, () => 0);
    const a = out.get("A")!, b = out.get("B")!;
    assert.ok(a.clear && b.clear, "both clear");
    assert.ok(Math.abs(a.x - b.x) >= size.w, "not overlapping");
    assert.ok(a.t !== 0.5, "the long route's label gave way");
    assert.strictEqual(out.size, 2);
    assert.deepStrictEqual([...placeLabels(items, () => 0)].map(([k, v]) => [k, v.x]), [...out].map(([k, v]) => [k, v.x]), "deterministic");
  });

  test("when no exchange exists the labels are all still placed: the ones the route has no room for sit beside it with a leader (nothing is dropped or left on top of another)", () => {
    const s1 = [{ c: "M" as const, p: [440, 0] }, { c: "L" as const, p: [560, 0] }];
    const items = [{ id: "A", cmds: s1, size, priority: 2 }, { id: "B", cmds: s1, size, priority: 1 }, { id: "C", cmds: s1, size, priority: 0 }];
    const out = placeLabels(items, () => 0);
    assert.strictEqual(out.size, 3, "all three are placed");
    const boxes = items.map((it) => { const p = out.get(it.id)!; return { x: p.x - size.w / 2, y: p.y - size.h / 2, w: size.w, h: size.h }; });
    for (let a = 0; a < 3; a++) { for (let b = a + 1; b < 3; b++) { assert.ok(!(boxes[a].x < boxes[b].x + boxes[b].w && boxes[b].x < boxes[a].x + boxes[a].w && boxes[a].y < boxes[b].y + boxes[b].h && boxes[b].y < boxes[a].y + boxes[a].h), "no overlap"); } }
    assert.ok([...out.values()].some((p) => p.leader), "at least one sits beside the route, with a leader");
  });
});

suite("B7 edge labels: two lines, then next to the route with a leader", () => {
  const horiz = (len: number, y = 0) => [{ c: "M" as const, p: [0, y] }, { c: "L" as const, p: [len, y] }];
  const single = { w: 190, h: 22 };
  const wrap = { w: 100, h: 40 };
  const boxOf = (p: { x: number; y: number }, s: { w: number; h: number }) => ({ x: p.x - s.w / 2, y: p.y - s.h / 2, w: s.w, h: s.h });
  const over = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  test("labelWrapLines splits a data-flow label at its meaning boundary and nothing else", () => {
    assert.deepStrictEqual(labelWrapLines("orders <- new OrderRepository()"), ["orders <-", "new OrderRepository()"]);
    assert.deepStrictEqual(labelWrapLines("couponCode <- couponCode"), ["couponCode <-", "couponCode"]);
    assert.strictEqual(labelWrapLines("calls x3"), null);
    assert.strictEqual(labelWrapLines("<- x"), null);
    for (const t of ["a <- b", "orders <- new OrderRepository()"]) { assert.strictEqual(labelWrapLines(t)!.join(" "), t, "joined, it is the original text"); }
  });

  test("a label that fits on its route stays single and is not touched by the later tiers", () => {
    const items = [{ id: "a", cmds: horiz(600), size: single, wrap, priority: 1 }];
    const p = placeLabels(items, () => 0).get("a")!;
    assert.ok(p.clear);
    assert.ok(p.form === undefined || p.form === "single");
    assert.strictEqual(p.leader, undefined);
  });

  test("when the single row cannot be placed but its two-line form can, the label is wrapped on the route (no leader)", () => {
    // a card on the route leaves two free windows of 120 px: a 190 px row fits in neither, the 100 px two-line form fits in one
    const card = (b: LabelBox) => (b.x < 280 && b.x + b.w > 120 && b.y < 30 && b.y + b.h > -30 ? 1 : 0);
    const withWrap = placeLabels([{ id: "a", cmds: horiz(400), size: single, wrap, priority: 1 }], card).get("a")!;
    assert.ok(withWrap.clear, "placed clear");
    assert.strictEqual(withWrap.form, "wrapped");
    assert.strictEqual(withWrap.leader, undefined);
    assert.strictEqual(withWrap.y, 0, "on the route");
    assert.strictEqual(card(boxOf(withWrap, wrap)), 0, "the two-line box touches no obstacle");
    const without = placeLabels([{ id: "a", cmds: horiz(400), size: single, priority: 1 }], card).get("a")!;
    assert.notStrictEqual(without.form, "wrapped", "a label without a meaning boundary is never wrapped");
  });

  test("when nothing fits on the route, the label sits next to it with a short leader joining the two (single row first)", () => {
    // everything on the line itself is blocked (a thin obstacle along the route); beside it is free
    const line = (b: LabelBox) => (b.y < 5 && b.y + b.h > -5 ? 1 : 0);
    const items = [{ id: "a", cmds: horiz(400), size: single, wrap, priority: 2 }, { id: "b", cmds: horiz(400), size: single, wrap, priority: 1 }];
    const out = placeLabels(items, line);
    const boxes = items.map((it) => ({ id: it.id, p: out.get(it.id)!, box: boxOf(out.get(it.id)!, single) }));
    assert.ok(boxes.every((b) => b.p.clear && b.p.leader), "both beside the route with a leader");
    assert.ok(boxes.every((b) => b.p.form === "single"), "the single row is tried before the two-line form");
    assert.ok(!over(boxes[0].box, boxes[1].box), "they do not overlap");
    for (const b of boxes) {
      const l = b.p.leader!;
      assert.ok(Math.hypot(l.bx - l.ax, l.by - l.ay) <= 12, "short");
      assert.strictEqual(l.ay, 0, "starts on the route");
      assert.strictEqual(line(b.box), 0, "the box touches the obstacle on the route: no");
    }
    assert.deepStrictEqual([...placeLabels(items, line)].map(([k, v]) => [k, v.x, v.y]), [...out].map(([k, v]) => [k, v.x, v.y]), "deterministic");
  });

  test("a leader on a vertical route ends on the side of the label box and is short; the box does not lie on the route", () => {
    const vert = [{ c: "M" as const, p: [0, 0] }, { c: "L" as const, p: [0, 300] }];
    const line = (b: LabelBox) => (b.x < 3 && b.x + b.w > -3 ? 1 : 0); // the route's column is blocked
    const out = placeLabels([{ id: "a", cmds: vert, size: single, priority: 1 }], line);
    const p = out.get("a")!;
    assert.ok(p.clear && p.leader, "beside the route with a leader");
    const l = p.leader!;
    const box = boxOf(p, single);
    assert.ok(l.bx >= box.x - 0.5 && l.bx <= box.x + box.w + 0.5 && l.by >= box.y - 0.5 && l.by <= box.y + box.h + 0.5, "the leader ends on the label box");
    assert.strictEqual(l.ax, 0, "starts on the route");
    const len = Math.hypot(l.bx - l.ax, l.by - l.ay);
    assert.ok(len >= 9.5 && len <= 25, "short: " + len);
    assert.ok(box.x > 0 || box.x + box.w < 0, "the box is beside the route");
  });

  test("with no place anywhere the label stays where it is and is reported as not clear (never removed)", () => {
    const all = () => 1;
    const out = placeLabels([{ id: "a", cmds: horiz(400), size: single, wrap, priority: 1 }], all);
    assert.strictEqual(out.size, 1);
    assert.strictEqual(out.get("a")!.clear, false);
  });
});

suite("B7 edge labels: the last resort when every short place beside the route is taken", () => {
  const horiz = (len: number, y = 0) => [{ c: "M" as const, p: [0, y] }, { c: "L" as const, p: [len, y] }];
  const single = { w: 190, h: 22 };
  test("a dense cluster that blocks everything within 40 px of the route: the label gets a longer leader instead of an overlap (and not a long one when a short place exists)", () => {
    const dense = (b: LabelBox) => (b.y < 40 && b.y + b.h > -40 ? 1 : 0);
    const out = placeLabels([{ id: "a", cmds: horiz(400), size: single, priority: 1 }], dense).get("a")!;
    assert.ok(out.clear && out.leader, "placed clear, beside the route");
    const l = out.leader!;
    const len = Math.hypot(l.bx - l.ax, l.by - l.ay);
    assert.ok(len > 24 && len <= 10 + 60, `a longer leader than the normal one (${len.toFixed(1)} px) but bounded`);
    assert.strictEqual(dense({ x: out.x - single.w / 2, y: out.y - single.h / 2, w: single.w, h: single.h }), 0, "the box lies outside the dense area");
    const free = placeLabels([{ id: "a", cmds: horiz(400), size: single, priority: 1 }], (b) => (b.y < 5 && b.y + b.h > -5 ? 1 : 0)).get("a")!;
    assert.ok(Math.hypot(free.leader!.bx - free.leader!.ax, free.leader!.by - free.leader!.ay) <= 24, "a short place beside the route is still preferred");
  });
});
