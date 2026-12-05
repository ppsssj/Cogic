import * as assert from "assert";
import {
  EDGE_EXIT_END,
  easeOutCubic,
  edgeFade,
  edgeRoles,
  lerpBox,
  mapPointAcrossLayouts,
  planNodes,
  TRANSITION_MS,
  transitionDuration,
  type DisplayBox,
  type TreeBox,
} from "../shared/transitionMath";
import { compensateViewport, createLayoutRevisions, screenOf, type LayoutBox } from "../shared/layoutTransition";

const box = (x: number, y: number, w = 100, h = 50, alpha = 1, parent: string | null = null): TreeBox => ({ x, y, w, h, alpha, parent });
const at = (plans: ReturnType<typeof planNodes>, id: string) => plans.find((p) => p.id === id)!;
const close = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

suite("P17-F transition math", () => {
  test("easing and interpolation: exact start and end, monotonic, no overshoot", () => {
    assert.strictEqual(easeOutCubic(0), 0);
    assert.strictEqual(easeOutCubic(1), 1);
    let last = -1;
    for (let i = 0; i <= 100; i++) {
      const k = easeOutCubic(i / 100);
      assert.ok(k >= last && k <= 1, "monotonic, never above 1");
      last = k;
    }
    const a: DisplayBox = { x: 0, y: 0, w: 10, h: 10, alpha: 0 }, b: DisplayBox = { x: 100, y: -40, w: 30, h: 20, alpha: 1 };
    assert.deepStrictEqual(lerpBox(a, b, 0), a);
    assert.deepStrictEqual(lerpBox(a, b, 1), b, "the last frame is the target exactly");
  });

  test("durations: within the proposed ranges, reduced motion turns them off, none is immediate", () => {
    assert.ok(TRANSITION_MS.focus >= 120 && TRANSITION_MS.focus <= 180);
    assert.ok(TRANSITION_MS.group >= 180 && TRANSITION_MS.group <= 260);
    assert.ok(TRANSITION_MS.level >= 180 && TRANSITION_MS.level <= 260);
    for (const k of ["focus", "group", "level", "none"] as const) {assert.strictEqual(transitionDuration(k, true), 0);}
    assert.strictEqual(transitionDuration("none", false), 0);
  });

  test("entering, persisting and exiting elements; children ride their group", () => {
    // Before: folder F (collapsed, small) at (0,0) with nothing inside; X elsewhere.
    const displayed = new Map<string, TreeBox>([["F", box(0, 0, 360, 174)], ["X", box(600, 0)], ["gone", box(50, 300, 100, 50, 1, "X")]]);
    // After: F expanded at (0,0), a child file c inside it; X moved right.
    const target = new Map<string, TreeBox>([["F", box(0, 0, 900, 600)], ["c", box(40, 120, 320, 176, 1, "F")], ["X", box(1100, 0)]]);
    const plans = planNodes(displayed, target);
    assert.strictEqual(at(plans, "F").role, "persisting");
    assert.deepStrictEqual([at(plans, "F").from.w, at(plans, "F").to.w], [360, 900], "group bounds interpolate");
    const c = at(plans, "c");
    assert.strictEqual(c.role, "entering");
    assert.deepStrictEqual([c.from.x, c.from.y, c.from.alpha, c.to.alpha], [40, 120, 0, 1], "appears in place inside its group");
    assert.strictEqual(c.via, "F");
    const g = at(plans, "gone");
    assert.strictEqual(g.role, "exiting");
    assert.strictEqual(g.via, "X");
    assert.deepStrictEqual([g.to.x - g.from.x, g.to.alpha], [500, 0], "leaves with X, which moves 500 px");
  });

  test("retargeting mid-transition starts from what is displayed, never from the old start or end", () => {
    const start = new Map<string, TreeBox>([["n", box(0, 0)]]);
    const first = new Map<string, TreeBox>([["n", box(1000, 0)]]);
    const p1 = at(planNodes(start, first), "n");
    const mid = lerpBox(p1.from, p1.to, easeOutCubic(0.4));
    const displayed = new Map<string, TreeBox>([["n", { ...mid, parent: null }]]);
    const second = new Map<string, TreeBox>([["n", box(-200, 0)]]);
    const p2 = at(planNodes(displayed, second), "n");
    assert.ok(close(p2.from.x, mid.x), "continues from the on-screen position");
    assert.deepStrictEqual(lerpBox(p2.from, p2.to, 1), { x: -200, y: 0, w: 100, h: 50, alpha: 1 }, "ends on the newest target");
  });

  test("an element that was leaving and comes back fades back from its current opacity", () => {
    const displayed = new Map<string, TreeBox>([["n", box(10, 10, 100, 50, 0.3)]]);
    const target = new Map<string, TreeBox>([["n", box(10, 10)]]);
    const p = at(planNodes(displayed, target), "n");
    assert.deepStrictEqual([p.role, p.from.alpha, p.to.alpha], ["persisting", 0.3, 1]);
  });

  test("edges: kept ones stay, leaving ones fade out before arriving ones fade in (never both at once)", () => {
    const roles = edgeRoles(["a", "b", "agg-old"], ["b", "c", "agg-new"]);
    assert.deepStrictEqual(Object.fromEntries(roles), { b: "persisting", c: "entering", "agg-new": "entering", a: "exiting", "agg-old": "exiting" });
    for (let i = 0; i <= 50; i++) {
      const t = i / 50;
      assert.strictEqual(edgeFade("persisting", t), 1);
      const out = edgeFade("exiting", t), inn = edgeFade("entering", t);
      assert.ok(out === 0 || inn === 0, `t=${t}: a relation and its replacement are not drawn together`);
    }
    assert.strictEqual(edgeFade("exiting", EDGE_EXIT_END), 0);
    assert.strictEqual(edgeFade("entering", 1), 1);
    assert.strictEqual(edgeFade("exiting", 0), 1);
  });

  test("camera on the transition clock keeps the anchor fixed on screen in every frame", () => {
    const vp = { x: 40, y: -20, zoom: 0.6 };
    const anchor = { previous: { x: 300, y: 200 }, next: { x: 900, y: -100 } };
    const target = compensateViewport(vp, anchor);
    const screen0 = screenOf(vp, anchor.previous);
    for (let i = 0; i <= 20; i++) {
      const k = easeOutCubic(i / 20);
      const node = { x: anchor.previous.x + (anchor.next.x - anchor.previous.x) * k, y: anchor.previous.y + (anchor.next.y - anchor.previous.y) * k };
      const cam = { x: vp.x + (target.x - vp.x) * k, y: vp.y + (target.y - vp.y) * k, zoom: vp.zoom };
      const s = screenOf(cam, node);
      assert.ok(close(s.x, screen0.x, 1e-6) && close(s.y, screen0.y, 1e-6), `frame ${i}`);
    }
  });

  test("stale results never apply: only the newest revision is current", () => {
    const r = createLayoutRevisions();
    const a = r.begin(), b = r.begin(), c = r.begin();
    assert.deepStrictEqual([r.isCurrent(a), r.isCurrent(b), r.isCurrent(c)], [false, false, true]);
  });
});

