// Where the name, the caption and the icon sit inside a plain Symbol card: the vertical centres, measured from the PIXELS the renderer drew (a clipped screenshot of the card),
// not from state flags. Both renderers, a zoom sweep, short / medium / very long names. Measures and photographs; changes nothing.
//   node e2e/screens/card-ycenters.mjs --extension <folder> --out <dir> [--zooms 0.3,0.45,0.6,0.8,1,1.55,2.2]
// Per card: card height, the caption band (when drawn), the name band, the icon band, each as a fraction of the card height (0 = top, 1 = bottom; 0.5 = the card's centre).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openCogic, resourceGuard, sleep } from "./session.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const EXT = path.resolve(opt("extension", path.join(HERE, "..", "..")));
const OUT = path.resolve(opt("out", path.join(HERE, "..", "..", "out", "card-ycenters")));
const ZOOMS = opt("zooms", "0.3,0.45,0.6,0.8,1,1.55,2.2").split(",").map(Number);
// webgl-pinned: WebGL with the View menu pinned to Symbol, so that a long name is seen at the low zooms where the caption row is left out and the name cannot be enlarged
const RUNS = (opt("renderer", "") ? [opt("renderer")] : ["webgl", "reactflow", "webgl-pinned"]).map((r) => ({ name: r, renderer: r.replace("-pinned", ""), pin: r.endsWith("-pinned") }));
const SRC = path.join(HERE, "fixtures", "cardlook", "src");

/** In the page: the plain code cards (title, rect in the webview's pixels) and the state the renderer says it is in. */
function cards(isRf) {
  if (!isRf) {
    const g = window.__cogicWebglDebug.geometry();
    return { zoom: g.viewport.zoom, lod: g.labelState.lod, code: g.labelState.code, cards: g.nodes.filter((n) => n.kind === "code" && !(n.children?.length) && n.alpha > 0).map((n) => ({ title: n.title, rect: n.rect, nameScale: n.nameScale, secondaryHidden: n.secondaryHidden })) };
  }
  const root = document.querySelector(".canvasFlow"), rf = document.querySelector(".react-flow");
  const mm = /matrix\(([^)]+)\)/.exec(getComputedStyle(document.querySelector(".react-flow__viewport")).transform);
  return { zoom: mm ? Number(mm[1].split(",")[0]) : null, lod: root?.dataset.semanticLod ?? null,
    flags: { labelScale: rf?.getAttribute("data-label-scale"), secondaryOff: rf?.getAttribute("data-secondary-off"), cardSecondaryOff: root?.dataset.cardSecondaryOff ?? rf?.getAttribute("data-card-secondary-off"), cgLabelScale: getComputedStyle(rf).getPropertyValue("--cg-label-scale").trim(), cgCardLabelScale: getComputedStyle(root).getPropertyValue("--cg-card-label-scale").trim() },
    cards: [...document.querySelectorAll(".react-flow__node-code")].map((el) => { const r = el.getBoundingClientRect(); const sub = el.querySelector(".cgNodeSub"); return { title: el.querySelector(".cgNodeTitle")?.textContent ?? "", rect: { x: r.left, y: r.top, w: r.width, h: r.height }, subVisible: sub ? getComputedStyle(sub).visibility !== "hidden" : false }; }) };
}

/** In the page: decode a PNG of one card and find the horizontal bands of ink in the icon zone and in the text zone. */
async function analyse({ b64, zoom }) {
  const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  const W = c.width, H = c.height, d = x.getImageData(0, 0, W, H).data;
  const lum = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const bg = lum((Math.floor(H / 2) * W + (W - 10)) * 4);                       // the card's own surface, from an empty spot at the right edge
  const ink = (px, py) => Math.abs(lum((py * W + px) * 4) - bg) > 38;
  const z = Math.max(0.01, zoom);
  const iconX0 = Math.max(2, Math.floor(9 * z)), iconX1 = Math.floor(33 * z);   // the icon sits in the left padding (left 12, size 18, plus the 3 px border)
  const textX0 = Math.floor(42 * z), textX1 = W - Math.max(6, Math.floor(10 * z));
  const bands = (x0, x1) => {
    const out = []; let cur = null;
    for (let y = Math.max(2, Math.floor(3 * z)); y < H - Math.max(2, Math.floor(3 * z)); y++) {
      let has = false; for (let px = x0; px < x1 && !has; px++) if (ink(px, y)) has = true;
      if (has) { if (!cur) cur = [y, y]; else cur[1] = y; } else if (cur) { out.push(cur); cur = null; }
    }
    if (cur) out.push(cur);
    // merge bands closer than 2 px (an accent mark or a descender)
    const m = []; for (const b of out) { if (m.length && b[0] - m[m.length - 1][1] <= 2) m[m.length - 1][1] = b[1]; else m.push([...b]); }
    return m;
  };
  const f = (b) => b && { top: +(b[0] / H).toFixed(3), bottom: +((b[1] + 1) / H).toFixed(3), centre: +(((b[0] + b[1] + 1) / 2) / H).toFixed(3) };
  const tb = bands(textX0, textX1), ib = bands(iconX0, iconX1);
  return { H, W, text: tb.map(f), icon: ib.map(f) };
}

