import { opticalWeight } from "../../../src/shared/opticalSizing";
// CSS value parsing and Canvas2D box painting for the WebGL renderer (P16).
// Values come from getComputedStyle on hidden templates that use the real class names, so colors follow
// the VS Code theme and the CSS in CanvasPane.css; nothing here hard-codes a theme color.

import {
  parseLinearGradient,
  parseShadows,
  splitTopLevel,
  type LinearGradient,
  type Shadow,
} from "../../../src/shared/cssValues";

export { parseColor, rgbaString, splitTopLevel, toPixi } from "../../../src/shared/cssValues";
export type { LinearGradient, Rgba } from "../../../src/shared/cssValues";

export type Side = { width: number; color: string; style: string };
export type BoxStyle = {
  radius: number;
  top: Side;
  right: Side;
  bottom: Side;
  left: Side;
  backgroundColor: string;
  /** Top layer first, as in CSS. */
  gradients: LinearGradient[];
  shadows: Shadow[];
  opacity: number;
};

export function readBoxStyle(cs: CSSStyleDeclaration): BoxStyle {
  const side = (s: "Top" | "Right" | "Bottom" | "Left"): Side => ({
    width: parseFloat(cs.getPropertyValue(`border-${s.toLowerCase()}-width`)) || 0,
    color: cs.getPropertyValue(`border-${s.toLowerCase()}-color`),
    style: cs.getPropertyValue(`border-${s.toLowerCase()}-style`),
  });
  const images = cs.backgroundImage && cs.backgroundImage !== "none" ? splitTopLevel(cs.backgroundImage, ",") : [];
  return {
    radius: parseFloat(cs.borderTopLeftRadius) || 0,
    top: side("Top"),
    right: side("Right"),
    bottom: side("Bottom"),
    left: side("Left"),
    backgroundColor: cs.backgroundColor,
    gradients: images.map(parseLinearGradient).filter((g): g is LinearGradient => Boolean(g)),
    shadows: parseShadows(cs.boxShadow),
    opacity: parseFloat(cs.opacity) || 1,
  };
}

export type TextStyle = { font: string; color: string; letterSpacing: string; transform: string };

/** The same text style one weight heavier (optical sizing of a small name; src/shared/opticalSizing.ts). The font shorthand is `<style> <weight> <size> <family>`. */
export function heavierStyle(st: TextStyle, add: number): TextStyle {
  if (!(add > 0)) return st;
  const m = /^(S+) (d{3}) /.exec(st.font);
  if (!m) return st;
  const weight = opticalWeight(Number(m[2]), add);
  return weight === Number(m[2]) ? st : { ...st, font: `${m[1]} ${weight} ${st.font.slice(m[0].length)}` };
}

export function readTextStyle(cs: CSSStyleDeclaration): TextStyle {
  return {
    font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
    color: cs.color,
    letterSpacing: cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing,
    transform: cs.textTransform,
  };
}

