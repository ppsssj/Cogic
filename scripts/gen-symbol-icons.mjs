// P17-C.1: generates webview-ui/src/webgl/symbolIconSets.ts, the candidate symbol icon sets for the WebGL cards.
//   codicon  VS Code Codicon symbol glyphs (filled outlines, CC BY 4.0), read from the codicon.ttf VS Code ships
//   lucide   Lucide (ISC), already a webview dependency, drawn as strokes
//   cogic    Cogic's own set on a 20 px grid, outline and semi-filled variants (defined below)
// Usage: PLAYWRIGHT_CORE=<playwright-core dir> node scripts/gen-symbol-icons.mjs <path to codicon.ttf>
// Optical size: each set's view box is cropped (about its grid centre) to its largest glyph, measured in a browser,
// so in every set the largest icon fills the icon box and sizes compare fairly across sets.
// Every set uses the same kinds; stroke sets share one stroke weight in screen pixels (STROKE_PX at 100 %).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TTF = process.argv[2];
if (!TTF || !fs.existsSync(TTF)) throw new Error("give the path to codicon.ttf");

const KINDS = ["function", "method", "class", "interface", "type", "enum", "external", "default", "file", "folder"];

// ---------- Codicon: minimal TrueType reader (cmap format 4, loca, simple glyf outlines) ----------
const CODICON = {
  function: 0xea8c, // symbol-method (VS Code shows functions with it too)
  method: 0xea8c,
  class: 0xeb5b, // symbol-class
  interface: 0xeb61, // symbol-interface
  type: 0xea92, // symbol-type-parameter
  enum: 0xea95, // symbol-enum
  external: 0xeb29, // package
  default: 0xeb63, // symbol-misc
  file: 0xea7b, // file
  folder: 0xea83, // folder
};

