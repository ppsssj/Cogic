// CSS value parsing and Canvas2D box painting for the WebGL renderer (P16).
// Values come from getComputedStyle on hidden templates that use the real class names, so colors follow
// the VS Code theme and the CSS in CanvasPane.css; nothing here hard-codes a theme color.

export type Rgba = { r: number; g: number; b: number; a: number }; // r,g,b 0..255, a 0..1

/** Splits on `sep` outside parentheses. */
export function splitTopLevel(value: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (depth === 0 && ch === sep) {
      out.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = value.slice(start).trim();
  if (last) out.push(last);
  return out;
}

/** Splits on whitespace outside parentheses. */
function splitSpaces(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of value.trim()) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (depth === 0 && /\s/.test(ch)) {
      if (cur) out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export function parseColor(value: string | null | undefined): Rgba | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  if (v === "transparent" || v === "none") return { r: 0, g: 0, b: 0, a: 0 };
  if (v.startsWith("#")) {
    const hex = v.slice(1);
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join("") : hex;
    const n = parseInt(full.slice(0, 6), 16);
    const a = full.length === 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1;
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a };
  }
  const m = /^(rgba?|color)\((.*)\)$/.exec(v);
  if (!m) return null;
  let body = m[2].trim();
  let space = "srgb";
  if (m[1] === "color") {
    const parts = body.split(/\s+/);
    space = parts.shift() ?? "srgb";
    body = parts.join(" ");
  }
  const [channelsPart, alphaPart] = body.includes("/") ? body.split("/") : [body, undefined];
  const channels = channelsPart.split(/[\s,]+/).filter(Boolean);
  let alpha = alphaPart?.trim();
  if (!alpha && channels.length === 4) alpha = channels.pop();
  const num = (s: string, scale: number) => (s.endsWith("%") ? (parseFloat(s) / 100) * scale : parseFloat(s));
  const a = alpha === undefined ? 1 : alpha.endsWith("%") ? parseFloat(alpha) / 100 : parseFloat(alpha);
  if (m[1] === "color") {
    if (space !== "srgb" && space !== "srgb-linear") return null;
    const lin = (c: number) => (space === "srgb-linear" ? (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) : c);
    const [r, g, b] = channels.map((c) => num(c, 1));
    return { r: lin(r) * 255, g: lin(g) * 255, b: lin(b) * 255, a };
  }
  const [r, g, b] = channels.map((c) => num(c, 255));
  return { r, g, b, a };
}

/** A 0xRRGGBB number and alpha for Pixi. */
export function toPixi(value: string | Rgba | null | undefined, fallback = 0xffffff): { color: number; alpha: number } {
  const c = typeof value === "string" || value == null ? parseColor(value) : value;
  if (!c) return { color: fallback, alpha: 1 };
  const clamp = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
  return { color: (clamp(c.r) << 16) | (clamp(c.g) << 8) | clamp(c.b), alpha: c.a };
}

export function rgbaString(c: Rgba): string {
  return `rgba(${c.r.toFixed(1)}, ${c.g.toFixed(1)}, ${c.b.toFixed(1)}, ${c.a})`;
}

export type GradientStop = { color: string; pos: number };
export type LinearGradient = { angleDeg: number; stops: GradientStop[] };

/** Parses a computed `linear-gradient(...)` (the angle is omitted when it is 180deg). */
export function parseLinearGradient(image: string): LinearGradient | null {
  const m = /^linear-gradient\((.*)\)$/.exec(image.trim());
  if (!m) return null;
  const parts = splitTopLevel(m[1], ",");
  let angleDeg = 180;
  const first = parts[0];
  if (/^-?[\d.]+(deg|turn|rad|grad)$/.test(first)) {
    const n = parseFloat(first);
    angleDeg = first.endsWith("turn") ? n * 360 : first.endsWith("rad") ? (n * 180) / Math.PI : first.endsWith("grad") ? n * 0.9 : n;
    parts.shift();
  } else if (first.startsWith("to ")) {
    const side = first.slice(3).trim();
    angleDeg = { top: 0, right: 90, bottom: 180, left: 270, "top right": 45, "right top": 45, "bottom right": 135, "right bottom": 135, "bottom left": 225, "left bottom": 225, "top left": 315, "left top": 315 }[side] ?? 180;
    parts.shift();
  }
  const raw = parts.map((p) => {
    const tokens = splitSpaces(p);
    const last = tokens[tokens.length - 1];
    if (tokens.length > 1 && /%$/.test(last)) {
      return { color: tokens.slice(0, -1).join(" "), pos: parseFloat(last) / 100 };
    }
    return { color: p, pos: NaN };
  });
  // Missing positions: first 0, last 1, others spread evenly between known neighbours.
  if (raw.length && Number.isNaN(raw[0].pos)) raw[0].pos = 0;
  if (raw.length && Number.isNaN(raw[raw.length - 1].pos)) raw[raw.length - 1].pos = 1;
  for (let i = 1; i < raw.length - 1; i++) {
    if (!Number.isNaN(raw[i].pos)) continue;
    let j = i;
    while (Number.isNaN(raw[j].pos)) j++;
    const from = raw[i - 1].pos;
    const to = raw[j].pos;
    for (let k = i; k < j; k++) raw[k].pos = from + ((to - from) * (k - i + 1)) / (j - i + 1);
  }
  return { angleDeg, stops: raw };
}

export type Shadow = { inset: boolean; x: number; y: number; blur: number; spread: number; color: string };

export function parseShadows(value: string): Shadow[] {
  if (!value || value === "none") return [];
  return splitTopLevel(value, ",").map((part) => {
    const tokens = splitSpaces(part);
    const inset = tokens.includes("inset");
    const lengths: number[] = [];
    let color = "rgba(0, 0, 0, 1)";
    for (const t of tokens) {
      if (t === "inset") continue;
      if (/^-?[\d.]+(px)?$/.test(t)) lengths.push(parseFloat(t));
      else color = t;
    }
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths;
    return { inset, x, y, blur, spread, color };
  });
}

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

const measureCtx = (() => {
  const c = document.createElement("canvas");
  return c.getContext("2d") as CanvasRenderingContext2D;
})();
const widthCache = new Map<string, number>();

export function measureText(text: string, st: TextStyle): number {
  const key = `${st.font}|${st.letterSpacing}|${text}`;
  const hit = widthCache.get(key);
  if (hit !== undefined) return hit;
  measureCtx.font = st.font;
  measureCtx.letterSpacing = st.letterSpacing;
  const w = measureCtx.measureText(applyTransform(text, st)).width;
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