export function rrectPath(ctx: CanvasRenderingContext2D | Path2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function gradientFor(ctx: CanvasRenderingContext2D, g: LinearGradient, x: number, y: number, w: number, h: number) {
  const a = (g.angleDeg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const len = Math.abs(w * dx) + Math.abs(h * dy);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const grad = ctx.createLinearGradient(cx - (dx * len) / 2, cy - (dy * len) / 2, cx + (dx * len) / 2, cy + (dy * len) / 2);
  for (const s of g.stops) {
    try {
      grad.addColorStop(Math.max(0, Math.min(1, s.pos)), s.color);
    } catch {
      // unsupported color syntax: skip the stop
    }
  }
  return grad;
}

/** How far (in CSS px) the painted box can reach outside its border box. */
export function boxOverflow(st: BoxStyle): number {
  let m = 0;
  for (const s of st.shadows) {
    if (s.inset) continue;
    m = Math.max(m, Math.abs(s.x) + s.blur + Math.max(0, s.spread), Math.abs(s.y) + s.blur + Math.max(0, s.spread));
  }
  return Math.ceil(m);
}

const FAR = 100000;

/** Paints a CSS box (outer shadows, backgrounds, inset shadows, borders) with its border box at x,y,w,h. */
export function paintBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, st: BoxStyle) {
  const r = Math.min(st.radius, w / 2, h / 2);
  // 1. outer shadows, last first; they never show under the box itself.
  const outer = st.shadows.filter((s) => !s.inset).reverse();
  for (const s of outer) {
    ctx.save();
    const clip = new Path2D();
    clip.rect(x - FAR / 10, y - FAR / 10, w + FAR / 5, h + FAR / 5);
    rrectPath(clip, x, y, w, h, r);
    ctx.clip(clip, "evenodd");
    const sx = x - s.spread;
    const sy = y - s.spread;
    const sw = w + 2 * s.spread;
    const sh = h + 2 * s.spread;
    const sr = Math.max(0, r + s.spread);
    if (s.blur === 0) {
      ctx.fillStyle = s.color;
      ctx.beginPath();
      rrectPath(ctx, sx + s.x, sy + s.y, sw, sh, sr);
      ctx.fill();
    } else {
      ctx.shadowColor = s.color;
      ctx.shadowBlur = s.blur * currentScale(ctx);
      ctx.shadowOffsetX = (s.x + FAR) * currentScale(ctx);
      ctx.shadowOffsetY = s.y * currentScale(ctx);
      ctx.fillStyle = "#000";
      ctx.beginPath();
      rrectPath(ctx, sx - FAR, sy, sw, sh, sr);
      ctx.fill();
    }
    ctx.restore();
  }
  // 2. backgrounds (border box).
  ctx.save();
  ctx.beginPath();
  rrectPath(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = st.backgroundColor;
  ctx.fillRect(x, y, w, h);
  for (const g of [...st.gradients].reverse()) {
    ctx.fillStyle = gradientFor(ctx, g, x, y, w, h);
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
  // 3. inset shadows (inside the padding box).
  const bl = st.left.width;
  const bt = st.top.width;
  const br = st.right.width;
  const bb = st.bottom.width;
  const ix = x + bl;
  const iy = y + bt;
  const iw = w - bl - br;
  const ih = h - bt - bb;
  const ir = Math.max(0, r - Math.max(bl, bt));
  for (const s of st.shadows.filter((sh) => sh.inset).reverse()) {
    ctx.save();
    ctx.beginPath();
    rrectPath(ctx, ix, iy, iw, ih, ir);
    ctx.clip();
    const frame = new Path2D();
    frame.rect(ix - 200 - FAR, iy - 200, iw + 400, ih + 400);
    rrectPath(frame, ix + s.spread - FAR, iy + s.spread, iw - 2 * s.spread, ih - 2 * s.spread, Math.max(0, ir - s.spread));
    ctx.shadowColor = s.color;
    ctx.shadowBlur = s.blur * currentScale(ctx);
    ctx.shadowOffsetX = (s.x + FAR) * currentScale(ctx);
    ctx.shadowOffsetY = s.y * currentScale(ctx);
    ctx.fillStyle = "#000";
    ctx.fill(frame, "evenodd");
    ctx.restore();
  }
  // 4. borders: a ring per distinct side color, joined diagonally at the corners like CSS.
  const ring = new Path2D();
  rrectPath(ring, x, y, w, h, r);
  rrectPath(ring, ix, iy, iw, ih, ir);
  const sides: Array<[Side, Array<[number, number]>]> = [
    [st.top, [[x, y], [x + w, y], [x + w - br, y + bt], [x + bl, y + bt]]],
    [st.right, [[x + w, y], [x + w, y + h], [x + w - br, y + h - bb], [x + w - br, y + bt]]],
    [st.bottom, [[x, y + h], [x + w, y + h], [x + w - br, y + h - bb], [x + bl, y + h - bb]]],
    [st.left, [[x, y], [x, y + h], [x + bl, y + h - bb], [x + bl, y + bt]]],
  ];
  const uniform = sides.every(([s]) => s.color === st.top.color && s.style === st.top.style);
  if (uniform) {
    if (st.top.style !== "none" && (bl || bt || br || bb)) {
      ctx.fillStyle = st.top.color;
      ctx.fill(ring, "evenodd");
    }
    return;
  }
  for (const [s, quad] of sides) {
    if (!s.width || s.style === "none") continue;
    ctx.save();
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.beginPath();
    // Extend the diagonal wedge to the box centre so rounded corners are covered.
    ctx.moveTo(quad[0][0], quad[0][1]);
    ctx.lineTo(quad[1][0], quad[1][1]);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = s.color;
    ctx.fill(ring, "evenodd");
    ctx.restore();
  }
}

/** The canvas transform's x scale (shadow sizes are not affected by the transform). */
function currentScale(ctx: CanvasRenderingContext2D): number {
  return ctx.getTransform().a || 1;
}

let measureCtxCache: CanvasRenderingContext2D | null = null;
const measureCtx = () => (measureCtxCache ??= document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D);
const widthCache = new Map<string, number>();

export function measureText(text: string, st: TextStyle): number {
  const key = `${st.font}|${st.letterSpacing}|${text}`;
  const hit = widthCache.get(key);
  if (hit !== undefined) return hit;
  const ctx = measureCtx();
  ctx.font = st.font;
  ctx.letterSpacing = st.letterSpacing;
  const w = ctx.measureText(applyTransform(text, st)).width;
  if (widthCache.size > 20000) widthCache.clear();
  widthCache.set(key, w);
  return w;
}

export function applyTransform(text: string, st: TextStyle) {
  return st.transform === "uppercase" ? text.toUpperCase() : st.transform === "lowercase" ? text.toLowerCase() : text;
}

/** `text-overflow: ellipsis` for a single line. */
export function ellipsize(text: string, st: TextStyle, max: number): string {
  if (measureText(text, st) <= max) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measureText(text.slice(0, mid) + "…", st) <= max) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo) + "…" : "…";
}

/** Draws one line of text with its line box at `top` (CSS half-leading). */
export function drawText(ctx: CanvasRenderingContext2D, text: string, st: TextStyle, x: number, top: number, lineHeight: number, align: CanvasTextAlign = "left") {
  ctx.font = st.font;
  ctx.letterSpacing = st.letterSpacing;
  ctx.fillStyle = st.color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  const t = applyTransform(text, st);
  const m = ctx.measureText(t);
  const asc = m.fontBoundingBoxAscent;
  const desc = m.fontBoundingBoxDescent;
  const baseline = top + (lineHeight - (asc + desc)) / 2 + asc;
  ctx.fillText(t, x, baseline);
}
