import * as assert from "assert";
import { dataArrived, initialAdoption, setGated, wantLayer, type Adoption, type Lod } from "../shared/levelAdoption";
import { stepProgress, zoomDirection, type ZoomDirection } from "../shared/fileProgress";
import { aggregatesNeeded, relationPresentation, relationProgress } from "../shared/relationPolicy";
import { relationAlpha, reveal, scrollProgress } from "../shared/scrollZoom";
import { screenNameAllowed } from "../shared/groupName";

const band = { start: 0.28, end: 0.56 };
/** The layer the controller decides at a zoom (the scene's rule: Symbol data from the band's earliest start, with the 3% hysteresis). */
const decide = (current: Lod, z: number): Lod => (z >= band.start * (current === "symbol" ? 0.97 : 1) ? "symbol" : "file");

suite("Display state: layer adoption, file progress, relations (pure)", () => {
  test("gated: the drawn layer is the layer of the data, never the decided layer alone", () => {
    let a = setGated(initialAdoption(), true);
    a = dataArrived(a, "file");
    a = wantLayer(a, "symbol");
    assert.strictEqual(a.drawn, "file", "decided Symbol, data still File: keeps drawing File");
    a = dataArrived(a, "symbol");
    assert.strictEqual(a.drawn, "symbol");
    a = wantLayer(a, "file");
    assert.strictEqual(a.drawn, "symbol", "decided File on the way out, data still Symbol: keeps drawing Symbol");
    a = dataArrived(a, "file");
    assert.strictEqual(a.drawn, "file");
  });

  test("not gated (no scroll-linked picture, or no level given): the decided layer at once, as before", () => {
    let a = wantLayer(initialAdoption(), "symbol");
    assert.strictEqual(a.drawn, "symbol");
    a = setGated(a, true);
    assert.strictEqual(a.drawn, "symbol", "gated without data level yet: follows the decision");
    a = dataArrived(a, "file");
    assert.strictEqual(a.drawn, "file");
    a = setGated(a, false);
    assert.strictEqual(a.drawn, "symbol", "leaving the picture returns to the decision");
    a = dataArrived(setGated(a, true), undefined);
    assert.strictEqual(a.drawn, "symbol", "a canvas that gives no level");
  });

  test("a zoom sweep in and out with the data arriving late: drawn layer always equals the data's layer; progress never jumps back to open on the way out", () => {
    for (const lag of [0, 1, 2, 5, 9]) {
      let a: Adoption = setGated(initialAdoption(), true);
      a = dataArrived(wantLayer(a, "file"), "file");
      let decided: Lod = "file", dataLevel: Lod = "file";
      const queue: Array<{ at: number; level: Lod }> = [];
      const zs: number[] = [];
      for (let z = 0.2; z < 0.8; z *= 1.02) {zs.push(z);}
      for (let z = 0.8; z > 0.2; z /= 1.02) {zs.push(z);}
      let prevP = 0, prevZ = zs[0], dir: ZoomDirection = 0, shown: number | undefined;
      zs.forEach((z, i) => {
        const next = decide(decided, z);
        if (next !== decided) {decided = next; a = wantLayer(a, next); queue.push({ at: i + lag, level: next });}
        while (queue.length && queue[0].at <= i) {dataLevel = queue.shift()!.level; a = dataArrived(a, dataLevel);}
        assert.strictEqual(a.drawn, dataLevel, `lag ${lag} step ${i}: drawn ${a.drawn} data ${dataLevel}`);
        dir = zoomDirection(prevZ, z, dir); prevZ = z;
        // what the scene draws: the progress of the drawn layer's picture (File: none started)
        const target = a.drawn === "symbol" ? scrollProgress(z, band, "none", "symbol") : 0;
        shown = stepProgress(shown, target, dir);
        if (dir < 0) {assert.ok(shown <= prevP + 1e-9, `lag ${lag} step ${i}: progress rose on the way out (${prevP} -> ${shown})`);}
        prevP = shown;
      });
    }
  });

  test("file progress: inside a gesture it does not go against the zoom; an explicit change (state cleared) starts from the target", () => {
    assert.strictEqual(stepProgress(0.6, 0.3, 1), 0.6, "zooming in: a falling target is held");
    assert.strictEqual(stepProgress(0.6, 0.8, 1), 0.8);
    assert.strictEqual(stepProgress(0.6, 0.9, -1), 0.6, "zooming out: a rising target is held");
    assert.strictEqual(stepProgress(0.6, 0.2, -1), 0.2);
    assert.strictEqual(stepProgress(undefined, 0.4, 1), 0.4, "cleared: the target");
    assert.strictEqual(stepProgress(0.6, 0.3, 0), 0.3, "no direction yet: the target");
    assert.strictEqual(zoomDirection(1, 1, 1), 1, "a pan keeps the direction");
    assert.strictEqual(zoomDirection(1, 1.15, 0), 1);
    assert.strictEqual(zoomDirection(1, 0.9, 1), -1);
    assert.strictEqual(zoomDirection(null, 1, 0), 0);
  });

  test("file progress: a target that wanders (density, footprint) inside one zoom-in gesture never lowers what is drawn", () => {
    let shown: number | undefined;
    let prev = 0;
    for (let i = 0; i < 200; i++) {
      const z = 0.2 * Math.pow(1.012, i);
      const wobble = 1 + 0.3 * Math.sin(i / 3); // the start shifts up and down with the cues
      const target = scrollProgress(z, { start: band.start * wobble, end: band.end * wobble }, "none", "symbol");
      shown = stepProgress(shown, target, 1);
      assert.ok(shown >= prev - 1e-12);
      prev = shown;
    }
  });

  test("relations: the least advanced end decides; an external end does not hold it back; data need is a function of zoom and band only", () => {
    assert.strictEqual(relationProgress([1, 0.2]), 0.2);
    assert.strictEqual(relationProgress([undefined, 0.7]), 0.7);
    assert.strictEqual(relationProgress([undefined, undefined]), null);
    // open file to closed file: still the aggregate, the individual relation not yet
    assert.strictEqual(relationPresentation("aggregate", [1, 0]), relationAlpha("aggregate", 0));
    assert.strictEqual(relationPresentation("individual", [1, 0]), relationAlpha("individual", 0));
    assert.ok(relationPresentation("aggregate", [1, 0]) === 1 && relationPresentation("individual", [1, 0]) === 0);
    assert.ok(relationPresentation("individual", [1, 1]) === 1 && relationPresentation("aggregate", [1, 1]) === 0);
    assert.strictEqual(relationPresentation(undefined, [0, 0]), 1);
    assert.strictEqual(relationPresentation("individual", [undefined]), 1);
    assert.strictEqual(aggregatesNeeded(0.3, band, 0.15), true);
    assert.strictEqual(aggregatesNeeded(band.end * 1.15 * 1.03, band, 0.15), false);
    assert.strictEqual(aggregatesNeeded(0.3, null, 0.15), false);
    // the data is still there while any file, even a deferred one, can be in between
    assert.ok(aggregatesNeeded(band.end * 1.1, band, 0.15));
  });

  test("reveal: one name at a time (closed and open texts never together); the boxes cross-fade to one; relations never drop out in the middle", () => {
    for (let q = 0; q <= 1.0001; q += 0.01) {
      const r = reveal(q);
      assert.ok(r.closedAlpha * r.openAlpha === 0, `two names at ${q}: ${r.closedAlpha} ${r.openAlpha}`);
      assert.ok(r.aggregateEdgeAlpha + r.individualEdgeAlpha >= 0.35 - 1e-9, `relations dip at ${q}`);
      assert.ok(r.aggregateEdgeAlpha + r.individualEdgeAlpha <= 1.15, `relations double at ${q}`);
      assert.ok(r.bodyAlpha >= 0 && r.bodyAlpha <= 1);
    }
    let prev = reveal(0);
    for (let q = 0.01; q <= 1.0001; q += 0.01) {
      const r = reveal(q);
      assert.ok(r.bodyAlpha >= prev.bodyAlpha - 1e-12 && r.openAlpha >= prev.openAlpha - 1e-12 && r.closedAlpha <= prev.closedAlpha + 1e-12);
      prev = r;
    }
  });

  test("screen-space names: files only when no file is in between; folders always", () => {
    assert.strictEqual(screenNameAllowed("file", true), false);
    assert.strictEqual(screenNameAllowed("file", false), true);
    assert.strictEqual(screenNameAllowed("folder", true), true);
  });
});

