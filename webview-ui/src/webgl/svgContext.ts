// P24-B7: a recording CanvasRenderingContext2D that emits SVG. The WebGL scene's own painters (paintCode, paintHeader,
// paintAggregateBadge, paintEdgeLabel, paintBox, icons) draw into it, so the vector export reuses the screen's painting logic
// instead of a second implementation. Only the subset those painters use is supported; anything else throws so a gap is
// never silent. Shadows are emitted as blurred copies of the shadow caster (paintBox draws the caster off to the side).
import { escapeXml, scrubLabelPath } from "../../../src/shared/exportPortable";

export type SvgIds = { next: number };
const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString();
type M = [number, number, number, number, number, number]; // a b c d e f
const IDENT: M = [1, 0, 0, 1, 0, 0];
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const matrixAttr = (m: M) => `matrix(${m.map(fmt).join(" ")})`;

/** Path recorder used both by the context and as the Path2D stand-in the painters create for clips. */
export class SvgPath {
  d = "";
  private cx = 0; private cy = 0; private sx = 0; private sy = 0;
  constructor(d?: string) { if (d) this.d = d; }
  moveTo(x: number, y: number) { this.d += `M${fmt(x)} ${fmt(y)}`; this.cx = this.sx = x; this.cy = this.sy = y; }
  lineTo(x: number, y: number) { this.d += `L${fmt(x)} ${fmt(y)}`; this.cx = x; this.cy = y; }
  closePath() { this.d += "Z"; this.cx = this.sx; this.cy = this.sy; }
  rect(x: number, y: number, w: number, h: number) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  /** Canvas arcTo: tangent arc between the lines (cur→p1) and (p1→p2). */
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number) {
    const x0 = this.cx, y0 = this.cy;
    const v1x = x0 - x1, v1y = y0 - y1, v2x = x2 - x1, v2y = y2 - y1;
    const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
    const cross = v1x * v2y - v1y * v2x;
    if (!r || !l1 || !l2 || Math.abs(cross) < 1e-9) { this.lineTo(x1, y1); return; }
    const cos = (v1x * v2x + v1y * v2y) / (l1 * l2);
    const t = r / Math.tan(Math.acos(Math.max(-1, Math.min(1, cos))) / 2);
    const ax = x1 + (v1x / l1) * t, ay = y1 + (v1y / l1) * t;
    const bx = x1 + (v2x / l2) * t, by = y1 + (v2y / l2) * t;
    this.lineTo(ax, ay);
    this.d += `A${fmt(r)} ${fmt(r)} 0 0 ${cross < 0 ? 1 : 0} ${fmt(bx)} ${fmt(by)}`;
    this.cx = bx; this.cy = by;
  }
}

class Gradient {
  stops: Array<{ pos: number; color: string }> = [];
  readonly id: string; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number;
  constructor(id: string, x0: number, y0: number, x1: number, y1: number) { this.id = id; this.x0 = x0; this.y0 = y0; this.x1 = x1; this.y1 = y1; }
  addColorStop(pos: number, color: string) { this.stops.push({ pos, color }); }
}

type State = { m: M; fill: string | Gradient; stroke: string; lineWidth: number; alpha: number; font: string; letterSpacing: string;
  align: string; baseline: string; shadowColor: string; shadowBlur: number; shadowX: number; shadowY: number; join: string; cap: string; clips: string[] };

