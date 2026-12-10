/**
 * P17-C.1 symbol icons on WebGL code cards (Lucide glyphs, see symbolIconSets.ts). An icon is vector-painted into the
 * card's own atlas texture: no texture per icon, nothing re-rasterised per frame; each path is parsed once into a
 * cached Path2D. Size, position and colour come from the style probe (`.cgNodeIcon` in webgl.css). No background,
 * shadow or glow: the icon is its strokes only.
 */
import { SYMBOL_ICONS, type SymbolIcon, type SymbolIconKind } from "./symbolIconSets";

/** Stroke weight at 100 % zoom, in CSS pixels (medium weight for the 18 px icon). */
export const ICON_STROKE_PX = 1.85;

/** The icon for a code card: from the card's tone and the node kind. */
export function symbolIconKind(tone: string | undefined, kind?: string): SymbolIconKind {
  if (kind === "method") return "method";
  switch (tone) {
    case "cgNode--function": return "function";
    case "cgNode--class": return "class";
    case "cgNode--interface": return "interface";
    case "cgNode--type": return "type";
    case "cgNode--enum": return "enum";
    case "cgNode--external": return "external";
    default: return "default";
  }
}

// P24-B9: the real constructor, captured at load. A vector export temporarily replaces the global Path2D with a recorder; icons built
// meanwhile must still be real paths for the live canvas, and every cached path keeps its source string (`d`) so the recorder can write it.
const RealPath2D = Path2D;
const paths = new Map<string, Path2D & { d?: string }>();
function path2d(d: string): Path2D {
  let p = paths.get(d);
  if (!p) {
    p = new RealPath2D(d) as Path2D & { d?: string };
    p.d = d;
    paths.set(d, p);
  }
  return p;
}

/** Paints `kind` into the square (x, y, size): its optical view box fills the square. */
export function paintSymbolIcon(ctx: CanvasRenderingContext2D, kind: SymbolIconKind, x: number, y: number, size: number, color: string) {
  paintIcon(ctx, SYMBOL_ICONS[kind], x, y, size, color);
}

/** Paints an icon into the square (x, y, size). `stroke`: in CSS px (default: the symbol icons' weight), or, with
 *  `gridStroke`, in the icon's own grid units (Lucide's 2). */
export function paintIcon(ctx: CanvasRenderingContext2D, icon: SymbolIcon | undefined, x: number, y: number, size: number, color: string, gridStroke?: number) {
  if (!icon || size <= 0) return;
  const [vx, vy, vw, vh] = icon.viewBox;
  const s = size / Math.max(vw, vh);
  ctx.save();
  ctx.translate(x + (size - vw * s) / 2 - vx * s, y + (size - vh * s) / 2 - vy * s);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = gridStroke ?? ICON_STROKE_PX / s;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const base = ctx.globalAlpha;
  for (const part of icon.parts) {
    ctx.globalAlpha = base * (part.alpha ?? 1);
    if (part.mode === "fill") ctx.fill(path2d(part.d));
    else ctx.stroke(path2d(part.d));
  }
  ctx.restore();
}
