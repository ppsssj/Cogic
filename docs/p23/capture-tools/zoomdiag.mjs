import { ctxInit, glide, sleep, linger } from "./dbg-common.mjs";
import { frameOffset } from "./cap.mjs";
const { c, p, f } = await ctxInit(1250, 330);
const SD = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/";
const geo = () => f.evaluate(() => window.__cogicWebglDebug.geometry());
let n = (await geo()).nodes.find((x) => /printInvoice/.test(x.title));
console.log("before", Math.round(n.rect.w), JSON.stringify((await geo()).viewport));
const o = await frameOffset(c);
await glide(c, o.dx + n.rect.x + n.rect.w * 0.6, o.dy + n.rect.y + n.rect.h / 2, 800);
for (let i = 0; i < 40; i++) { await p.mouse.wheel(0, -120); await sleep(40); n = (await geo()).nodes.find((x) => /printInvoice/.test(x.title)); if (n.rect.w >= 250) break; }
await sleep(1200);
n = (await geo()).nodes.find((x) => /printInvoice/.test(x.title)); console.log("after", Math.round(n.rect.w), Math.round(n.rect.x), Math.round(n.rect.y));
await p.mouse.move(1250, 760); await sleep(400);
await p.screenshot({ path: SD + "diagnostics.png" }); process.exit(0);