import { advanceProgress, newProgressState } from "../shared/fileProgress";

suite("Display state: one frame of file progress across data changes and holds (pure)", () => {
  const run = (s: ReturnType<typeof newProgressState>, zoom: number, files: string[], target: (id: string) => number, holdKey = "none|0", force?: (id: string) => number | undefined) =>
    advanceProgress(s, { zoom, holdKey, files, target, force });

  test("a replaced projection (same files, new nodes) does not restart the gesture: the drawn progress is kept and still guarded", () => {
    const s = newProgressState();
    run(s, 0.3, ["a", "b"], () => 0.6);
    run(s, 0.33, ["a", "b"], () => 0.7);
    // the data is replaced mid-gesture and the cues now say less: zooming in, nothing falls
    run(s, 0.36, ["a", "b"], () => 0.2);
    assert.strictEqual(s.p.get("a"), 0.7);
    assert.strictEqual(s.p.get("b"), 0.7);
  });

  test("files that are gone are forgotten, new ones start at their target, the others are kept", () => {
    const s = newProgressState();
    run(s, 0.3, ["a", "b"], (id) => (id === "a" ? 0.5 : 0.1));
    run(s, 0.33, ["b", "c"], (id) => (id === "c" ? 0.9 : 0.05));
    assert.deepStrictEqual([...s.p.keys()].sort(), ["b", "c"]);
    assert.strictEqual(s.p.get("c"), 0.9);
    assert.strictEqual(s.p.get("b"), 0.1, "zooming in: kept at the higher earlier value");
  });

  test("a hold (pinned layer, Alt/Ctrl zoom, selection lock) that ends does not leave files stuck open against a zoom-in", () => {
    const s = newProgressState();
    run(s, 0.2, ["a"], () => 1, "symbol|0");
    assert.strictEqual(s.p.get("a"), 1);
    run(s, 0.21, ["a"], () => 0.05, "none|0");
    assert.strictEqual(s.p.get("a"), 0.05, "the state was cleared when the hold changed");
  });

  test("the selection lock opens the selected file and leaves the others to the progress", () => {
    const s = newProgressState();
    run(s, 0.3, ["a", "b"], () => 0.2, "none|1", (id) => (id === "a" ? 1 : undefined));
    assert.strictEqual(s.p.get("a"), 1);
    assert.strictEqual(s.p.get("b"), 0.2);
  });

  test("a new gesture / explicit change clears the state and is judged again from the target (interest can move)", () => {
    const s = newProgressState();
    run(s, 0.3, ["a"], () => 0.8);
    run(s, 0.33, ["a"], () => 0.85);
    s.p.clear(); // what the scene does for a new zoom-in gesture's anchor, a new explicit subject, a tuning change
    run(s, 0.36, ["a"], () => 0.3);
    assert.strictEqual(s.p.get("a"), 0.3);
  });

  test("zooming out is guarded the same way, and a pan (unchanged zoom) keeps the direction", () => {
    const s = newProgressState();
    run(s, 0.5, ["a"], () => 0.9);
    run(s, 0.45, ["a"], () => 0.95);
    assert.strictEqual(s.p.get("a"), 0.9, "zooming out: a rising target is held");
    run(s, 0.45, ["a"], () => 0.97);
    assert.strictEqual(s.p.get("a"), 0.9, "a pan does not turn the direction");
  });
});
