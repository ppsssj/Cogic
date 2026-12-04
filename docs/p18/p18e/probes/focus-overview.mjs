// C3: Focus a collapsed file group, zoom out below the overview threshold, then count drawn related / context badges.
export default async ({ page, f, ctx, frameOffset, sleep }) => {
  const suffix = process.env.FOCUS_SUFFIX ?? "/config.ts";
  const target = await f.evaluate((suffix) => {
    const g = window.__cogicWebglDebug.geometry().nodes.find((n) => n.kind !== "code" && n.header && n.collapsed && n.id.toLowerCase().replace(/:0$/, "").endsWith(suffix));
    return g ? { x: g.rect.x + g.rect.w / 2, y: g.rect.y + g.rect.h * 0.7, id: g.id } : null;
  }, suffix);
  if (!target) return { error: "no group " + suffix };
  const o = await frameOffset(ctx);
  await page.mouse.click(target.x + o.dx, target.y + o.dy); await sleep(2200);
  const c = await f.evaluate(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(c.x + o.dx, c.y + o.dy);
  for (let i = 0; i < 14; i++) { const z = await f.evaluate(() => window.__cogicWebglDebug.geometry().viewport.zoom); if (z < 0.45) break; await page.mouse.wheel(0, 240); await sleep(200); }
  await sleep(1200);
  const r = await f.evaluate(() => {
    const z = window.__cogicWebglDebug.geometry().viewport.zoom;
    const b = window.__cogicWebglDebug.labels().filter((l) => l.badge);
    const rel = b.filter((l) => (l.focusRelated ?? 0) > 0), ctxb = b.filter((l) => !((l.focusRelated ?? 0) > 0));
    return { zoom: +z.toFixed(3), badges: b.length, related: rel.length, relatedZoomHidden: rel.filter((l) => l.zoomHidden).length, relatedDrawn: rel.filter((l) => !l.covered).length, relatedDeclutterHidden: rel.filter((l) => l.covered && !l.zoomHidden).length, context: ctxb.length, contextDrawn: ctxb.filter((l) => !l.covered).length };
  });
  if (process.env.FOCUS_SHOT) { const rr = await f.evaluate(() => document.querySelector(".canvasFlow")?.getBoundingClientRect().toJSON()); await page.screenshot({ path: process.env.FOCUS_SHOT, clip: { x: rr.x + o.dx, y: rr.y + o.dy, width: rr.width, height: rr.height } }); }
  await page.keyboard.press("Escape"); await sleep(800);
  return r;
};
