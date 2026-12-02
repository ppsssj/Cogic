// P18-C1 diagnostic: what happens to the Cogic webview on a member-row click and a Ctrl+click (demo, Symbol level).
import { attach, cogicFrame, sleep, done } from "./cap.mjs";
const ctx = await attach(Number(process.env.CDP_PORT ?? 9340));
const page = ctx.page;
const tabs = () => page.evaluate(() => [...document.querySelectorAll(".tab")].map((t) => `${t.textContent.trim()}${t.classList.contains("active") ? "*" : ""}`));
let f = await cogicFrame(ctx);
const rows = () => f.evaluate(() => window.__cogicWebglDebug.geometry().nodes.flatMap((n) => n.children.map((c) => ({ t: c.title, r: c.rect }))));
const log = [];
log.push({ step: "start", tabs: await tabs(), frames: page.frames().length });
await f.locator('.viewOption[data-view="symbol"]').click(); await sleep(1200);
await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1200);
const a = (await rows()).find((x) => /priceCart/.test(x.t));
log.push({ step: "rows", a: a?.t, rect: a?.r });
await page.mouse.click(a.r.x + Math.min(40, a.r.w * 0.3), a.r.y + a.r.h / 2); await sleep(1500);
log.push({ step: "after click", tabs: await tabs(), frameAlive: await f.evaluate(() => true).catch((e) => String(e).slice(0, 80)) });
try {
  const b = (await rows()).find((x) => /placeOrder/.test(x.t));
  log.push({ step: "second row", b: b?.t, rect: b?.r });
  await page.keyboard.down("Control"); await page.mouse.click(b.r.x + Math.min(40, b.r.w * 0.3), b.r.y + b.r.h / 2); await page.keyboard.up("Control"); await sleep(1500);
  log.push({ step: "after ctrl+click", tabs: await tabs(), frameAlive: await f.evaluate(() => true).catch((e) => String(e).slice(0, 80)) });
} catch (e) { log.push({ step: "error", e: String(e).slice(0, 200), tabs: await tabs().catch(() => null) }); }
console.log(JSON.stringify(log, null, 1));
done();
