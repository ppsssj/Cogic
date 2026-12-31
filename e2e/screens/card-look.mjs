// Symbol card expression check: which of the intended expressions a plain code card is drawn with, in every state where it can be on screen, on both renderers and across builds.
// The intended expressions are two: the default card (caption row above the name, full size) and the Focus Detail card. A third, the Compact card of the global File / Folder layer
// (caption row left out), must never be applied to a card that is shown as a Symbol (decision of 8ec3259: cardLevelOf, focusDetailApplies, hideSecondaryText, codeLabelState).
// Measures the real renderers (React Flow DOM; WebGL's own state flags); changes nothing.
//   node e2e/screens/card-look.mjs --builds base=C:/dev/cogic-q2base,q2=C:/dev/Cogic[,x=<folder>] --out <dir> [--src <project src>] [--root Layout.tsx] [--depth 3]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openCogic, resourceGuard, sleep } from "./session.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
// builds: tag=folder[:webgl|:reactflow] (all renderers when no suffix); e.g. base=C:/dev/cogic-q2base,old=C:/dev/x:webgl
const BUILDS = opt("builds", "").split(",").filter(Boolean).map((x) => { const [tag, ...rest] = x.split("="); const v = rest.join("="); const m = /^(.*?)(?::(webgl|reactflow))?$/.exec(v); return [tag, m[1], m[2] ? [m[2]] : ["webgl", "reactflow"]]; });
const OUT = path.resolve(opt("out", path.join(HERE, "..", "..", "out", "card-look")));
const SRC = path.resolve(opt("src", path.join(HERE, "fixtures", "dense", "src")));
const ROOT = opt("root", "Layout.tsx"), DEPTH = opt("depth", "3");

/** In the page: for every plain code card on screen, how it is drawn. */
function measure(isRf) {
  if (!isRf) {
    const g = window.__cogicWebglDebug.geometry();
    const cards = g.nodes.filter((n) => n.kind === "code" && !(n.children?.length) && n.alpha > 0).map((n) => ({ title: n.title, h: Math.round(n.rect.h), w: Math.round(n.rect.w), nameScale: n.nameScale, secondaryHidden: n.secondaryHidden }));
    return { zoom: g.viewport.zoom, lod: g.labelState.lod, labelState: g.labelState, cards };
  }
  const root = document.querySelector(".canvasFlow");
  const rf = document.querySelector(".react-flow");
  const attr = (el, a) => (el ? el.getAttribute(a) : null);
  const cards = [...document.querySelectorAll(".react-flow__node-code")].filter((el) => !el.querySelector(".cgChildList")).map((el) => {
    const r = el.getBoundingClientRect(), t = el.querySelector(".cgNodeTitle")?.getBoundingClientRect(), s = el.querySelector(".cgNodeSub"), sr = s?.getBoundingClientRect();
    return { title: el.querySelector(".cgNodeTitle")?.textContent ?? "", h: Math.round(r.height), w: Math.round(r.width),
      titleTop: t ? +((t.top - r.top) / r.height).toFixed(3) : null, titleBottomGap: t ? +((r.bottom - t.bottom) / r.height).toFixed(3) : null,
      subVisible: s ? getComputedStyle(s).visibility !== "hidden" : false, subTop: sr ? +((sr.top - r.top) / r.height).toFixed(3) : null };
  });
  const mm = /matrix\(([^)]+)\)/.exec(getComputedStyle(document.querySelector(".react-flow__viewport")).transform);
  const css = (el, v) => (el ? getComputedStyle(el).getPropertyValue(v).trim() : "");
  return { zoom: mm ? Number(mm[1].split(",")[0]) : null, lod: root?.dataset.semanticLod ?? null,
    flags: { d2: root?.classList.contains("canvasFlow--d2") || rf?.classList.contains("canvasFlow--d2") || false, labelScale: attr(rf, "data-label-scale") ?? root?.dataset.labelScale ?? null, cardLabelScale: root?.dataset.cardLabelScale ?? attr(rf, "data-card-label-scale"), cardSecondaryOff: root?.dataset.cardSecondaryOff ?? attr(rf, "data-card-secondary-off"), secondaryOff: root?.dataset.secondaryOff ?? attr(rf, "data-secondary-off"), cgLabelScale: css(rf, "--cg-label-scale"), cgCardLabelScale: css(root, "--cg-card-label-scale") || css(rf, "--cg-card-label-scale") },
    cards };
}

