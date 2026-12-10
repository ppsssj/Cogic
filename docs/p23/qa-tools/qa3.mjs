import { ctxInit, generate, sleep } from "./dbg-common.mjs";
const { c, p, f, btn } = await ctxInit(1250, 330);
const errs = []; p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); }); p.on("pageerror", (e) => errs.push("PAGEERR " + String(e).slice(0, 200)));
const S = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/qa-";
await p.keyboard.press("Control+k"); await p.keyboard.press("Control+t"); await sleep(900); await p.keyboard.type("Dark Modern", { delay: 30 }); await sleep(500); await p.keyboard.press("Enter"); await sleep(1500);
await generate(f); await sleep(2000);
// rapid mixed input: wheel storm, level buttons, generate, fit, architecture toggle
for (let i = 0; i < 25; i++) { await p.mouse.move(1100, 500); await p.mouse.wheel(0, i % 2 ? 240 : -240); await sleep(15); }
for (const b of ["Folders, relations aggregated between them", "Symbols with their signatures", "Files, relations aggregated between them"]) { await f.locator(`button[aria-label="${b}"], button[title="${b}"]`).first().click({ timeout: 2000 }).catch(() => {}); await sleep(80); }
await btn("Fit Graph", 100); await btn("Architecture Health", 100); await btn("Architecture Health", 100); await btn("Generate", 100); await btn("Fit Graph", 100);
await sleep(4000);
const hb = await f.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); return { n: g.nodes.length, vp: g.viewport }; });
console.log("after storm", JSON.stringify(hb));
await p.screenshot({ path: S + "storm.png" });
// narrow: shrink Cogic group
const sashes = await p.locator(".monaco-sash.vertical").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }; }));
const big = sashes.filter((s) => s.h > 400 && s.x > 200 && s.x < 1700).sort((a, b) => b.h - a.h)[0];
await p.mouse.move(big.x, big.y); await p.mouse.down(); await p.mouse.move(1380, big.y, { steps: 10 }); await p.mouse.up(); await sleep(1500);
await p.screenshot({ path: S + "narrow.png" });
const sel = await f.evaluate(() => { const bs = [...document.querySelectorAll(".toolbar button, header button")].map((b) => { const r = b.getBoundingClientRect(); return [b.getAttribute("aria-label") || b.title || b.innerText.slice(0,12), Math.round(r.x), Math.round(r.width)]; }); return { w: innerWidth, bs: bs.filter((b) => b[1] + b[2] > innerWidth || b[1] < 0) }; });
console.log("narrow overflow", JSON.stringify(sel));
console.log("errors", JSON.stringify(errs)); process.exit(0);
