// P17-DOCS-R2 hero (cogic-demo.gif): a developer opens Cogic on checkout.ts, takes in the overview, zooms into the
// CheckoutService class, selects priceCart() (its relations stay), reads the Inspector, double-clicks into the code,
// drags along the relations to the pricing functions, double-clicks calculateSubtotal (its source), Ctrl+clicks
// estimateShipping (combined focus), zooms out through File to Folder, and back into the app folder.
import { attach, cogicFrame, frameOffset, record, sleep, done } from "./cap.mjs";
import { glide, clickAt, dblclickAt, drag, zoomGesture, linger } from "./show.mjs";
const ctx = await attach();
const page = ctx.page;
const f = await cogicFrame(ctx);
const level = () => f.evaluate(() => document.querySelector(".viewControl")?.getAttribute("data-applied-level") ?? null);
const geo = () => f.evaluate(() => window.__cogicWebglDebug.geometry());
const canvas = () => f.locator(".canvasFlow").boundingBox();
let o = await frameOffset(ctx);
const node = async (re) => { const g = await geo(); const n = g.nodes.find((x) => new RegExp(re).test(x.title)); return n ? { ...n, px: n.rect.x + o.dx, py: n.rect.y + o.dy } : null; };
const member = async (cls, re) => { const n = await node(cls); const c = n?.children.find((x) => new RegExp(re).test(x.title)); return c ? { x: c.rect.x + o.dx + Math.min(60, c.rect.w * 0.35), y: c.rect.y + o.dy + c.rect.h / 2, w: c.rect.w } : null; };
const onCanvas = async (x, y, m = 12) => { const b = await canvas(); return x > b.x + m && x < b.x + b.width - m && y > b.y + m && y < b.y + b.height - m; };
const emptyPoint = async (prefer) => {
  const b = await canvas(); const cands = [];
  for (let gy = 0.08; gy < 0.95; gy += 0.06) for (let gx = 0.06; gx < 0.95; gx += 0.06) cands.push({ x: b.x + b.width * gx, y: b.y + b.height * gy });
  cands.sort((p, q) => Math.hypot(p.x - prefer.x, p.y - prefer.y) - Math.hypot(q.x - prefer.x, q.y - prefer.y));
  // As the harness's pan: a drag may start anywhere except on a code card, a member row, a label or a group header
  // (group backgrounds pan the canvas).
  const kinds = Object.fromEntries((await geo()).nodes.map((n) => [n.id, n.kind]));
  for (const p of cands) {
    const h = await f.evaluate(([a, c]) => window.__cogicWebglDebug.hitAt(a, c), [p.x - o.dx, p.y - o.dy]);
    const top = await f.evaluate(([a, c]) => document.elementFromPoint(a, c)?.tagName, [p.x - o.dx, p.y - o.dy]);
    if (top !== "CANVAS") continue;
    if (!h || !h.id || (h.type === "node" && kinds[h.id] && kinds[h.id] !== "code")) return p;
  }
  return null;
};
/** Drag the canvas (up to `maxDrags` natural drags) until the card matching `re` sits near (fx, fy) of the canvas. */
const bringIntoView = async (re, fx, fy, { ms = 1200, maxDrags = 3 } = {}) => {
  for (let k = 0; k < maxDrags; k++) {
    const n = await node(re); const b = await canvas();
    if (!n) return false;
    const want = { x: b.x + b.width * fx, y: b.y + b.height * fy };
    let dx = want.x - (n.px + Math.min(n.rect.w, 200) / 2), dy = want.y - (n.py + Math.min(n.rect.h, 60) / 2);
    if (Math.hypot(dx, dy) < 50) return true;
    // one drag covers at most 70 % of the canvas
    const lim = (v, m) => Math.max(-m, Math.min(m, v));
    dx = lim(dx, b.width * 0.7); dy = lim(dy, b.height * 0.7);
    const p = await emptyPoint({ x: b.x + b.width / 2 - dx / 2, y: b.y + b.height / 2 - dy / 2 });
    if (!p) return false;
    // keep the end of the drag inside the canvas
    dx = Math.max(b.x + 20 - p.x, Math.min(dx, b.x + b.width - 20 - p.x));
    dy = Math.max(b.y + 20 - p.y, Math.min(dy, b.y + b.height - 20 - p.y));
    await glide(ctx, p.x, p.y, 700); await sleep(120);
    await drag(ctx, dx, dy, ms, b);
    await linger(350);
  }
  return true;
};
const log = [];

