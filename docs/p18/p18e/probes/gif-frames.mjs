// frames for a short review GIF: the pointer moves onto an edge (hover outline + tooltip), clicks, the detail opens
import fs from "node:fs";
export default async ({ page, f, ctx, frameOffset, sleep }) => {
  const DIR = process.env.FRAMES; fs.mkdirSync(DIR, { recursive: true });
  const o = await frameOffset(ctx);
  const pt = await f.evaluate(() => {
    const D = window.__cogicWebglDebug; const cr = document.querySelector("canvas").getBoundingClientRect();
    for (let y = cr.top + cr.height * 0.3; y < cr.bottom - 40; y += 3) for (let x = cr.left + cr.width * 0.25; x < cr.right - 120; x += 3) { const h = D.hitAt(x, y); if (h.type === "edge" && h.id.startsWith("aggregate:") && !h.others?.length && document.elementFromPoint(x, y) === document.querySelector("canvas")) return { x, y }; }
    return null;
  });
  if (!pt) return { error: "no point" };
  const clip = await page.evaluate(() => { const e = [...document.querySelectorAll(".editor-group-container")].pop(); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  let n = 0; const shot = async () => page.screenshot({ path: `${DIR}/f${String(n++).padStart(3, "0")}.png`, clip });
  const sx = pt.x - 160, sy = pt.y - 90;
  await page.mouse.move(sx + o.dx, sy + o.dy); await sleep(300); await shot();
  for (let k = 1; k <= 10; k++) { await page.mouse.move(sx + (pt.x - sx) * k / 10 + o.dx, sy + (pt.y - sy) * k / 10 + o.dy); await sleep(80); await shot(); }
  for (let k = 0; k < 6; k++) { await sleep(120); await shot(); }
  await page.mouse.click(pt.x + o.dx, pt.y + o.dy);
  for (let k = 0; k < 12; k++) { await sleep(150); await shot(); }
  return { frames: n, clip };
};
