import { ctxInit, generate, sleep } from "./dbg-common.mjs";
const { c, p, f, btn } = await ctxInit(1250, 330);
const errs = []; p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
const D = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/exp/";
await generate(f); await sleep(2500); await btn("Fit Graph", 400); await sleep(1200); await btn("Fit Graph", 400); await sleep(1500);
const vp0 = await f.evaluate(() => window.__cogicWebglDebug.geometry().viewport);
for (const [label, name] of [["JSON export", "a.json"], ["SVG snapshot", "a.svg"], ["JPG snapshot", "a.jpg"]]) {
  await btn("Download", 500); await sleep(500);
  await f.getByText(label, { exact: true }).first().click(); await sleep(2500);
  const qi = p.locator(".quick-input-widget input.input").first();
  const vis = await qi.isVisible().catch(() => false); console.log(label, "dialog", vis);
  if (vis) { await qi.fill(D + name); await sleep(300); await p.keyboard.press("Enter"); await sleep(1200); await p.keyboard.press("Enter").catch(() => {}); }
  await sleep(2500);
}
const vp1 = await f.evaluate(() => window.__cogicWebglDebug.geometry().viewport);
console.log("vp before/after", JSON.stringify(vp0), JSON.stringify(vp1));
await p.screenshot({ path: "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/qa6-screen.png" });
console.log("errors", JSON.stringify(errs)); process.exit(0);