export class SvgContext {
  readonly defs: string[] = [];
  private out: string[] = [];
  private st: State = { m: IDENT, fill: "#000", stroke: "#000", lineWidth: 1, alpha: 1, font: "10px sans-serif", letterSpacing: "0px", align: "start", baseline: "alphabetic",
    shadowColor: "rgba(0,0,0,0)", shadowBlur: 0, shadowX: 0, shadowY: 0, join: "miter", cap: "butt", clips: [] };
  private stack: State[] = [];
  private path = new SvgPath();
  private readonly ids: SvgIds;
  private readonly measure: CanvasRenderingContext2D;
  /** `measure` is a real 2D context used for text metrics (the painters read fontBoundingBox*). */
  constructor(ids: SvgIds, measure: CanvasRenderingContext2D) { this.ids = ids; this.measure = measure; }
  // ---- state ----
  save() { this.stack.push({ ...this.st, clips: [...this.st.clips] }); }
  restore() { const s = this.stack.pop(); if (s) this.st = s; }
  translate(x: number, y: number) { this.st.m = mul(this.st.m, [1, 0, 0, 1, x, y]); }
  scale(x: number, y: number) { this.st.m = mul(this.st.m, [x, 0, 0, y, 0, 0]); }
  getTransform() { const m = this.st.m; return { a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }; }
  set fillStyle(v: string | Gradient) { this.st.fill = v; }
  get fillStyle() { return this.st.fill as string; }
  set strokeStyle(v: string) { this.st.stroke = v; }
  set lineWidth(v: number) { this.st.lineWidth = v; }
  set lineJoin(v: string) { this.st.join = v; }
  set lineCap(v: string) { this.st.cap = v; }
  set globalAlpha(v: number) { this.st.alpha = v; }
  set font(v: string) { this.st.font = v; this.measure.font = v; }
  set letterSpacing(v: string) { this.st.letterSpacing = v; (this.measure as unknown as { letterSpacing: string }).letterSpacing = v; }
  set textAlign(v: string) { this.st.align = v; }
  set textBaseline(v: string) { this.st.baseline = v; }
  set shadowColor(v: string) { this.st.shadowColor = v; }
  set shadowBlur(v: number) { this.st.shadowBlur = v; }
  set shadowOffsetX(v: number) { this.st.shadowX = v; }
  set shadowOffsetY(v: number) { this.st.shadowY = v; }
  measureText(t: string) { return this.measure.measureText(t); }
  createLinearGradient(x0: number, y0: number, x1: number, y1: number) { return new Gradient(`sg${this.ids.next++}`, x0, y0, x1, y1); }
  // ---- path ----
  beginPath() { this.path = new SvgPath(); }
  moveTo(x: number, y: number) { this.path.moveTo(x, y); }
  lineTo(x: number, y: number) { this.path.lineTo(x, y); }
  arcTo(a: number, b: number, c: number, d: number, r: number) { this.path.arcTo(a, b, c, d, r); }
  closePath() { this.path.closePath(); }
  rect(x: number, y: number, w: number, h: number) { this.path.rect(x, y, w, h); }
  // ---- painting ----
  private resolveFill(): string {
    const f = this.st.fill;
    if (typeof f === "string") return f;
    const stops = f.stops.map((s) => `<stop offset="${fmt(s.pos)}" stop-color="${escapeXml(s.color)}"/>`).join("");
    this.defs.push(`<linearGradient id="${f.id}" gradientUnits="userSpaceOnUse" x1="${fmt(f.x0)}" y1="${fmt(f.y0)}" x2="${fmt(f.x1)}" y2="${fmt(f.y1)}">${stops}</linearGradient>`);
    return `url(#${f.id})`;
  }
  private wrap(el: string): string {
    let s = el;
    for (const id of this.st.clips) s = `<g clip-path="url(#${id})">${s}</g>`;
    return s;
  }
  private emitPath(d: string, attrs: string) {
    const m = this.st.m;
    const opacity = this.st.alpha < 1 ? ` opacity="${fmt(this.st.alpha)}"` : "";
    this.out.push(this.wrap(`<path d="${d}" transform="${matrixAttr(m)}"${opacity} ${attrs}/>`));
  }
  private shadowing() { return this.st.shadowBlur > 0 && !/^(transparent|rgba\(0, ?0, ?0, ?0\))$/.test(this.st.shadowColor); }
  fill(arg?: SvgPath | string, rule?: string) {
    const p = arg instanceof SvgPath ? arg : this.path;
    const evenodd = (typeof arg === "string" ? arg : rule) === "evenodd" ? ' fill-rule="evenodd"' : "";
    const d = this.pathData(arg) ?? p.d;
    if (this.shadowing()) {
      // paintBox draws the caster far to the side and lets only the shadow land in view: emit the blurred shadow copy only.
      const id = `sf${this.ids.next++}`;
      this.defs.push(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${fmt(this.st.shadowBlur / 2)}"/></filter>`);
      const m = mul(this.st.m, [1, 0, 0, 1, this.st.shadowX / (this.st.m[0] || 1), this.st.shadowY / (this.st.m[3] || 1)]);
      const opacity = this.st.alpha < 1 ? ` opacity="${fmt(this.st.alpha)}"` : "";
      this.out.push(this.wrap(`<path d="${d}" transform="${matrixAttr(m)}"${opacity} fill="${escapeXml(this.st.shadowColor)}"${evenodd} filter="url(#${id})"/>`));
      return;
    }
    this.emitPath(d, `fill="${escapeXml(this.resolveFill())}"${evenodd}`);
  }
  stroke(arg?: SvgPath) {
    const d = this.pathData(arg) ?? this.path.d;
    this.emitPath(d, `fill="none" stroke="${escapeXml(this.st.stroke)}" stroke-width="${fmt(this.st.lineWidth)}" stroke-linejoin="${this.st.join}" stroke-linecap="${this.st.cap}"`);
  }
  fillRect(x: number, y: number, w: number, h: number) { const p = new SvgPath(); p.rect(x, y, w, h); this.fill(p); }
  clip(arg?: SvgPath | string, rule?: string) {
    const d = this.pathData(arg) ?? this.path.d;
    const evenodd = (typeof arg === "string" ? arg : rule) === "evenodd" ? "evenodd" : "nonzero";
    const id = `sc${this.ids.next++}`;
    this.defs.push(`<clipPath id="${id}"><path d="${d}" transform="${matrixAttr(this.st.m)}" clip-rule="${evenodd}"/></clipPath>`);
    this.st.clips.push(id);
  }
  fillText(text: string, x: number, y: number) {
    const m = this.st.m;
    const anchor = this.st.align === "center" ? "middle" : this.st.align === "right" || this.st.align === "end" ? "end" : "start";
    const opacity = this.st.alpha < 1 ? ` opacity="${fmt(this.st.alpha)}"` : "";
    const ls = this.st.letterSpacing && this.st.letterSpacing !== "0px" && this.st.letterSpacing !== "normal" ? `;letter-spacing:${this.st.letterSpacing}` : "";
    this.out.push(this.wrap(`<text x="${fmt(x)}" y="${fmt(y)}" transform="${matrixAttr(m)}"${opacity} text-anchor="${anchor}" fill="${escapeXml(this.resolveFill())}" style="font:${escapeXml(this.st.font)}${ls}" xml:space="preserve">${escapeXml(scrubLabelPath(text))}</text>`));
  }
  /** Painters pass a Path2D (real, from icon caches, or SvgPath). Real ones carry the source string in `.d`. */
  private pathData(arg: unknown): string | null {
    if (arg instanceof SvgPath) return arg.d;
    if (arg && typeof arg === "object" && typeof (arg as { d?: unknown }).d === "string") return (arg as { d: string }).d;
    if (arg && typeof arg === "object") throw new Error("SvgContext: unsupported Path2D (no source path recorded)");
    return null;
  }
  /** Appends already-built markup (used for shapes the painters draw through Pixi, e.g. dashed borders and handle dots). */
  raw(markup: string) { this.out.push(this.wrap(markup)); }
  /** The recorded markup (without defs). */
  markup() { return this.out.join(""); }
}
