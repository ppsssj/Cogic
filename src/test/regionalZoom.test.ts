import * as assert from "assert";
import { confidenceOf, DEFAULT_REGIONAL, densityGate, effectGate, MAX_READ_BOOST, readableBoost, regionalBand, interestOf, occupancyScore, startMultiplier, type Interest } from "../shared/regionalZoom";
import { scrollProgress } from "../shared/scrollZoom";

const file = (id: string, x: number, y: number, w = 400, h = 340) => ({ id, x, y, w, h, cx: x + w / 2, cy: y + h / 2 });
const A = file("a", 0, 0), B = file("b", 560, 0), C = file("c", 1120, 0), FAR = file("far", 6000, 6000);
const it = (over: Partial<Interest> = {}): Interest => ({ explicit: new Set(), anchor: null, pitch: 560, ...over });

suite("Regional zoom: interest, footprint, gate, start factor (pure)", () => {
  test("interest: explicit wins over the anchor; the anchor's own file is strong, neighbours fall off, far files do not count", () => {
    const sel = it({ explicit: new Set(["b"]), anchor: { x: 200, y: 170 } });
    assert.strictEqual(interestOf(B, sel, 1.2), 1);
    assert.ok(interestOf(A, sel, 1.2) <= 0.25, "not the explicit file: at most a quarter");
    const gesture = it({ anchor: { x: 200, y: 170 } });
    assert.ok(interestOf(A, gesture, 1.2) >= 0.9, "the file under the anchor");
    assert.ok(interestOf(B, gesture, 1.2) < interestOf(A, gesture, 1.2));
    assert.ok(interestOf(FAR, gesture, 1.2) < 1e-6);
    assert.strictEqual(interestOf(A, it(), 1.2), 0, "no cue, no interest");
  });

  test("a gap between files favours no single file", () => {
    const gap = it({ anchor: { x: 480, y: 170 } }); // between A and B
    const a = interestOf(A, gap, 1.2), b = interestOf(B, gap, 1.2);
    assert.ok(Math.abs(a - b) < 0.05, `A ${a} vs B ${b}`);
    assert.ok(a < 0.7 && interestOf(C, gap, 1.2) < a);
  });

  test("footprint: pan-invariant by construction (no position), monotone in the zoom, zero while the cards are unreadable", () => {
    let prev = -1;
    for (let z = 0.05; z < 3; z *= 1.02) {
      const s = occupancyScore(400, 340, z, 1436, 819, 64, 22);
      assert.ok(s >= prev - 1e-12 && s >= 0 && s <= 1);
      prev = s;
    }
    assert.strictEqual(occupancyScore(4000, 3400, 0.05, 1436, 819, 64, 22), 0, "a huge file whose cards are 3 px is not opened for its size");
    assert.ok(occupancyScore(800, 700, 0.5, 1436, 819, 64, 22) > occupancyScore(400, 340, 0.5, 1436, 819, 64, 22), "a bigger file at the same zoom has more footprint");
    assert.strictEqual(occupancyScore(400, 340, 0.5, 0, 0, 64, 22), 0);
  });

  test("density gate: a handful of files behave globally, a dense neighbourhood uses the full effect", () => {
    assert.strictEqual(densityGate(2), 0);
    assert.strictEqual(densityGate(3), 0);
    assert.ok(densityGate(6) > 0 && densityGate(6) < 1);
    assert.strictEqual(densityGate(9), 1);
    assert.strictEqual(densityGate(Number.NaN), 0);
  });

  test("start factor: interest earlier, the rest later, bounded; no cue or no density leaves every file at 1", () => {
    const p = DEFAULT_REGIONAL;
    assert.strictEqual(startMultiplier(1, 1, 1, p), 1 - p.earlier);
    assert.ok(Math.abs(startMultiplier(0, 1, 1, p) - (1 + p.later)) < 1e-12);
    for (let w = 0; w <= 1.0001; w += 0.05) {assert.ok(startMultiplier(w, 1, 1, p) >= 1 - p.earlier - 1e-9 && startMultiplier(w, 1, 1, p) <= 1 + p.later + 1e-9);}
    assert.strictEqual(startMultiplier(0, 0, 1, p), 1, "no density");
    assert.strictEqual(startMultiplier(0, 1, 0, p), 1, "no cue");
    assert.ok(startMultiplier(0.8, 1, 1, p) < startMultiplier(0.2, 1, 1, p), "the more interest, the earlier");
    assert.ok(startMultiplier(0, 1, 0.5, p) < startMultiplier(0, 1, 1, p), "an unsure cue defers less");
  });

  test("confidence", () => {
    assert.strictEqual(confidenceOf(true, false, false), 1);
    assert.strictEqual(confidenceOf(false, false, false), 0);
    assert.ok(confidenceOf(false, true, true) > confidenceOf(false, true, false));
  });

  test("a file's progress stays monotone in the zoom, reversible, and an uninterested file never opens before an interested one", () => {
    const band = { start: 0.25, end: 0.5 };
    const p = DEFAULT_REGIONAL, mInt = startMultiplier(1, 1, 1, p), mOut = startMultiplier(0, 1, 1, p);
    let prevA = 0, prevB = 0;
    for (let z = 0.1; z < 1; z *= 1.01) {
      const a = scrollProgress(z, { start: band.start * mInt, end: band.end * mInt }), b = scrollProgress(z, { start: band.start * mOut, end: band.end * mOut });
      assert.ok(a >= prevA - 1e-12 && b >= prevB - 1e-12, "monotone");
      assert.ok(a >= b - 1e-12, `interest file never behind at ${z}`);
      prevA = a; prevB = b;
    }
    assert.strictEqual(scrollProgress(0.7, { start: band.start * mOut, end: band.end * mOut }), 1, "even the most deferred file is fully open by 0.7 with the default band");
  });

  test("with every file of equal weight the regional picture is the global one", () => {
    const p = DEFAULT_REGIONAL;
    for (const w of [0, 0.5, 1]) {assert.strictEqual(startMultiplier(w, 0, 1, p), 1);}
  });

  test("earlier 35% is the experiment value; the gate keeps a clear subject with few files, not an unclear one", () => {
    assert.strictEqual(DEFAULT_REGIONAL.earlier, 0.35);
    assert.strictEqual(effectGate(1, true, false), 1, "explicit subject, a lone file");
    assert.ok(effectGate(1, false, true) >= 0.7, "anchor inside a file");
    assert.strictEqual(effectGate(1, false, false), 0, "a gap or footprint alone still needs the density");
    assert.strictEqual(effectGate(9, false, false), 1);
  });

  test("optical boost: only while the card is small, bounded, 1 when it is big enough", () => {
    assert.strictEqual(readableBoost(0.5, 64, 20), 1);
    assert.strictEqual(readableBoost(0.1, 64, 20), MAX_READ_BOOST);
    const b = readableBoost(0.28, 64, 20);
    assert.ok(b > 1 && b < MAX_READ_BOOST);
    assert.strictEqual(readableBoost(0, 64, 20), 1);
  });

  test("an early band never opens before the card is near readable, never later than the global band, and stays gradual", () => {
    const g = { start: 0.28, end: 0.56 }, o = { cardH: 64, nameMinPx: 12 };
    const floor = (0.7 * 12) / (64 * MAX_READ_BOOST);
    for (const m of [0.55, 0.65, 0.8, 1, 1.2]) {
      const b = regionalBand(g, m, o);
      assert.ok(b.end > b.start && b.end <= Math.max(g.end, g.end * m) + 1e-12);
      if (m < 1) {
        assert.ok(b.start >= Math.min(g.start, floor) - 1e-12 && b.start <= g.start + 1e-12 && b.end <= g.end + 1e-12);
        assert.ok(b.end - b.start >= (g.end - g.start) * 0.35 - 1e-12 || b.end === g.end);
      }
    }
    const lowBand = regionalBand({ start: 0.12, end: 0.2 }, 0.65, o);
    assert.ok(lowBand.start >= floor - 1e-12, "a low global band does not open a file whose cards are marks only");
    assert.deepStrictEqual(regionalBand(g, 1.2, o), { start: g.start * 1.2, end: g.end * 1.2 });
  });

  test("no deferral of the others when the subject is unclear", () => {
    assert.strictEqual(startMultiplier(0, 1, 0.7, DEFAULT_REGIONAL, 0), 1);
    assert.ok(startMultiplier(0, 1, 1, DEFAULT_REGIONAL, 1) > 1);
    assert.ok(startMultiplier(1, 1, 1, DEFAULT_REGIONAL, 0) < 1, "the interest still opens earlier");
  });
});
