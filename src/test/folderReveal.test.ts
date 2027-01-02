import * as assert from "assert";
import { decideOpenFolders, DEFAULT_FOLDER_REVEAL, folderRevealCandidate, folderShare, type FolderFootprint } from "../shared/folderReveal";

const F = (id: string, w: number, h: number, files = 10): FolderFootprint => ({ id, w, h, files });
const none = { explicit: new Set<string>(), anchorIn: null as string | null };
const view = (zoom: number) => ({ zoom, paneW: 1400, paneH: 800, fileW: 400 });

suite("Folder reveal: which folders show their files at the Folder layer (pure)", () => {
  test("a revealed folder remains a candidate across scene rebuilds until zooming out closes it", () => {
    const f = F("folder:a", 5000, 3000);
    let open = new Set<string>();
    for (const z of [0.16, 0.16, 0.15, 0.13, 0.10]) {
      const candidates = folderRevealCandidate(f.id, !open.has(f.id), open) ? [f] : [];
      open = decideOpenFolders(candidates, view(z), none, open);
      assert.strictEqual(open.has(f.id), z >= 0.13);
    }
    assert.strictEqual(folderRevealCandidate("folder:other", false, open), false);
  });
  test("a folder that fills the pane opens; a small one does not; share is the whole box, not the part in view", () => {
    const big = F("folder:components", 9000, 5000), small = F("folder:utils", 1500, 900);
    const open = decideOpenFolders([big, small], view(0.131), none, new Set());
    assert.ok(open.has("folder:components"));
    assert.ok(!open.has("folder:utils"));
    assert.ok(folderShare(9000, 5000, 0.131, 1400, 800) > 0.6);
  });

  test("the subject (explicit / anchor) opens at a lower share; an unrelated folder of the same size does not", () => {
    const mid = F("folder:a", 3000, 1800), other = F("folder:b", 3000, 1800);
    const z = 0.15; // share about 0.11
    assert.strictEqual(decideOpenFolders([mid, other], view(z), none, new Set()).size, 0);
    const open = decideOpenFolders([mid, other], view(z), { explicit: new Set(["folder:a"]), anchorIn: null }, new Set());
    assert.deepStrictEqual([...open], ["folder:a"]);
    assert.deepStrictEqual([...decideOpenFolders([mid, other], view(z), { explicit: new Set(), anchorIn: "folder:b" }, new Set())], ["folder:b"]);
  });

  test("hysteresis: an open folder stays open a little below its threshold; a closed one does not open there", () => {
    const f = F("folder:a", 5000, 3000);
    let z = 0.2; while (folderShare(f.w, f.h, z, 1400, 800) >= DEFAULT_FOLDER_REVEAL.openShare) {z *= 0.99;}
    assert.ok(decideOpenFolders([f], view(z), none, new Set(["folder:a"])).has("folder:a"), "was open: stays");
    assert.ok(!decideOpenFolders([f], view(z), none, new Set()).has("folder:a"), "was closed: stays closed");
  });

  test("not every folder at once: at most maxOpen, most visible first; never a folder whose files would be specks", () => {
    const many = [1, 2, 3, 4, 5].map((i) => F(`folder:${i}`, 9000 + i * 100, 5000));
    const open = decideOpenFolders(many, view(0.13), none, new Set());
    assert.strictEqual(open.size, DEFAULT_FOLDER_REVEAL.maxOpen);
    assert.ok(open.has("folder:5"));
    assert.strictEqual(decideOpenFolders([F("folder:x", 9000, 5000)], { ...view(0.13), fileW: 40 }, none, new Set()).size, 0, "files of 5 px");
    assert.strictEqual(decideOpenFolders([F("folder:x", 9000, 5000, 0)], view(0.13), none, new Set()).size, 0, "no files");
  });

  test("a big folder over the file budget is skipped for a smaller one only when something is already open", () => {
    const a = F("folder:a", 9000, 5000, 100), b = F("folder:b", 8900, 5000, 100);
    const open = decideOpenFolders([a, b], view(0.13), none, new Set());
    assert.deepStrictEqual([...open], ["folder:a"]);
  });

  test("no zoom, no folders", () => {
    assert.strictEqual(decideOpenFolders([F("folder:a", 9000, 5000)], view(0), none, new Set()).size, 0);
    assert.strictEqual(decideOpenFolders([], view(0.13), none, new Set()).size, 0);
  });
});
