import { attach, cogicFrame, frameOffset, sleep } from "./cap.mjs";
import { clickAt, linger } from "./show.mjs";
const c = await attach(9334); const f = await cogicFrame(c); c.cursor = { x: 1250, y: 330 };
const btns = await f.evaluate(() => [...document.querySelectorAll(".inspector button")].map((b) => { const r = b.getBoundingClientRect(); return { t: (b.getAttribute("aria-label") || b.title || b.innerText || "").trim().slice(0, 40), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), exp: b.getAttribute("aria-expanded") }; }));
console.log(JSON.stringify(btns.filter((b) => /param|flow/i.test(b.t) || b.exp !== null)));
const t = btns.find((b) => /param flow/i.test(b.t));
const o = await frameOffset(c);
if (t) { await clickAt(c, o.dx + t.x + t.w / 2, o.dy + t.y + t.h / 2, 700); await linger(1500); }
await c.page.mouse.move(1250, 330); await sleep(500);
await c.page.screenshot({ path: "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/param-flow.png" });
console.log((await f.locator(".inspector").innerText()).replace(/\s+/g, " ").slice(0, 500)); process.exit(0);
