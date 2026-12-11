import { attach, command, cogicFrame, sleep } from "./cap.mjs";
import { MON } from "./monitor.mjs";
const ctx = await attach(9334), page = ctx.page;
await page.mouse.click(553, 52); await sleep(500);
await page.keyboard.press("Control+k"); await page.keyboard.press("w"); await sleep(1200);
const sashes = await page.locator(".monaco-sash.vertical").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }; }));
console.log(JSON.stringify(sashes));
const big = sashes.filter((s) => s.h > 400 && s.x > 250 && s.x < 700).sort((a,b)=>a.x-b.x)[0];
if (big) { await page.mouse.move(big.x, big.y); await page.mouse.down(); await page.mouse.move(Number(process.argv[2] ?? 520), big.y, { steps: 12 }); await page.mouse.up(); await sleep(800); }
const f = await cogicFrame(ctx, 30000); await f.evaluate(MON);
await page.mouse.move(1200, 600);
await page.screenshot({ path: "stage2.png" });
process.exit(0);