const g = await resourceGuard();
console.log("resources", JSON.stringify({ freeMb: g.freeMb, cpu: g.cpu, others: g.others }));
if (!g.ok) { console.log("REFUSED", g.problems.join("; ")); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const result = {};
for (const { name: runName, renderer, pin } of RUNS) {
  const isRf = renderer === "reactflow";
  const s = await openCogic({ extensionPath: EXT, workspaceSrc: SRC, outDir: path.join(OUT, runName), renderer, rootFile: "cards.ts", depth: "1" });
  if (pin) { await s.setView("Symbol"); await sleep(1500); }
  const rec = [];
  try {
    const fb = await (await s.frame.frameElement()).boundingBox();
    const cb = await s.canvas.boundingBox();
    const view = { x: cb.x - fb.x, y: cb.y - fb.y, w: cb.width, h: cb.height };
    for (const want of (pin ? [0.3, 0.45, 0.62] : ZOOMS)) {
      for (let i = 0; i < 70; i++) {
        const st = await s.state();
        if (Math.abs((st.zoom ?? 0) / want - 1) < 0.08) break;
        const m = await s.frame.evaluate(cards, isRf);
        const mid = m.cards.find((c) => c.title.includes("medium")) ?? m.cards[0];
        const at = mid ? [Math.min(0.95, Math.max(0.05, (mid.rect.x + mid.rect.w / 2 - view.x) / view.w)), Math.min(0.95, Math.max(0.05, (mid.rect.y + mid.rect.h / 2 - view.y) / view.h))] : [0.5, 0.5];
        await s.wheel((st.zoom ?? 0) > want ? 120 : -120, { at });
      }
      await sleep(600);
      const m = await s.frame.evaluate(cards, isRf);
      const step = { want, zoom: m.zoom, lod: m.lod, flags: m.flags ?? null, code: m.code ?? null, cards: [] };
      for (const c of m.cards) {
        const inside = c.rect.x >= view.x && c.rect.y >= view.y && c.rect.x + c.rect.w <= view.x + view.w && c.rect.y + c.rect.h <= view.y + view.h;
        const entry = { title: c.title.replace(/^function /, "").slice(0, 28), h: Math.round(c.rect.h), w: Math.round(c.rect.w), inView: inside, nameScale: c.nameScale ?? null, secondaryHidden: c.secondaryHidden ?? null, subVisible: c.subVisible ?? null };
        if (inside) {
          const png = await s.page.screenshot({ clip: { x: fb.x + c.rect.x, y: fb.y + c.rect.y, width: c.rect.w, height: c.rect.h } });
          Object.assign(entry, await s.frame.evaluate(analyse, { b64: png.toString("base64"), zoom: m.zoom }));
          if (c.title.includes("medium") || c.title.includes("long") || c.title.includes("Long")) fs.writeFileSync(path.join(OUT, `${runName}-z${want}-${c.title.replace(/\W/g, "").slice(0, 10)}.png`), png);
        }
        step.cards.push(entry);
      }
      rec.push(step);
      console.log(renderer, "zoom", want, "->", m.zoom?.toFixed(2), m.lod, step.cards.map((c) => `${c.title.slice(0, 8)}:${c.text ? JSON.stringify(c.text.map((b) => b.centre)) : "off-screen"}/icon ${c.icon ? c.icon.map((b) => b.centre) : "-"}`).join(" | "));
      await s.shot(`z${want}`).catch(() => {});
    }
  } catch (e) { console.log("ERROR", renderer, String(e).slice(0, 300)); }
  result[runName] = rec;
  await s.close(); await sleep(3000);
}
fs.writeFileSync(path.join(OUT, "card-ycenters.json"), JSON.stringify(result, null, 2));
console.log("written", path.join(OUT, "card-ycenters.json"));
