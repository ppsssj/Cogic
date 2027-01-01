import * as assert from "assert";
import { DEFAULT_GROUP_NAME as P, nameRoom, nameWanted, resolveNameCollisions, visibleCentre, wantedNamePx } from "../shared/groupName";

suite("Group names on screen (pure)", () => {
  test("wanted size: folders 13, files 12 (experiment values); hierarchy keeps folders larger", () => {
    assert.strictEqual(wantedNamePx("folder", P), 13);
    assert.strictEqual(wantedNamePx("file", P), 12);
    assert.ok(wantedNamePx("folder", P) > wantedNamePx("file", P));
  });

  test("hysteresis: on below 85% of the wanted size, kept until the own name reaches it; no flicker at the boundary", () => {
    assert.strictEqual(nameWanted(5, 13, false), true);
    assert.strictEqual(nameWanted(12, 13, false), false, "11.05 is the on threshold");
    assert.strictEqual(nameWanted(12, 13, true), true, "already on: stays");
    assert.strictEqual(nameWanted(13, 13, true), false, "the own name has reached the wanted size");
    assert.strictEqual(nameWanted(Number.NaN, 13, false), false);
    assert.strictEqual(nameWanted(5, 0, false), false);
  });

  test("continuity: the name never goes below the wanted size while it is shown, and is handed back at about the same size", () => {
    const wanted = 13;
    let on = false, last = Infinity;
    for (let own = 1; own < 30; own += 0.25) {
      on = nameWanted(own, wanted, on);
      const drawn = on ? wanted : own;
      assert.ok(drawn >= Math.min(own, wanted) - 1e-9);
      if (!on) {assert.ok(own >= wanted * P.on - 1e-9, "the own name takes over only when it is nearly as big");}
      last = drawn;
    }
    assert.ok(last >= wanted);
  });

  test("room: a tiny box gets no name, a closed box needs height, the width is the box's 90%", () => {
    assert.strictEqual(nameRoom(true, 20, 40, 13, 7, 5), 0);
    assert.strictEqual(nameRoom(true, 200, 10, 13, 7, 5), 0);
    assert.strictEqual(nameRoom(false, 200, 10, 13, 7, 5), 180, "an open header needs no body height");
    assert.strictEqual(nameRoom(true, 200, 40, 13, 7, 5), 180);
    assert.strictEqual(nameRoom(true, 200, 40, 13, 0, 5), 0);
  });

  test("collisions: the higher priority (folder, bigger box) is kept, the other keeps its own label; deterministic", () => {
    const a = { id: "folder:a", left: 0, top: 0, right: 100, bottom: 14, priority: 10 };
    const b = { id: "file:b", left: 50, top: 5, right: 150, bottom: 19, priority: 1 };
    const c = { id: "file:c", left: 200, top: 0, right: 260, bottom: 14, priority: 1 };
    const kept = resolveNameCollisions([b, c, a]);
    assert.deepStrictEqual([...kept].sort(), ["file:c", "folder:a"]);
    assert.deepStrictEqual([...resolveNameCollisions([a, c, b])].sort(), [...kept].sort());
  });

  test("a closed group's name follows the visible part of its box; a sliver that cannot hold it gives none", () => {
    const view = { w: 1000, h: 700 };
    const c = visibleCentre({ x: -500, y: 100, w: 900, h: 400 }, view, { w: 120, h: 30 });
    assert.ok(c && c.x === 200 && c.y === 300);
    assert.strictEqual(visibleCentre({ x: -500, y: 100, w: 540, h: 400 }, view, { w: 120, h: 30 }), null);
    assert.strictEqual(visibleCentre({ x: 100, y: 690, w: 400, h: 400 }, view, { w: 120, h: 30 }), null);
  });
});
