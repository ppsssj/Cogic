import * as assert from "assert";
import { clearSelectionFocus, escapeAction, releaseSelectedNodeFocus, groupReleaseSet, releaseGroupFocus, releaseGroupSelection } from "../shared/selectionEscape";

suite("Selection escape policy", () => {
  test("lens closes before selection, then selection clears, then escape does nothing", () => {
    assert.strictEqual(escapeAction(true, 2), "close-lens");
    assert.strictEqual(escapeAction(false, 2), "clear-selection");
    assert.strictEqual(escapeAction(false, 0), "none");
  });
  test("only selection-owned focus nodes are removed", () => {
    assert.deepStrictEqual(clearSelectionFocus({ nodes: ["selected-a", "explicit", "selected-b"], edges: ["explicit-edge"] }, new Set(["selected-a", "selected-b"])), { nodes: ["explicit"], edges: ["explicit-edge"] });
  });
  test("removing one selected node from the Inspector list releases the focus the selection added, and only that node's", () => {
    const focus = { nodes: ["a", "b", "c"], edges: ["e"] };
    assert.deepStrictEqual(releaseSelectedNodeFocus(focus, "b", new Set(["a", "b", "c"])), { nodes: ["a", "c"], edges: ["e"] });
    assert.deepStrictEqual(releaseSelectedNodeFocus(focus, "a", new Set(["a", "b", "c"])), { nodes: ["b", "c"], edges: ["e"] });
  });
  test("a focus the user added on its own (not owned by the selection) stays when the node leaves the selection", () => {
    const focus = { nodes: ["a", "b"], edges: [] };
    assert.strictEqual(releaseSelectedNodeFocus(focus, "b", new Set(["a"])), focus, "same object: nothing changes");
    assert.strictEqual(releaseSelectedNodeFocus(focus, "zzz", new Set(["zzz"])), focus, "not in the focus: nothing to release");
  });
});

suite("B7 D2: hiding a group by hand releases the nodes inside it", () => {
  const files: Record<string, string> = { "sym:a1": "/w/src/app/a.ts", "sym:a2": "/w/src/app/a.ts", "sym:b1": "/w/src/app/sub/b.ts", "sym:c1": "/w/src/cart/c.ts", "file:a": "/w/src/app/a.ts", "file:b": "/w/src/app/sub/b.ts" };
  const fileOf = (id: string) => files[id] ?? null;
  const inFile = (f: string) => (file: string) => file === f;
  const inFolder = (f: string) => (file: string) => file.startsWith(f + "/");

  test("a file: the file node and its Symbols; Symbols of other files and a Multi-Focus beyond it stay", () => {
    const r = groupReleaseSet("file:a", ["file:a", "sym:a1", "sym:a2", "sym:b1", "sym:c1"], fileOf, inFile("/w/src/app/a.ts"));
    assert.deepStrictEqual([...r].sort(), ["file:a", "sym:a1", "sym:a2"]);
  });

  test("a folder: itself, nested folders and files and every Symbol below it; not a sibling folder", () => {
    const held = ["folder:/w/src/app", "folder:/w/src/app/sub", "folder:/w/src/cart", "file:b", "sym:a1", "sym:b1", "sym:c1"];
    const r = groupReleaseSet("folder:/w/src/app", held, fileOf, inFolder("/w/src/app"));
    assert.deepStrictEqual([...r].sort(), ["file:b", "folder:/w/src/app", "folder:/w/src/app/sub", "sym:a1", "sym:b1"]);
    assert.ok(!r.has("folder:/w/src/cart") && !r.has("sym:c1"));
  });

  test("a folder whose name starts like another (app, app2) does not release the other", () => {
    const r = groupReleaseSet("folder:/w/src/app", ["folder:/w/src/app2"], fileOf, inFolder("/w/src/app"));
    assert.strictEqual(r.size, 0);
  });

  test("focus: the released nodes leave (owned by the selection or explicit), the others and every relation stay; an untouched focus is the same object", () => {
    const focus = { nodes: ["sym:a1", "sym:c1", "folder:/w/src/cart"], edges: ["e1"] };
    const out = releaseGroupFocus(focus, new Set(["sym:a1"]));
    assert.deepStrictEqual(out, { nodes: ["sym:c1", "folder:/w/src/cart"], edges: ["e1"] });
    assert.strictEqual(releaseGroupFocus(focus, new Set(["sym:zz"])), focus);
    assert.strictEqual(releaseGroupFocus(focus, new Set()), focus);
  });

  test("selection: the primary node stays when it stays; else the last one left; none left is null", () => {
    assert.deepStrictEqual(releaseGroupSelection(["sym:a1", "sym:c1"], "sym:c1", new Set(["sym:a1"])), { ids: ["sym:c1"], primary: "sym:c1" });
    assert.deepStrictEqual(releaseGroupSelection(["sym:c1", "sym:a1"], "sym:a1", new Set(["sym:a1"])), { ids: ["sym:c1"], primary: "sym:c1" });
    assert.deepStrictEqual(releaseGroupSelection(["sym:a1"], "sym:a1", new Set(["sym:a1"])), { ids: [], primary: null });
  });
});
