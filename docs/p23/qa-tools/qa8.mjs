import { ctxInit, generate, sleep } from "./dbg-common.mjs";
const { c, p, f, btn } = await ctxInit(1250, 330);
const errs = []; p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
const SD = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/qa8-";
await generate(f); await sleep(2000); await btn("Fit Graph", 300); await sleep(1200); await btn("Fit Graph", 300); await sleep(1200);
const info = async (t) => { const r = await f.evaluate(() => { const i = document.querySelector(".inspector")?.getBoundingClientRect(); const cv = document.querySelector("canvas")?.getBoundingClientRect(); const sc = document.documentElement.scrollWidth > innerWidth; return { insp: i && [i.x, i.y, i.width, i.height].map(Math.round), canvas: cv && [cv.x, cv.y, cv.width, cv.height].map(Math.round), hscroll: sc, vp: window.__cogicWebglDebug.geometry().viewport }; }); console.log(t, JSON.stringify(r)); };
await info("default");
const si = f.locator('button[title="Show Inspector (I)"]'); if (await si.count()) { await si.click(); await sleep(1200); }
await info("inspector open");
const hb = await f.evaluate(() => [...document.querySelectorAll(".inspector button")].slice(0, 6).map((b) => [b.getAttribute("aria-label"), b.title, b.className.slice(0, 40)]));
console.log(JSON.stringify(hb));
const open = async () => { const g = f.locator(".inspector button").nth(2); await g.click(); await sleep(700); };
for (const label of ["Left", "Bottom", "Right"]) {
  await open();
  const opt = f.locator(".inspectorMenuOption", { hasText: new RegExp("^" + label) }).first();
  console.log(label, "option", await opt.count());
  if (await opt.count()) { await opt.click(); await sleep(1500); await p.keyboard.press("Escape"); await sleep(600); await info("placement " + label); await p.screenshot({ path: SD + label + ".png" }); }
}
console.log("errors", JSON.stringify(errs)); process.exit(0);