suite("P17-F cursor anchor across layouts", () => {
  const lb = (id: string, x: number, y: number, w: number, h: number, parent: string | null = null): LayoutBox => ({ id, parent, x, y, w, h, kind: "" });
  const prev = new Map<string, LayoutBox>([
    ["folder:/w/src", lb("folder:/w/src", 0, 0, 2000, 1500)],
    ["file:a", lb("file:a", 34, 122, 700, 600, "folder:/w/src")],
    ["fa1", lb("fa1", 62, 246, 260, 96, "file:a")],
  ]);

  test("the same element: exact (its own offset)", () => {
    const next = new Map([...prev, ["fa1", lb("fa1", 400, 500, 260, 96, "file:a")]]);
    const m = mapPointAcrossLayouts({ x: 72, y: 256 }, prev, next);
    assert.deepStrictEqual([m.via, m.point], ["same", { x: 410, y: 510 }]);
  });

  test("a resized persistent group keeps the cursor's local offset instead of stretching it with the group", () => {
    const previous = new Map<string, LayoutBox>([["file:a", { id: "file:a", parent: null, x: 100, y: 80, w: 320, h: 176, kind: "fileGroup" }]]);
    const next = new Map<string, LayoutBox>([["file:a", { id: "file:a", parent: null, x: 140, y: 120, w: 900, h: 640, kind: "fileGroup" }]]);
    const cursor = { x: 160, y: 122 };
    const mapped = mapPointAcrossLayouts(cursor, previous, next);
    assert.strictEqual(mapped.via, "same");
    assert.deepStrictEqual(mapped.point, { x: 200, y: 162 }, "20px/42px local offset should survive group expansion");
  });

  test("when a group shrinks past the old local point, the cursor anchor clamps inside the new box", () => {
    const previous = new Map<string, LayoutBox>([["folder:/w/src", { id: "folder:/w/src", parent: null, x: 0, y: 0, w: 900, h: 640, kind: "folderGroup" }]]);
    const next = new Map<string, LayoutBox>([["folder:/w/src", { id: "folder:/w/src", parent: null, x: 40, y: 50, w: 360, h: 176, kind: "folderGroup" }]]);
    const mapped = mapPointAcrossLayouts({ x: 850, y: 600 }, previous, next);
    assert.deepStrictEqual(mapped.point, { x: 399, y: 225 });
  });

  test("an aggregated symbol: its representative group (approximate, recorded as such)", () => {
    const next = new Map<string, LayoutBox>([["folder:/w/src", lb("folder:/w/src", 0, 0, 1000, 500)], ["file:a", lb("file:a", 34, 122, 320, 176, "folder:/w/src")]]);
    const m = mapPointAcrossLayouts({ x: 72, y: 256 }, prev, next, (id) => (id === "fa1" ? "file:a" : null));
    assert.strictEqual(m.via, "representative");
    assert.ok(m.point.x >= 34 && m.point.x <= 354 && m.point.y >= 122 && m.point.y <= 298, "inside the group");
  });

  test("only an enclosing group remains: its matching point; nothing under the cursor: none", () => {
    const next = new Map<string, LayoutBox>([["folder:/w/src", lb("folder:/w/src", 0, 0, 360, 174)]]);
    assert.strictEqual(mapPointAcrossLayouts({ x: 72, y: 256 }, prev, next).via, "ancestor");
    assert.strictEqual(mapPointAcrossLayouts({ x: 5000, y: 5000 }, prev, next).via, "none");
  });
});