function readTtf(buf) {
  const u16 = (o) => buf.readUInt16BE(o);
  const i16 = (o) => buf.readInt16BE(o);
  const u32 = (o) => buf.readUInt32BE(o);
  const tables = {};
  for (let i = 0, n = u16(4); i < n; i++) {
    const o = 12 + i * 16;
    tables[buf.toString("latin1", o, o + 4)] = { off: u32(o + 8), len: u32(o + 12) };
  }
  const head = tables.head.off;
  const unitsPerEm = u16(head + 18);
  const longLoca = i16(head + 50) === 1;
  const hhea = tables.hhea.off;
  const ascender = i16(hhea + 4);
  const descender = i16(hhea + 6);
  // cmap: first format 4 subtable
  const cmap = tables.cmap.off;
  let f4 = -1;
  for (let i = 0, n = u16(cmap + 2); i < n; i++) {
    const so = cmap + u32(cmap + 4 + i * 8 + 4);
    if (u16(so) === 4) { f4 = so; break; }
  }
  if (f4 < 0) throw new Error("no cmap format 4");
  const segX2 = u16(f4 + 6);
  const ends = f4 + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
  const glyphIndex = (cp) => {
    for (let s = 0; s < segX2 / 2; s++) {
      const end = u16(ends + 2 * s), start = u16(starts + 2 * s);
      if (cp < start || cp > end) continue;
      const delta = i16(deltas + 2 * s), ro = u16(ranges + 2 * s);
      if (!ro) return (cp + delta) & 0xffff;
      const g = u16(ranges + 2 * s + ro + 2 * (cp - start));
      return g ? (g + delta) & 0xffff : 0;
    }
    return 0;
  };
  const loca = (g) => (longLoca ? u32(tables.loca.off + 4 * g) : 2 * u16(tables.loca.off + 2 * g));
  const glyphPath = (g) => {
    const start = tables.glyf.off + loca(g);
    if (loca(g + 1) === loca(g)) return "";
    const nc = i16(start);
    if (nc < 0) throw new Error(`composite glyph ${g}`);
    const endPts = [];
    for (let i = 0; i < nc; i++) endPts.push(u16(start + 10 + 2 * i));
    const nPts = endPts[nc - 1] + 1;
    let p = start + 10 + 2 * nc;
    p += 2 + u16(p); // instructions
    const flags = [];
    while (flags.length < nPts) {
      const f = buf[p++];
      flags.push(f);
      if (f & 8) { let r = buf[p++]; while (r--) flags.push(f); }
    }
    const xs = [], ys = [];
    let v = 0;
    for (const f of flags) { if (f & 2) { const d = buf[p++]; v += f & 16 ? d : -d; } else if (!(f & 16)) { v += i16(p); p += 2; } xs.push(v); }
    v = 0;
    for (const f of flags) { if (f & 4) { const d = buf[p++]; v += f & 32 ? d : -d; } else if (!(f & 32)) { v += i16(p); p += 2; } ys.push(v); }
    // y up -> y down, origin at the ascender
    const pt = (i) => ({ x: xs[i], y: ascender - ys[i], on: Boolean(flags[i] & 1) });
    const r = (n) => Math.round(n * 100) / 100;
    let d = "";
    let s0 = 0;
    for (const e of endPts) {
      const pts = [];
      for (let i = s0; i <= e; i++) pts.push(pt(i));
      s0 = e + 1;
      // start on an on-curve point (or the midpoint of two off-curve points)
      let k = pts.findIndex((q) => q.on);
      let first;
      if (k < 0) { first = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2, on: true }; k = 0; } else first = pts[k];
      const seq = [...pts.slice(k + (pts[k] === first ? 1 : 0)), ...pts.slice(0, k + (pts[k] === first ? 1 : 0))];
      d += `M${r(first.x)} ${r(first.y)}`;
      let prevOff = null;
      for (const q of seq) {
        if (q.on) {
          d += prevOff ? `Q${r(prevOff.x)} ${r(prevOff.y)} ${r(q.x)} ${r(q.y)}` : `L${r(q.x)} ${r(q.y)}`;
          prevOff = null;
        } else {
          if (prevOff) { const mx = (prevOff.x + q.x) / 2, my = (prevOff.y + q.y) / 2; d += `Q${r(prevOff.x)} ${r(prevOff.y)} ${r(mx)} ${r(my)}`; }
          prevOff = q;
        }
      }
      d += prevOff ? `Q${r(prevOff.x)} ${r(prevOff.y)} ${r(first.x)} ${r(first.y)}Z` : "Z";
    }
    return d;
  };
  return { unitsPerEm, ascender, descender, glyphIndex, glyphPath };
}

const font = readTtf(fs.readFileSync(TTF));
const codicon = { viewBox: [0, 0, font.unitsPerEm, font.ascender - font.descender], stroke: null, icons: {} };
for (const k of KINDS) {
  const g = font.glyphIndex(CODICON[k]);
  if (!g) throw new Error(`codicon: no glyph for ${k}`);
  codicon.icons[k] = [{ d: font.glyphPath(g), mode: "fill" }];
}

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
  file: "file-code",
  folder: "folder",
};
const LUCIDE_DIR = path.join(ROOT, "webview-ui/node_modules/lucide-react/dist/esm/icons");
const num = (v) => Number(v);
function toPath(tag, a) {
  if (tag === "path") return a.d;
  if (tag === "circle") return `M${num(a.cx) - num(a.r)} ${a.cy}a${a.r} ${a.r} 0 1 0 ${2 * num(a.r)} 0a${a.r} ${a.r} 0 1 0 ${-2 * num(a.r)} 0Z`;
  if (tag === "ellipse") return `M${num(a.cx) - num(a.rx)} ${a.cy}a${a.rx} ${a.ry} 0 1 0 ${2 * num(a.rx)} 0a${a.rx} ${a.ry} 0 1 0 ${-2 * num(a.rx)} 0Z`;
  if (tag === "line") return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
  if (tag === "polyline" || tag === "polygon") return `M${a.points.trim().split(/\s+/).join("L")}${tag === "polygon" ? "Z" : ""}`;
  if (tag === "rect") {
    const x = num(a.x), y = num(a.y), w = num(a.width), h = num(a.height), r = Math.min(num(a.rx ?? 0), w / 2, h / 2);
    if (!r) return `M${x} ${y}h${w}v${h}h${-w}Z`;
    return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
  }
  throw new Error(`lucide: unsupported element ${tag}`);
}
const lucide = { viewBox: [0, 0, 24, 24], stroke: "uniform", icons: {} };
for (const k of KINDS) {
  const src = fs.readFileSync(path.join(LUCIDE_DIR, `${LUCIDE[k]}.js`), "utf8");
  const m = src.match(/__iconNode = (\[[\s\S]*?\]);/);
  if (!m) throw new Error(`lucide: no icon node in ${LUCIDE[k]}`);
  const nodes = Function(`"use strict"; return ${m[1]};`)();
  lucide.icons[k] = nodes.map(([tag, a]) => ({ d: toPath(tag, a), mode: "stroke" }));
}

