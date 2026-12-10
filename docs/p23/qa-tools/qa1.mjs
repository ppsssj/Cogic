import { ctxInit, generate, sleep, linger } from "./dbg-common.mjs";
const { c, p, f, btn } = await ctxInit(1250, 330);
const errs = []; p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 160)); });
const S = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/qa-";
const m = async (tag) => {
  const r = await f.evaluate(() => {
    const g = window.__cogicWebglDebug.geometry(); const cv = document.querySelector("canvas")?.getBoundingClientRect();
    const roots = g.nodes.filter((n) => !n.parent); const xs = roots.map((n) => n.rect.x), ys = roots.map((n) => n.rect.y);
    const x2 = roots.map((n) => n.rect.x + n.rect.w), y2 = roots.map((n) => n.rect.y + n.rect.h);
    const b = { l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...x2), b: Math.max(...y2) };
    const vis = document.querySelector(".inspector")?.getBoundingClientRect();
    return { canvas: cv && [cv.x, cv.y, cv.width, cv.height].map(Math.round), bbox: Object.values(b).map(Math.round), vp: g.viewport, nodes: g.nodes.length, inspector: vis && [vis.x, vis.width].map(Math.round) };
  });
  const [cx, cy, cw, ch] = r.canvas; const [l, t, rr, bb] = r.bbox;
  r.offsetX = Math.round((l + rr) / 2 - (cx + cw / 2)); r.offsetY = Math.round((t + bb) / 2 - (cy + ch / 2));
  console.log(tag, JSON.stringify(r)); await p.screenshot({ path: S + tag + ".png" }); return r;
};
await generate(f); await sleep(9000); await m("gen-wait9");
await btn("Fit Graph", 600); await sleep(3000); await m("fit-after-wait");
await btn("Architecture Health", 800); await sleep(3000); await m("arch-enter");
await btn("Fit Graph", 600); await sleep(2500); await m("arch-fit");
await btn("Architecture Health", 800); await sleep(2500); await m("arch-exit");
console.log("errors", JSON.stringify(errs)); process.exit(0);