const g = await resourceGuard();
console.log("resources", JSON.stringify({ freeMb: g.freeMb, cpu: g.cpu, others: g.others }));
if (!g.ok) { console.log("REFUSED", g.problems.join("; ")); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const result = {};
for (const [tag, ext, renderers] of BUILDS) {
  for (const renderer of renderers) {
    const isRf = renderer === "reactflow";
    const s = await openCogic({ extensionPath: path.resolve(ext), workspaceSrc: SRC, outDir: path.join(OUT, `${tag}-${renderer}`), renderer, rootFile: ROOT, depth: DEPTH });
    const rec = { build: tag, renderer, steps: [] };
    try {
      const snap = async (label) => { const m = await s.frame.evaluate(measure, isRf); rec.steps.push({ label, ...m }); await s.shot(label).catch(() => {}); return m; };
      // zoom in or out (whichever way the target lies) until `done(state)`
      const goTo = async (want, done) => { let st = await s.state(); for (let i = 0; i < 60 && !done(st); i++) { await s.wheel((st.zoom ?? 0) > want ? 120 : -120, { at: [0.5, 0.5] }); st = await s.state(); } return st; };
      await snap("fit");
      // 1. the File layer: a group click shows its cards (the D2 case of 8ec3259): the cards are Symbols, so they must not be compact
      let st = await s.state();
      for (let i = 0; i < 60 && st.lod !== "file"; i++) { await s.wheel(st.lod === "folder" ? -120 : 120, { at: [0.5, 0.5] }); st = await s.state(); }
      rec.fileLayerZoom = st.zoom; rec.fileLayerReached = st.lod === "file";
      await snap("file-layer-before-show");
      if (st.lod === "file") {
        const raw = await s.frame.evaluate((rf) => {
          if (!rf) { const g = window.__cogicWebglDebug.geometry(); return g.nodes.filter((n) => n.kind === "file" && n.header).map((n) => ({ title: n.title, rect: n.header })); }
          return [...document.querySelectorAll(".react-flow__node-fileGroup")].map((el) => { const r = el.getBoundingClientRect(); return { title: el.getAttribute("data-id") ?? "", rect: { x: r.left + 20, y: r.top + 6, w: 80, h: 30 } }; });
        }, isRf);
        const target = raw.find((x) => x.title.includes("Layout") || x.title.includes("App")) ?? raw[0];
        if (target) { const fb = await (await s.frame.frameElement()).boundingBox(); await s.page.mouse.click(fb.x + target.rect.x + target.rect.w / 2, fb.y + target.rect.y + target.rect.h / 2, { delay: 80 }); await sleep(2500); }
        await snap("file-layer-group-shown");
      }
      // 2. the Symbol layer at three zooms (from wherever the camera is, in either direction)
      for (const want of [0.6, 1.0, 1.55]) {
        await goTo(want, (x) => x.lod === "symbol" && Math.abs((x.zoom ?? 0) / want - 1) < 0.12);
        await snap(`zoom-${want}`);
      }
    } catch (e) { rec.error = String(e).slice(0, 300); }
    result[`${tag}-${renderer}`] = rec;
    console.log(tag, renderer, rec.error ? "ERROR " + rec.error : rec.steps.map((x) => `${x.label}: lod ${x.lod} zoom ${x.zoom?.toFixed(2)} cards ${x.cards.length}`).join(" | "));
    await s.close(); await sleep(3000);
  }
}
fs.writeFileSync(path.join(OUT, "card-look.json"), JSON.stringify(result, null, 2));
console.log("written", path.join(OUT, "card-look.json"));