// ---- start state (not recorded): checkout.ts at the top, no graph, Inspector hidden, nothing selected
while (await page.locator(".tab", { hasText: /^(subtotal|shipping|discount|tax)\.ts/ }).count()) {
  await page.locator(".tab", { hasText: /^(subtotal|shipping|discount|tax)\.ts/ }).first().click(); await sleep(200);
  await page.keyboard.press("Control+F4"); await sleep(400);
}
await page.locator(".tab", { hasText: "checkout.ts" }).first().click(); await sleep(300);
await page.mouse.click(300, 420); await sleep(200); await page.keyboard.press("Control+Home"); await sleep(300);
const showI = f.locator('button[title="Show Inspector (I)"]');
if (await showI.count()) { await showI.first().click(); await sleep(500); }

const hideI = f.locator('button[title="Hide Inspector (I)"]');
if (await hideI.count()) { await hideI.first().click(); await sleep(500); }
await f.locator('select[aria-label="Graph depth"]').selectOption({ label: "1 · direct" }); await sleep(300);
await f.locator('.viewOption[data-view="auto"]').click(); await sleep(300);
await page.mouse.move(330, 560); ctx.cursor = { x: 330, y: 560 };
await sleep(800);


// ---- recording
const rec = record(ctx, "shots-tmp");
await sleep(500);
await glide(ctx, 430, 640, 900); await linger(250);                         // glancing over the class
const gen = await f.getByRole("button", { name: "Generate", exact: true }).boundingBox();
await clickAt(ctx, gen.x + gen.width / 2, gen.y + gen.height / 2, 1000);    // Generate
for (let i = 0; i < 60; i++) { await sleep(100); if ((await geo().catch(() => ({ nodes: [] }))).nodes?.length) break; }
o = await frameOffset(ctx);
await linger(1000);                                                          // the overview
log.push(["generated", await level(), rec.now()]);
// into the app folder: zoom on checkout.ts (the class sits in its right half)
const file = await node("^checkout\\.ts$");
await glide(ctx, file.px + file.rect.w * 0.62, file.py + file.rect.h * 0.5, 800);
await zoomGesture(ctx, -2000, 2000, { stepDelta: 16, until: async () => { const c = await node("CheckoutService"); return Boolean(c && c.rect.w >= 175); } });
await linger(300);
log.push(["zoomed", await level(), rec.now()]);
// centre the class with a short drag if it is not comfortably in view
let b;
// select priceCart(): its relations stay, everything else fades
let row = await member("CheckoutService", "priceCart");
await clickAt(ctx, row.x, row.y, 650);
await linger(900);
log.push(["priceCart selected", rec.now()]);
// open the Inspector and read it
const si = await f.locator('button[title="Show Inspector (I)"]').boundingBox();
await clickAt(ctx, si.x + si.width / 2, si.y + si.height / 2, 700);
await linger(350);
o = await frameOffset(ctx);
const ins = await f.locator(".inspector").boundingBox();
await glide(ctx, ins.x + ins.width * 0.4, ins.y + ins.height * 0.6, 650); await linger(700);
log.push(["inspector read", rec.now()]);

import fs from "node:fs";
const SD = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/"; fs.mkdirSync(SD, { recursive: true });
await page.mouse.move(1250, 330); ctx.cursor = { x: 1250, y: 330 }; await linger(500);
await page.screenshot({ path: SD + "inspector.png" });
const pf = f.getByText("PARAM FLOW", { exact: false }).first();
if (await pf.count()) { const b = await pf.boundingBox(); await clickAt(ctx, b.x + 40, b.y + b.height / 2, 700); await linger(1500); }
await page.mouse.move(1250, 330); ctx.cursor = { x: 1250, y: 330 }; await linger(500);
await page.screenshot({ path: SD + "param-flow.png" });
console.log((await f.locator(".inspector").innerText()).replace(/\s+/g, " ").slice(0, 900));
await rec.stop(100); done();
