import * as assert from "assert";
import { cardRoomStats, cardSizingCaption, cardSpriteScale, centredLineTop, paintedCardSize, plainCardWidth, type PlainCardWidthInput } from "../shared/cardGeometry";

// View transition: a plain card's texture used to be painted at the transition's interpolated width and cached under
// the key of the final width, so after the transition the drawn border stopped short of the edge ends (anchors use the
// final width). The texture is now painted at the target size and shown scaled to the current geometry.
suite("Card geometry: texture size, display scale and sizing caption", () => {
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const plain = (w: number, h: number, tw: number, th: number) => ({ w, h, tw, th });

  test("a plain card's texture is painted at the target size on every frame of a transition", () => {
    // Symbol 188 -> final 247: v.w is interpolated frame by frame, the painted size must not follow it
    for (const t of [0, 0.05, 0.3, 0.7, 1]) {
      const v = plain(lerp(188, 247, t), 54, 247, 54);
      assert.deepStrictEqual(paintedCardSize(v), { w: 247, h: 54 }, `t=${t}`);
    }
  });

  test("a class card keeps its own drawn box (member rows), whatever the layout box does", () => {
    const v = { card: { w: 260, h: 220 }, ...plain(250, 96, 260, 96) };
    assert.deepStrictEqual(paintedCardSize(v), { w: 260, h: 220 });
    assert.deepStrictEqual(cardSpriteScale(v), { sx: 1, sy: 1 });
  });

  test("the sprite is shown at the current geometry: scale follows v.w/v.h and is exactly 1 at rest", () => {
    assert.deepStrictEqual(cardSpriteScale(plain(247, 54, 247, 54)), { sx: 1, sy: 1 }, "at rest");
    const mid = cardSpriteScale(plain(217.5, 54, 247, 54));
    assert.ok(Math.abs(mid.sx - 217.5 / 247) < 1e-12 && mid.sy === 1);
    // drawn border (target * scale) always equals the interpolated geometry the edge anchors use
    for (const t of [0, 0.25, 0.5, 0.9, 1]) {
      const w = lerp(188, 247, t), h = lerp(54, 54, t);
      const size = paintedCardSize(plain(w, h, 247, 54)), s = cardSpriteScale(plain(w, h, 247, 54));
      assert.ok(Math.abs(size.w * s.sx - w) < 1e-9 && Math.abs(size.h * s.sy - h) < 1e-9, `t=${t}`);
    }
  });

  test("a degenerate target never produces a NaN or infinite scale", () => {
    assert.deepStrictEqual(cardSpriteScale(plain(100, 50, 0, 0)), { sx: 1, sy: 1 });
  });

  test("the sizing caption is the Symbol caption while Detail shows a signature", () => {
    assert.strictEqual(cardSizingCaption({ subtitle: "(cart: Cart, couponCode: string): Order", sizeCaption: "FUNCTION · checkout.ts:38" }), "FUNCTION · checkout.ts:38");
    assert.strictEqual(cardSizingCaption({ subtitle: "FUNCTION · checkout.ts:38" }), "FUNCTION · checkout.ts:38", "Symbol: the caption itself");
    assert.strictEqual(cardSizingCaption({}), "");
  });

  test("Symbol and Detail give a plain card the same width (the signature ellipsizes instead of widening the card)", () => {
    const base: Omit<PlainCardWidthInput, "captionW"> = { titleW: 62, badgesW: 0, badgeCount: 0, topGap: 8, padL: 36, padR: 12, borderL: 1, borderR: 1, minWidth: 120, maxWidth: 260 };
    const symbolCaptionW = 120, signatureW = 215;
    const symbol = plainCardWidth({ ...base, captionW: symbolCaptionW });
    const detailWithSizingCaption = plainCardWidth({ ...base, captionW: symbolCaptionW });
    const detailWithSignature = plainCardWidth({ ...base, captionW: signatureW });
    assert.strictEqual(detailWithSizingCaption, symbol, "Option A: no size change");
    assert.ok(detailWithSignature > symbol, "what sized the card before: the signature widened it");
  });

  test("plain card width is clamped to [minWidth, maxWidth] and counts badges", () => {
    const base: PlainCardWidthInput = { titleW: 10, badgesW: 0, badgeCount: 0, topGap: 8, captionW: 5, padL: 10, padR: 10, borderL: 1, borderR: 1, minWidth: 120, maxWidth: 260 };
    assert.strictEqual(plainCardWidth(base), 120);
    assert.strictEqual(plainCardWidth({ ...base, captionW: 900 }), 260);
    assert.strictEqual(plainCardWidth({ ...base, titleW: 100, badgesW: 50, badgeCount: 1 }), 100 + 8 + 50 + 22);
    assert.strictEqual(plainCardWidth({ ...base, titleW: 100, badgesW: 50, badgeCount: 0 }), 122, "badge width ignored without badges");
  });
});

suite("Symbol card name centring (caption row left out)", () => {
  test("centredLineTop puts a line in the middle of the caption + name block", () => {
    assert.strictEqual(centredLineTop(10, 60, 16), 27);
    assert.strictEqual(centredLineTop(10, 60, 50), 10, "a line as tall as the block stays at its top");
  });
  test("the centre of a name drawn there is the block's centre, which is where the icon is centred", () => {
    const top = 12, bottom = 52, lineH = 18;
    const t = centredLineTop(top, bottom, lineH);
    assert.strictEqual(t + lineH / 2, (top + bottom) / 2);
  });
});

suite("Card room statistic (the adaptive policy's measuredRoom, one rule for both renderers)", () => {
  test("p25 and median of the plain cards' name room, rounded to 0.1; null without a plain card", () => {
    assert.strictEqual(cardRoomStats([]), null);
    assert.deepStrictEqual(cardRoomStats([3, 1.04, 2.26, 1.5]), { p25: 1.5, median: 2.3 });
    assert.deepStrictEqual(cardRoomStats([2]), { p25: 2, median: 2 });
  });
  test("it does not depend on the order the cards are listed in", () => {
    assert.deepStrictEqual(cardRoomStats([1, 2, 3, 4, 5]), cardRoomStats([5, 3, 1, 4, 2]));
  });
});
