import * as assert from "assert";
import { ADAPTIVE_PARAMS, enterZoom, leaveZoom, type AdaptiveInputs } from "../shared/semanticAdaptive";
import { adaptiveBand, CARD_START_SCALE, inside, interactiveLayer, isBlending, MIN_BAND_RATIO, nameVisibility, reveal, scaledCardBox, scrollProgress, type ScrollBand } from "../shared/scrollZoom";

const band: ScrollBand = { start: 0.4, end: 0.8 };
const inputs = (): AdaptiveInputs => ({
  totals: { folder: 2, file: 11, symbol: 40, detail: 40 },
  visible: { folder: 2, file: 11, symbol: 40, detail: 40 },
  fits: { folder: 0.3, file: 0.3, symbol: 0.3, detail: 0.3 },
} as AdaptiveInputs);

suite("Scroll-linked Semantic Zoom: progress and reveal (pure)", () => {
  test("0 below the band and at its start, 1 at its end and above; the File layer and the Symbol layer themselves", () => {
    assert.strictEqual(scrollProgress(0.1, band), 0);
    assert.strictEqual(scrollProgress(0.4, band), 0);
    assert.strictEqual(scrollProgress(0.8, band), 1);
    assert.strictEqual(scrollProgress(3, band), 1);
  });

  test("monotone in the zoom, and finite, over a fine sweep", () => {
    let prev = -1;
    for (let z = 0.05; z < 2; z *= 1.003) {
      const p = scrollProgress(z, band);
      assert.ok(Number.isFinite(p) && p >= 0 && p <= 1);
      assert.ok(p >= prev - 1e-12, `not monotone at ${z}`);
      prev = p;
    }
  });

  test("a function of the zoom alone: the same zoom gives the same progress, in and out (reversible), whatever came before", () => {
    const up = [0.42, 0.5, 0.6, 0.7, 0.79].map((z) => scrollProgress(z, band));
    const down = [0.79, 0.7, 0.6, 0.5, 0.42].map((z) => scrollProgress(z, band)).reverse();
    assert.deepStrictEqual(up, down);
    assert.strictEqual(scrollProgress(0.55, band), scrollProgress(0.55, { ...band }));
  });

  test("a hold (pinned layer, Alt / Ctrl zoom, framing, selection) shows the layer itself, at any zoom", () => {
    for (const z of [0.05, 0.5, 2]) {
      assert.strictEqual(scrollProgress(z, band, "file"), 0);
      assert.strictEqual(scrollProgress(z, band, "symbol"), 1);
    }
    assert.strictEqual(scrollProgress(0.55, null, "none", "symbol"), 1, "no band: the applied layer decides");
    assert.strictEqual(scrollProgress(0.55, null, "none", "file"), 0);
    assert.strictEqual(scrollProgress(Number.NaN, band, "none", "file"), 0);
  });

  test("the band comes from the adaptive policy's own thresholds: where Symbol is left to where it is entered", () => {
    const i = inputs(), p = ADAPTIVE_PARAMS;
    const b = adaptiveBand(i, p);
    assert.ok(b, "a band");
    assert.strictEqual(b!.start, leaveZoom("symbol", i, p));
    assert.ok(b!.end >= b!.start * MIN_BAND_RATIO - 1e-9);
    const entry = enterZoom("symbol", i, p, b!.start);
    assert.ok(entry === null || b!.end >= entry - 1e-9);
  });

  test("0 % is the File picture and 100 % the Symbol picture exactly", () => {
    const a = reveal(0), b = reveal(1);
    assert.deepStrictEqual([a.cardAlpha, a.closedAlpha, a.openAlpha, a.aggregateEdgeAlpha, a.individualEdgeAlpha], [0, 1, 0, 1, 0]);
    assert.deepStrictEqual([b.cardScale, b.cardAlpha, b.closedAlpha, b.openAlpha, b.aggregateEdgeAlpha, b.individualEdgeAlpha], [1, 1, 0, 1, 0, 1]);
    assert.strictEqual(a.cardScale, CARD_START_SCALE);
  });

  test("the cards only grow and appear, the closed look only gives way, the relations hand over without drawing one relation twice at full strength", () => {
    let prev = reveal(0);
    for (let p = 0.001; p <= 1.0001; p += 0.001) {
      const r = reveal(p);
      assert.ok(r.cardScale >= prev.cardScale - 1e-12 && r.cardAlpha >= prev.cardAlpha - 1e-12 && r.openAlpha >= prev.openAlpha - 1e-12 && r.individualEdgeAlpha >= prev.individualEdgeAlpha - 1e-12, `grows at ${p}`);
      assert.ok(r.closedAlpha <= prev.closedAlpha + 1e-12 && r.aggregateEdgeAlpha <= prev.aggregateEdgeAlpha + 1e-12, `gives way at ${p}`);
      assert.ok(r.aggregateEdgeAlpha * r.individualEdgeAlpha < 0.05, `the two edge sets are not both strong at ${p}`);
      prev = r;
    }
  });

  test("a growing card stays inside its box, keeps its centre, has finite coordinates; at scale 1 it is the layout box", () => {
    const file: { x: number; y: number; w: number; h: number } = { x: 100, y: 50, w: 400, h: 300 };
    const card = { x: 130, y: 110, w: 170, h: 70 };
    for (let p = 0; p <= 1.0001; p += 0.01) {
      const s = reveal(p).cardScale;
      const b = scaledCardBox(card, s);
      assert.ok(Object.values(b).every(Number.isFinite));
      assert.ok(inside(b, card) && inside(b, file), `inside at ${p}`);
      assert.ok(Math.abs(b.x + b.w / 2 - (card.x + card.w / 2)) < 1e-9 && Math.abs(b.y + b.h / 2 - (card.y + card.h / 2)) < 1e-9, "centre kept");
    }
    assert.deepStrictEqual(scaledCardBox(card, 1), card);
  });

  test("names and icons appear only when the card can be read, fading in, never popping", () => {
    assert.strictEqual(nameVisibility(10), 0);
    assert.strictEqual(nameVisibility(18), 0);
    assert.ok(nameVisibility(23) > 0 && nameVisibility(23) < 1);
    assert.strictEqual(nameVisibility(40), 1);
    assert.strictEqual(nameVisibility(Number.NaN), 0);
  });

  test("in between, the nearer layer answers the pointer; both ends are the layers themselves", () => {
    assert.strictEqual(interactiveLayer(0), "file");
    assert.strictEqual(interactiveLayer(0.49), "file");
    assert.strictEqual(interactiveLayer(0.5), "symbol");
    assert.strictEqual(interactiveLayer(1), "symbol");
    assert.strictEqual(isBlending(0), false);
    assert.strictEqual(isBlending(1), false);
    assert.strictEqual(isBlending(0.3), true);
  });
});
