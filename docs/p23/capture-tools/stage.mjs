// Clean staging for showcase capture: one source editor on the left, Cogic on the right (wide), no sidebar/panel/activity bar.
import { attach, command, cogicFrame, sleep } from "./cap.mjs";
import { MON } from "./monitor.mjs";
const file = process.argv[2] ?? "checkout.ts";
const leftPx = Number(process.argv[3] ?? 520);
const ctx = await attach(9334), page = ctx.page;
await command(ctx, "View: Close All Editors"); await sleep(600);
const vis = (sel) => page.locator(sel).first().isVisible().catch(() => false);
if (await vis(".part.sidebar")) { await page.keyboard.press("Control+b"); await sleep(400); }
if (await vis(".part.panel")) { await page.keyboard.press("Control+j"); await sleep(400); }
await page.keyboard.press("Control+p"); await sleep(400); await page.keyboard.type(file, { delay: 40 }); await sleep(900); await page.keyboard.press("Enter"); await sleep(1500);
await command(ctx, "Cogic: Open Editor Panel"); await sleep(3000);
const f = await cogicFrame(ctx, 30000);
// drag the sash between the groups so the graph gets most of the screen
const sash = page.locator(".monaco-workbench .editor-group-container, .monaco-sash.vertical").first();
const sashes = await page.locator(".monaco-sash.vertical").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }; }));
const big = sashes.filter((s) => s.h > 400 && s.x > 200 && s.x < 1700).sort((a, b) => b.h - a.h)[0];
if (big) { await page.mouse.move(big.x, big.y); await page.mouse.down(); await page.mouse.move(leftPx, big.y, { steps: 12 }); await page.mouse.up(); await sleep(800); }
await f.evaluate(MON);
console.log("sashes", JSON.stringify(sashes), "dragged", Boolean(big), await page.evaluate(() => [innerWidth, innerHeight]));
await page.mouse.move(1200, 600); ctx.cursor = { x: 1200, y: 600, down: false };
await page.screenshot({ path: "stage.png" });
process.exit(0);
