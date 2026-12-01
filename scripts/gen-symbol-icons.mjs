// P17-C.1: generates webview-ui/src/webgl/symbolIconSets.ts, the symbol icons of the WebGL code cards: Lucide (ISC,
// already a webview dependency) icon nodes, drawn as strokes.
// Usage: PLAYWRIGHT_CORE=<playwright-core dir> node scripts/gen-symbol-icons.mjs
// Optical sizing and alignment: glyph bounds (stroke included) are measured in a browser; each icon gets its own
// square view box centred on its bounds, sized to its extent but at least 85 % of the largest glyph, so small glyphs
// are not lost and every icon sits optically centred in the card's icon slot.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const KINDS = ["function", "method", "class", "interface", "type", "enum", "external", "default"];

// ---------- Lucide: icon nodes from lucide-react (24 px grid) ----------
const LUCIDE = {
  function: "parentheses",
  method: "parentheses",
  class: "box",
  interface: "component",
  type: "diamond",
  enum: "list",
  external: "package",
  default: "circle-small",
};
const LUCIDE_DIR = path.join(ROOT, "webview-ui/node_modules/lucide-react/dist/esm/icons");
const num = (v) => Number(v);
function toPath(tag, a) {
  if (tag === "path") return a.d;
  if (tag === "circle") return `M${num(a.cx) - num(a.r)} ${a.cy}a${a.r} ${a.r} 0 1 0 ${2 * num(a.r)} 0a${a.r} ${a.r} 0 1 0 ${-2 * num(a.r)} 0Z`;
  if (tag === "ellipse") return `M${num(a.cx) - num(a.rx)} ${a.cy}a${a.rx} ${a.ry} 0 1 0 ${2 * num(a.rx)} 0a${a.rx} ${a.ry} 0 1 0 ${-2 * num(a.rx)} 0Z`;
  if (tag === "line") return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
  // Points are x,y pairs (space or comma separated): M x0 y0 L x1 y1 ... (P17-G.1c: pairs, not every number).
  if (tag === "polyline" || tag === "polygon") {
    const n = a.points.trim().split(/[\s,]+/);
    const pairs = [];
    for (let i = 0; i + 1 < n.length; i += 2) pairs.push(`${n[i]} ${n[i + 1]}`);
    return `M${pairs.join("L")}${tag === "polygon" ? "Z" : ""}`;
  }
  if (tag === "rect") {
    const x = num(a.x), y = num(a.y), w = num(a.width), h = num(a.height), r = Math.min(num(a.rx ?? 0), w / 2, h / 2);
    if (!r) return `M${x} ${y}h${w}v${h}h${-w}Z`;
    return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
  }
  throw new Error(`lucide: unsupported element ${tag}`);
}
const lucide = { viewBox: [0, 0, 24, 24], icons: {} };
for (const k of KINDS) {
  const src = fs.readFileSync(path.join(LUCIDE_DIR, `${LUCIDE[k]}.js`), "utf8");
  const m = src.match(/__iconNode = (\[[\s\S]*?\]);/);
  if (!m) throw new Error(`lucide: no icon node in ${LUCIDE[k]}`);
  const nodes = Function(`"use strict"; return ${m[1]};`)();
  lucide.icons[k] = nodes.map(([tag, a]) => ({ d: toPath(tag, a), mode: "stroke" }));
}

const sets = { lucide };

// ---------- optical size and alignment ----------
const PW = process.env.PLAYWRIGHT_CORE;
if (!PW) throw new Error("set PLAYWRIGHT_CORE to a playwright-core directory (used to measure glyph bounds)");
const { chromium } = await import(pathToFileURL(path.join(PW, "index.js")).href).then((m) => m.default ?? m);
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
const MIN_SHARE = 0.85;
const r3 = (n) => Math.round(n * 1000) / 1000;
for (const set of Object.values(sets)) {
  const [, , vw, vh] = set.viewBox;
  const strokeUnits = (1.85 * Math.max(vw, vh)) / 18;
  const boxes = await page.evaluate(({ icons, strokeUnits }) => {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    document.body.appendChild(svg);
    const out = {};
    for (const [k, parts] of Object.entries(icons)) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of parts) {
        const el = document.createElementNS(NS, "path");
        el.setAttribute("d", p.d);
        svg.appendChild(el);
        const b = el.getBBox();
        const pad = p.mode === "stroke" ? strokeUnits / 2 : 0;
        x0 = Math.min(x0, b.x - pad); y0 = Math.min(y0, b.y - pad);
        x1 = Math.max(x1, b.x + b.width + pad); y1 = Math.max(y1, b.y + b.height + pad);
        el.remove();
      }
      out[k] = { x0, y0, x1, y1 };
    }
    svg.remove();
    return out;
  }, { icons: set.icons, strokeUnits });
  const extent = (b) => Math.max(b.x1 - b.x0, b.y1 - b.y0);
  const largest = Math.max(...Object.values(boxes).map(extent));
  const icons = {};
  for (const [k, parts] of Object.entries(set.icons)) {
    const b = boxes[k];
    const side = Math.max(extent(b), MIN_SHARE * largest);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    icons[k] = { viewBox: [r3(cx - side / 2), r3(cy - side / 2), r3(side), r3(side)], parts };
  }
  set.icons = icons;
  delete set.viewBox;
}
await browser.close();
const out = path.join(ROOT, "webview-ui/src/webgl/symbolIconSets.ts");
fs.writeFileSync(
  out,
  `// Generated by scripts/gen-symbol-icons.mjs (P17-C.1). Do not edit by hand.
// Lucide icons (https://lucide.dev), ISC License, Copyright (c) Lucide Contributors.
export type IconPart = { d: string; mode: "stroke" | "fill"; alpha?: number };
export type SymbolIcon = { viewBox: number[]; parts: IconPart[] };
export type SymbolIconKind = ${KINDS.map((k) => JSON.stringify(k)).join(" | ")};
export const SYMBOL_ICONS: Record<SymbolIconKind, SymbolIcon> = ${JSON.stringify(sets.lucide.icons, null, 1)};
`,
);
console.log("wrote", out, Object.keys(sets.lucide.icons).length, "icons");