// ---------- Cogic: 20 px grid, round caps/joins; semi-filled adds a tonal fill to one part ----------
// Optical sizes: shapes span about 14-15 units of 20 so weights read alike; tonal fills at 28 % of the stroke colour.
const T = 0.35;
const cogicParts = {
  function: { s: ["M7.2 3.4C4.4 5.8 4.4 14.2 7.2 16.6", "M12.8 3.4C15.6 5.8 15.6 14.2 12.8 16.6"], dot: [10, 10, 1.7], tone: "M8.6 6.2H11.4A1.4 1.4 0 0 1 12.8 7.6V12.4A1.4 1.4 0 0 1 11.4 13.8H8.6A1.4 1.4 0 0 1 7.2 12.4V7.6A1.4 1.4 0 0 1 8.6 6.2Z" },
  // a method is a function owned by a class: same glyph, the caption and its place in the class card tell them apart
  method: null,
  class: { s: ["M10 2.9L13.7 9H6.3Z", "M3.6 11.6H8.9V16.9H3.6Z", "M16.6 14.25A2.65 2.65 0 1 1 11.3 14.25A2.65 2.65 0 1 1 16.6 14.25Z"], tone: "M3.6 11.6H8.9V16.9H3.6Z" },
  interface: { s: ["M17.2 10A4.4 4.4 0 1 1 8.4 10A4.4 4.4 0 1 1 17.2 10Z", "M2.8 10H8.4"], tone: "M17.2 10A4.4 4.4 0 1 1 8.4 10A4.4 4.4 0 1 1 17.2 10Z" },
  type: { s: ["M10 2.8L17.2 10L10 17.2L2.8 10Z"], dot: [10, 10, 1.7], tone: "M10 2.8L17.2 10L10 17.2L2.8 10Z" },
  enum: { s: ["M8.2 5.2H16.6", "M8.2 10H16.6", "M8.2 14.8H16.6"], dots: [[4.4, 5.2, 1.35], [4.4, 10, 1.35], [4.4, 14.8, 1.35]] },
  external: { s: ["M15.8 11.6V15.4A1.4 1.4 0 0 1 14.4 16.8H4.6A1.4 1.4 0 0 1 3.2 15.4V5.6A1.4 1.4 0 0 1 4.6 4.2H8.4", "M11.6 3.2H16.8V8.4", "M16.8 3.2L9.6 10.4"] },
  default: { s: ["M14 10A4 4 0 1 1 6 10A4 4 0 1 1 14 10Z"], tone: "M14 10A4 4 0 1 1 6 10A4 4 0 1 1 14 10Z" },
  file: { s: ["M5 2.8H11.4L15.4 6.8V16.2A1 1 0 0 1 14.4 17.2H6A1 1 0 0 1 5 16.2Z", "M11.2 2.8V7H15.4", "M7.8 10.4H12.6", "M7.8 13.4H11"], tone: "M11.2 2.8V7H15.4Z" },
  folder: { s: ["M2.8 5.4A1.2 1.2 0 0 1 4 4.2H7.7L9.5 6.1H16A1.2 1.2 0 0 1 17.2 7.3V14.8A1.2 1.2 0 0 1 16 16H4A1.2 1.2 0 0 1 2.8 14.8Z"], tone: "M2.8 5.4A1.2 1.2 0 0 1 4 4.2H7.7L9.5 6.1H16A1.2 1.2 0 0 1 17.2 7.3V8.2H2.8Z" },
};
const circle = ([cx, cy, r]) => `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
function cogic(semi) {
  const set = { viewBox: [0, 0, 20, 20], stroke: "uniform", icons: {} };
  for (const k of KINDS) {
    const p = cogicParts[k] ?? cogicParts.function;
    const parts = [];
    if (semi && p.tone) parts.push({ d: p.tone, mode: "fill", alpha: T });
    for (const d of p.s) parts.push({ d, mode: "stroke" });
    if (p.dot) parts.push({ d: circle(p.dot), mode: "fill" });
    for (const dot of p.dots ?? []) parts.push({ d: circle(dot), mode: "fill" });
    set.icons[k] = parts;
  }
  return set;
}

const sets = { codicon, lucide, cogic: cogic(false), cogicSemi: cogic(true) };

// ---------- optical size: crop each set's view box to its largest glyph (stroke included) ----------
const PW = process.env.PLAYWRIGHT_CORE;
if (!PW) throw new Error("set PLAYWRIGHT_CORE to a playwright-core directory (used to measure glyph bounds)");
const { chromium } = await import(pathToFileURL(path.join(PW, "index.js")).href).then((m) => m.default ?? m);
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
for (const set of Object.values(sets)) {
  const [vx, vy, vw, vh] = set.viewBox;
  const strokeUnits = set.stroke ? (1.85 * Math.max(vw, vh)) / 18 : 0;
  const boxes = await page.evaluate(({ set, strokeUnits }) => {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    document.body.appendChild(svg);
    const out = {};
    for (const [k, parts] of Object.entries(set.icons)) {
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
  }, { set, strokeUnits });
  const cx = vx + vw / 2, cy = vy + vh / 2;
  // half extent about the grid centre, so glyphs keep their place in the grid
  const half = Math.max(...Object.values(boxes).flatMap((b) => [cx - b.x0, b.x1 - cx, cy - b.y0, b.y1 - cy]));
  const r = (n) => Math.round(n * 1000) / 1000;
  set.viewBox = [r(cx - half), r(cy - half), r(2 * half), r(2 * half)];
}
await browser.close();
const out = path.join(ROOT, "webview-ui/src/webgl/symbolIconSets.ts");
fs.writeFileSync(
  out,
  `// Generated by scripts/gen-symbol-icons.mjs (P17-C.1 icon candidates). Do not edit by hand.
// codicon: VS Code Codicon glyphs, CC BY 4.0 (https://github.com/microsoft/vscode-codicons). lucide: Lucide, ISC
// (https://lucide.dev). cogic: Cogic's own set.
export type IconPart = { d: string; mode: "stroke" | "fill"; alpha?: number };
export type IconSet = { viewBox: number[]; stroke: "uniform" | null; icons: Record<SymbolIconKind, IconPart[]> };
export type SymbolIconKind = ${KINDS.map((k) => JSON.stringify(k)).join(" | ")};
export const ICON_SETS: Record<string, IconSet> = ${JSON.stringify(sets, null, 1)};
`,
);
console.log("wrote", out, Object.fromEntries(Object.entries(sets).map(([n, s]) => [n, Object.keys(s.icons).length])));
