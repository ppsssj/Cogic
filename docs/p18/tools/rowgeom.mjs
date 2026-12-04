// P18-A: zoom onto the class card and report its border, its member rows and the ends of edges that touch it (screen px).
import { attach, cogicFrame, frameOffset, sleep, done } from "./cap.mjs";
const ctx = await attach(Number(process.env.CDP_PORT ?? 9338));
const f = await cogicFrame(ctx);
const o = await frameOffset(ctx);
const CLS = process.env.CLS ?? "Circle";
let g = await f.evaluate(() => window.__cogicWebglDebug.geometry());
let c = g.nodes.find((n) => n.kind === "code" && new RegExp(`class ${CLS}$`).test(n.title));
await ctx.page.mouse.move(c.rect.x + c.rect.w / 2 + o.dx, c.rect.y + c.rect.h / 2 + o.dy);
for (let i = 0; i < 40; i++) { await ctx.page.mouse.wheel(0, -60); await sleep(70); g = await f.evaluate(() => window.__cogicWebglDebug.geometry()); c = g.nodes.find((n) => n.kind === "code" && new RegExp(`class ${CLS}$`).test(n.title)); if (c.rect.w >= Number(process.env.W ?? 320)) break; }
await sleep(900);
g = await f.evaluate(() => window.__cogicWebglDebug.geometry());
c = g.nodes.find((n) => n.kind === "code" && new RegExp(`class ${CLS}$`).test(n.title));
const card = c.drawn ?? c.rect;
const r = (v) => Math.round(v * 10) / 10;
const rows = c.children.map((k) => ({ title: k.title, left: r(k.rect.x), right: r(k.rect.x + k.rect.w), top: r(k.rect.y), bottom: r(k.rect.y + k.rect.h) }));
const ends = [];
for (const e of g.edges) {
  if (!e.points.length) continue;
  for (const [which, p] of [["start", e.points[0]], ["end", e.points[e.points.length - 1]]]) {
    if (p.x >= card.x - 4 && p.x <= card.x + card.w + 4 && p.y >= card.y - 4 && p.y <= card.y + card.h + 4) {
      const row = rows.find((k) => p.y >= k.top - 0.5 && p.y <= k.bottom + 0.5);
      ends.push({ edge: e.id.slice(-60), which, x: r(p.x), y: r(p.y), row: row?.title ?? (p.y < (rows[0]?.top ?? Infinity) ? "(header area)" : "(between rows)"), dxFromRowEdge: row ? r(Math.min(Math.abs(p.x - row.left), Math.abs(p.x - row.right))) : null, dxFromCardBorder: r(Math.min(Math.abs(p.x - card.x), Math.abs(p.x - (card.x + card.w)))) });
    }
  }
}
if (process.env.SHOT) { const b = await f.locator(".canvasFlow").boundingBox(); await ctx.page.mouse.move(b.x + b.width - 5, b.y + b.height - 5); await sleep(300); await ctx.page.screenshot({ path: process.env.SHOT, clip: { x: b.x, y: b.y, width: b.width, height: b.height } }); }
console.log(JSON.stringify({ zoom: g.viewport.zoom, card: { left: r(card.x), right: r(card.x + card.w), top: r(card.y), bottom: r(card.y + card.h) }, rows, ends }, null, 1));
done();
