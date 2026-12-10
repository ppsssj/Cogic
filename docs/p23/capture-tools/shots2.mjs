import { ctxInit, generate, linger, glide, clickAt, sleep } from "./dbg-common.mjs";
import { zoomGesture } from "./show.mjs";
const { c, p, f, btn } = await ctxInit(1250, 330);
const SD = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/";
await generate(f); await sleep(2500);
const geo = () => f.evaluate(() => window.__cogicWebglDebug.geometry());
const node = async (re) => (await geo()).nodes.find((n) => new RegExp(re).test(n.title));
let n = await node("printInvoice");
await glide(c, n.rect.x + n.rect.w / 2, n.rect.y + n.rect.h / 2, 800);
await zoomGesture(c, -1500, 1600, { stepDelta: 16, until: async () => { const k = await node("printInvoice"); return Boolean(k && k.rect.w >= 230); } });
await linger(700);
const si = f.locator('button[title="Show Inspector (I)"]'); if (await si.count()) { const b = await si.boundingBox(); await clickAt(c, b.x + b.width / 2, b.y + b.height / 2, 600); await linger(900); }
const an = f.getByText("Analysis", { exact: true }).first(); const ab = await an.boundingBox(); await clickAt(c, ab.x + ab.width / 2, ab.y + ab.height / 2, 600); await linger(900);
const exp = await f.evaluate(() => [...document.querySelectorAll(".inspector button")].map((b) => { const r = b.getBoundingClientRect(); return { t: (b.getAttribute("aria-label") || b.title || b.innerText || "").trim(), x: r.x + r.width / 2, y: r.y + r.height / 2 }; }).filter((b) => /^Expand ANALYSIS|^Expand .*DIAG/i.test(b.t)));
console.log(JSON.stringify(exp));
const { frameOffset } = await import("./cap.mjs"); const o = await frameOffset(c);
if (exp[0]) { await clickAt(c, o.dx + exp[0].x, o.dy + exp[0].y, 600); await linger(1200); }
await p.mouse.move(1250, 760); c.cursor = { x: 1250, y: 760 }; await sleep(500);
await p.screenshot({ path: SD + "diagnostics.png" });
console.log((await f.locator(".inspector").innerText()).replace(/\s+/g, " ").slice(0, 600));
process.exit(0);
