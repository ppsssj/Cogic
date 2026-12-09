import { ctxInit, generate, linger, clickAt, sleep } from "./dbg-common.mjs";
const { c, p, f, btn } = await ctxInit(1250, 330);
const SD = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/";
await generate(f); await sleep(2000);
const hi = f.locator(`button[title="Hide Inspector (I)"]`); if (await hi.count()) { const b = await hi.boundingBox(); await clickAt(c, b.x + b.width / 2, b.y + b.height / 2, 600); await linger(800); }
await btn("Fit Graph", 500); await linger(1200);
await btn("Download", 700); await linger(1200);
await p.screenshot({ path: SD + "export-menu.png" });
console.log((await f.evaluate(() => [...document.querySelectorAll('[role="menuitem"], .downloadMenu button')].map((b) => b.innerText.trim().slice(0, 60)))).join(" | "));
await p.keyboard.press("Escape"); process.exit(0);
