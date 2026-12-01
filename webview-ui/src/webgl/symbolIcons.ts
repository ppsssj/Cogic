/**
 * P17-C.1 symbol icons on WebGL code cards. An icon is vector-painted into the card's own atlas texture (no texture
 * per icon, nothing re-rasterised per frame); each path is parsed once into a cached Path2D. Size, position and colour
 * come from the style probe (`.cgNodeIcon` in webgl.css); stroke sets share one stroke weight in screen pixels.
 *
 * The icon set is still a candidate choice (see P17_HANDOFF.md): `setIconSet` switches it for comparison screenshots.
 */
import { ICON_SETS, type IconSet, type SymbolIconKind } from "./symbolIconSets";

/** Stroke weight of stroke-drawn sets at 100 % zoom, in CSS pixels (medium weight for an 18-20 px icon). */
export const ICON_STROKE_PX = 1.85;
export const DEFAULT_ICON_SET = "cogicSemi";

let current = DEFAULT_ICON_SET;

export function iconSetName(): string {
  return current;
}

/** Comparison only: returns false for an unknown set. The caller repaints (textures carry no set name). */
export function setIconSet(name: string): boolean {
  if (!ICON_SETS[name]) return false;
  current = name;
  return true;
}

export function iconSetNames(): string[] {
  return Object.keys(ICON_SETS);
}

/** The icon for a code card: from the card's tone and the node kind (methods are drawn like functions). */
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

const paths = new Map<string, Path2D>();
function path2d(d: string): Path2D {
  let p = paths.get(d);
  if (!p) {
    p = new Path2D(d);
    paths.set(d, p);
  }
  return p;
}

export function paintSymbolIcon(ctx: CanvasRenderingContext2D, kind: SymbolIconKind, x: number, y: number, size: number, color: string, set: IconSet = ICON_SETS[current]) {
  const parts = set.icons[kind];
  if (!parts?.length || size <= 0) return;
  const [vx, vy, vw, vh] = set.viewBox;
  const s = size / Math.max(vw, vh);
  ctx.save();
  // centre the view box in the icon square
  ctx.translate(x + (size - vw * s) / 2 - vx * s, y + (size - vh * s) / 2 - vy * s);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = ICON_STROKE_PX / s;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const base = ctx.globalAlpha;
  for (const part of parts) {
    ctx.globalAlpha = base * (part.alpha ?? 1);
    if (part.mode === "fill") ctx.fill(path2d(part.d));
    else ctx.stroke(path2d(part.d));
  }
  ctx.restore();
}
