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
// P25: Generate and Fit Graph happen before recording, so the first frame already shows the whole, centred graph.
{ const g0 = await f.getByRole("button", { name: "Generate", exact: true }).boundingBox();
  await page.mouse.click(g0.x + g0.width / 2, g0.y + g0.height / 2);
  for (let i = 0; i < 100; i++) { await sleep(100); if ((await geo().catch(() => ({ nodes: [] }))).nodes?.length) break; }
  await sleep(1500);
  const fit0 = await f.locator('button[title="Fit Graph"]').boundingBox(); await page.mouse.click(fit0.x + fit0.width / 2, fit0.y + fit0.height / 2); await sleep(1800);
  await page.mouse.move(330, 560); ctx.cursor = { x: 330, y: 560 }; }
const rec = record(ctx, "hero-p25");
await sleep(500);
await glide(ctx, 430, 640, 900); await linger(250);                         // glancing over the class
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
// double-click priceCart() ??its source in the editor
row = await member("CheckoutService", "priceCart");
// The Inspector narrowed the canvas: pan like a user (drag the empty canvas) until the row is comfortably in view.
for (let k = 0; k < 4 && (!row || !(await onCanvas(row.x, row.y, 40))); k++) {
  const cb = await canvas();
  const want = { x: cb.x + cb.width * 0.5, y: cb.y + cb.height * 0.5 };
  let dx = want.x - row.x, dy = want.y - row.y;
  dx = Math.max(-cb.width * 0.6, Math.min(cb.width * 0.6, dx)); dy = Math.max(-cb.height * 0.6, Math.min(cb.height * 0.6, dy));
  const p = await emptyPoint({ x: cb.x + cb.width / 2 - dx / 2, y: cb.y + cb.height / 2 - dy / 2 });
  if (!p) break;
  dx = Math.max(cb.x + 20 - p.x, Math.min(dx, cb.x + cb.width - 20 - p.x)); dy = Math.max(cb.y + 20 - p.y, Math.min(dy, cb.y + cb.height - 20 - p.y));
  await glide(ctx, p.x, p.y, 700); await sleep(120);
  await drag(ctx, dx, dy, 1100, cb);
  await linger(450);
  o = await frameOffset(ctx);
  row = await member("CheckoutService", "priceCart");
  log.push(["pan to row", Math.round(dx), Math.round(dy)]);
}
if (!row || !(await onCanvas(row.x, row.y))) throw new Error("priceCart row not on canvas after the Inspector opened");
await dblclickAt(ctx, row.x, row.y, 700);
await linger(250);
await glide(ctx, 320, 720, 700); await linger(700);                         // reading the method
log.push(["code read", rec.now()]);
// done with the Inspector for now: close it (more room for the graph)
const hi = await f.locator('button[title="Hide Inspector (I)"]').boundingBox();
if (hi) { await clickAt(ctx, hi.x + hi.width / 2, hi.y + hi.height / 2, 700); await linger(300); }
o = await frameOffset(ctx);
// back to the graph: follow the relations down to the pricing functions (drag the canvas)
{ const box = await canvas(); await glide(ctx, box.x + box.width * 0.5, box.y + box.height * 0.5, 650); await zoomGesture(ctx, 1100, 1200, { stepDelta: 16 }); await linger(400); }
const biv = await bringIntoView("calculateSubtotal", 0.5, 0.48, { ms: 1400, maxDrags: 6 });
log.push(["panned", biv, rec.now()]);
await linger(300);
// double-click calculateSubtotal ??subtotal.ts
let cs = await node("calculateSubtotal");
if (!(await onCanvas(cs.px + cs.rect.w / 2, cs.py + 14))) throw new Error("calculateSubtotal not on canvas");
await dblclickAt(ctx, cs.px + Math.min(cs.rect.w / 2, 90), cs.py + Math.min(14, cs.rect.h / 2), 700);
await linger(250);
await glide(ctx, 340, 160, 700); await linger(700);                        // reading the implementation
log.push(["subtotal read", rec.now(), JSON.stringify(await node("applyDiscount").then((n) => n && [Math.round(n.px), Math.round(n.py)]))]);
// Ctrl+click applyDiscount: both functions' relations together
// a short zoom out on the canvas to see the neighbours again (selecting re-frames the camera tightly)
{ const b2 = await canvas(); await glide(ctx, b2.x + b2.width * 0.5, b2.y + b2.height * 0.5, 700); await zoomGesture(ctx, 520, 800, { stepDelta: 13 }); await linger(250); }
log.push(["neighbours", await canvas().then((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]), ...(await Promise.all(["applyDiscount", "estimateShipping", "addTax", "calculateSubtotal"].map(async (re) => { const n = await node(re); return n ? `${re}@${Math.round(n.px)},${Math.round(n.py)},${Math.round(n.rect.w)}` : `${re}:none`; })))]);
let es = null;
for (const re of ["applyDiscount", "estimateShipping", "addTax"]) { const n = await node(re); if (n && (await onCanvas(n.px + 30, n.py + 12, 30))) { es = n; break; } }
if (es) {
  await clickAt(ctx, es.px + Math.min(es.rect.w / 2, 90), es.py + Math.min(14, es.rect.h / 2), 1000, { modifiers: ["Control"] });
  await linger(1400);
  log.push(["union", es.title, await f.evaluate(() => document.querySelector("[class*='ocusBar']")?.textContent?.replace(/\s+/g, " ").trim() ?? null), rec.now()]);
}
// step back: Esc, then zoom out through the levels
await page.keyboard.press("Escape"); await linger(300);
b = await canvas();
await glide(ctx, b.x + b.width * 0.45, b.y + b.height * 0.45, 700);
await zoomGesture(ctx, 2200, 2300, { stepDelta: 16, until: async () => (await level()) === "folder" });
await linger(1200);
log.push(["out", await level(), rec.now()]);
// and back in on the app folder
const app = await node("^app$");
if (app) await glide(ctx, app.px + app.rect.w * 0.5, app.py + app.rect.h * 0.55, 750);
await zoomGesture(ctx, -1400, 1600, { stepDelta: 16, until: async () => { const c = await node("CheckoutService"); return Boolean(c && c.rect.w >= 150); } });
await linger(1300);
log.push(["back in", await level(), rec.now()]);
const r = await rec.stop(300);
console.log(JSON.stringify({ ...r, log }));
done();
