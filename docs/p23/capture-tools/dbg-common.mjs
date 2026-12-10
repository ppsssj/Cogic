import { attach, cogicFrame, frameOffset, record, sleep } from "./cap.mjs";
import { glide, clickAt, linger } from "./show.mjs";
export { record, sleep, glide, clickAt, linger };
export async function ctxInit(x = 900, y = 760) {
  const c = await attach(9334), p = c.page, f = await cogicFrame(c);
  c.cursor = { x, y }; await p.mouse.move(x, y);
  const btn = async (name, ms = 650) => { const l = f.getByRole("button", { name, exact: true }).first(); await l.waitFor({ state: "visible", timeout: 10000 }); const b = await l.boundingBox(); if (!b) throw Error("Missing " + name); await clickAt(c, b.x + b.width / 2, b.y + b.height / 2, ms); };
  const point = async (name) => { const o = await frameOffset(c); const n = await f.evaluate((t) => window.__cogicWebglDebug.geometry().nodes.find((n) => n.title === t), name); if (!n) throw Error("Node not visible " + name); return { x: o.dx + n.rect.x + n.rect.w / 2, y: o.dy + n.rect.y + n.rect.h / 2 }; };
  return { c, p, f, btn, point };
}
export async function generate(f) {
  const g = f.getByRole("button", { name: "Generate", exact: true }); if (await g.count()) await g.click();
  for (let i = 0; i < 100; i++) { await sleep(200); if ((await f.evaluate(() => window.__cogicWebglDebug?.geometry().nodes.length ?? 0).catch(() => 0)) > 2) return; }
}
