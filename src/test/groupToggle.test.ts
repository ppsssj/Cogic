import * as assert from "assert";
import { applyGroupToggle, toggleExpands, toggleExpandsDisplayed, type GroupToggleLists } from "../shared/groupToggle";

const empty: GroupToggleLists = { collapsed: [], collapsing: [], expanding: [] };
const view = (lists: GroupToggleLists) => ({ collapsed: new Set(lists.collapsed), collapsing: new Set(lists.collapsing) });
/** One toggle judged on the latest lists, as the canvas does. */
const toggle = (lists: GroupToggleLists, key: string) => applyGroupToggle(lists, key, toggleExpands(view(lists), key));
/** The collapse timer finishing: collapsing becomes collapsed. Expand timer: expanding is cleared. */
const settle = (lists: GroupToggleLists): GroupToggleLists => ({
  collapsed: [...lists.collapsed, ...lists.collapsing.filter((item) => !lists.collapsed.includes(item))],
  collapsing: [],
  expanding: [],
});

suite("P16-E-F1 group toggle transitions", () => {
  test("expanded collapses, collapsing expands, collapsed expands, expanding collapses", () => {
    const collapsing = toggle(empty, "a");
    assert.deepStrictEqual(collapsing, { collapsed: [], collapsing: ["a"], expanding: [] });
    assert.deepStrictEqual(toggle(collapsing, "a"), { collapsed: [], collapsing: [], expanding: ["a"] });
    const expanding = toggle({ collapsed: ["a"], collapsing: [], expanding: [] }, "a");
    assert.deepStrictEqual(expanding, { collapsed: [], collapsing: [], expanding: ["a"] });
    assert.deepStrictEqual(toggle(expanding, "a"), { collapsed: [], collapsing: ["a"], expanding: [] });
  });

  test("rapid toggles from either start state end in the parity state, with no leftover transition", () => {
    for (const startCollapsed of [false, true]) {
      for (let presses = 1; presses <= 5; presses++) {
        let lists: GroupToggleLists = startCollapsed ? { collapsed: ["a"], collapsing: [], expanding: [] } : empty;
        for (let i = 0; i < presses; i++) {
          lists = toggle(lists, "a");
        }
        const final = settle(lists);
        const expected = presses % 2 ? !startCollapsed : startCollapsed;
        assert.strictEqual(final.collapsed.includes("a"), expected, `start ${startCollapsed}, ${presses} presses`);
        assert.ok(!lists.collapsing.includes("a") || !lists.expanding.includes("a"), "never collapsing and expanding at once");
      }
    }
  });

  test("a decision taken on a stale view repeats the previous action (the defect the latest view avoids)", () => {
    const stale = view(empty);
    const first = applyGroupToggle(empty, "a", toggleExpands(stale, "a"));
    const second = applyGroupToggle(first, "a", toggleExpands(stale, "a"));
    assert.ok(settle(second).collapsed.includes("a"), "stale second press collapses again");
    assert.ok(!settle(toggle(first, "a")).collapsed.includes("a"), "latest second press expands");
  });

  test("other groups are untouched and items are not duplicated", () => {
    const lists = { collapsed: ["b"], collapsing: ["c", "a"], expanding: ["d"] };
    assert.deepStrictEqual(applyGroupToggle(lists, "a", false), lists);
    assert.deepStrictEqual(applyGroupToggle({ ...lists, collapsing: ["c"], expanding: ["d", "a"] }, "a", true), { collapsed: ["b"], collapsing: ["c"], expanding: ["d", "a"] });
  });

  test("a semantic projection overrides default collapse when deciding a user toggle", () => {
    const defaultCollapsed = { collapsed: new Set(["src/svc"]), collapsing: new Set<string>() };
    assert.strictEqual(toggleExpandsDisplayed(defaultCollapsed, "src/svc", false, false), false, "visible expanded state should collapse");
    assert.strictEqual(toggleExpandsDisplayed(view(empty), "src/svc", false, true), true, "visible collapsed state should expand");
    assert.strictEqual(toggleExpandsDisplayed(defaultCollapsed, "src/svc", true, false), true, "explicit user collapse should expand from stored state");
    assert.strictEqual(toggleExpandsDisplayed({ collapsed: new Set(), collapsing: new Set(["src/svc"]) }, "src/svc", false, false), true, "a pending collapse should reverse");
  });

  test("stored file paths are compared normalized and the normalized key is stored", () => {
    const normalize = (p: string) => p.replace(/\\/g, "/").toLowerCase();
    const lists = { collapsed: ["C:\\Src\\A.ts"], collapsing: [], expanding: [] };
    assert.deepStrictEqual(applyGroupToggle(lists, "c:/src/a.ts", true, normalize), { collapsed: [], collapsing: [], expanding: ["c:/src/a.ts"] });
  });
});
