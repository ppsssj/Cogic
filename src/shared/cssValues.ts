// Pure CSS value parsing (P16 WebGL renderer): computed colors, linear gradients and box shadows.
// No DOM; unit-tested in src/test/webglGeometry.test.ts.

export type Rgba = { r: number; g: number; b: number; a: number }; // r,g,b 0..255, a 0..1

/** Splits on `sep` outside parentheses. */
export function splitTopLevel(value: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === "(") {depth++;}
    else if (ch === ")") {depth--;}
    else if (depth === 0 && ch === sep) {
      out.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = value.slice(start).trim();
  if (last) {out.push(last);}
  return out;
}

/** Splits on whitespace outside parentheses. */
function splitSpaces(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of value.trim()) {
    if (ch === "(") {depth++;}
    if (ch === ")") {depth--;}
    if (depth === 0 && /\s/.test(ch)) {
      if (cur) {out.push(cur);}
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur) {out.push(cur);}
  return out;
}

export function parseColor(value: string | null | undefined): Rgba | null {
  if (!value) {return null;}
  const v = value.trim().toLowerCase();
  if (v === "transparent" || v === "none") {return { r: 0, g: 0, b: 0, a: 0 };}
  if (v.startsWith("#")) {
    const hex = v.slice(1);
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join("") : hex;
    const n = parseInt(full.slice(0, 6), 16);
    const a = full.length === 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1;
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a };
  }
  const m = /^(rgba?|color)\((.*)\)$/.exec(v);
  if (!m) {return null;}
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
  if (!alpha && channels.length === 4) {alpha = channels.pop();}
  const num = (s: string, scale: number) => (s.endsWith("%") ? (parseFloat(s) / 100) * scale : parseFloat(s));
  const a = alpha === undefined ? 1 : alpha.endsWith("%") ? parseFloat(alpha) / 100 : parseFloat(alpha);
  if (m[1] === "color") {
    if (space !== "srgb" && space !== "srgb-linear") {return null;}
    const lin = (c: number) => (space === "srgb-linear" ? (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) : c);
    const [r, g, b] = channels.map((c) => num(c, 1));
    return { r: lin(r) * 255, g: lin(g) * 255, b: lin(b) * 255, a };
  }
  const [r, g, b] = channels.map((c) => num(c, 255));
  return { r, g, b, a };
}

/** A 0xRRGGBB number and alpha for Pixi. */
export function toPixi(value: string | Rgba | null | undefined, fallback = 0xffffff): { color: number; alpha: number } {
  const c = typeof value === "string" || value === null || value === undefined ? parseColor(value) : value;
  if (!c) {return { color: fallback, alpha: 1 };}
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
  if (!m) {return null;}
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
  if (raw.length && Number.isNaN(raw[0].pos)) {raw[0].pos = 0;}
  if (raw.length && Number.isNaN(raw[raw.length - 1].pos)) {raw[raw.length - 1].pos = 1;}
  for (let i = 1; i < raw.length - 1; i++) {
    if (!Number.isNaN(raw[i].pos)) {continue;}
    let j = i;
    while (Number.isNaN(raw[j].pos)) {j++;}
    const from = raw[i - 1].pos;
    const to = raw[j].pos;
    for (let k = i; k < j; k++) {raw[k].pos = from + ((to - from) * (k - i + 1)) / (j - i + 1);}
  }
  return { angleDeg, stops: raw };
}

export type Shadow = { inset: boolean; x: number; y: number; blur: number; spread: number; color: string };

export function parseShadows(value: string): Shadow[] {
  if (!value || value === "none") {return [];}
  return splitTopLevel(value, ",").map((part) => {
    const tokens = splitSpaces(part);
    const inset = tokens.includes("inset");
    const lengths: number[] = [];
    let color = "rgba(0, 0, 0, 1)";
    for (const t of tokens) {
      if (t === "inset") {continue;}
      if (/^-?[\d.]+(px)?$/.test(t)) {lengths.push(parseFloat(t));}
      else {color = t;}
    }
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths;
    return { inset, x, y, blur, spread, color };
  });
}

