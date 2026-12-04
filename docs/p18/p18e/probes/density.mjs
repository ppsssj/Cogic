// P18-E follow-up C: per level, at the fit view and after zooming to >= 0.6: drawn badges (D2, as built), the D0 set
// (simulated in screen space with the shipped declutter rule: headers + badges by selected, count), ink share of the
// canvas, badges whose text is < 6 px on screen, and the placement pass count (C4).
export default async ({ page, f, ctx, frameOffset, sleep }) => {
  const out = {};
  const measure = () => f.evaluate(() => {
    const D = window.__cogicWebglDebug; const geo = D.geometry(); const vp = geo.viewport; const cr = document.querySelector("canvas").getBoundingClientRect();
    const S = (l) => ({ x: l.x * vp.zoom + vp.x, y: l.y * vp.zoom + vp.y, w: l.w * vp.zoom, h: l.h * vp.zoom });
    const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const inView = (r) => r.x + r.w / 2 > 0 && r.x - r.w / 2 < cr.width && r.y + r.h / 2 > 0 && r.y - r.h / 2 < cr.height;
    const headers = geo.nodes.filter((n) => n.kind !== "code" && n.header).map((n) => ({ x: n.header.x - cr.left, y: n.header.y - cr.top, w: n.header.w, h: n.header.h }));
    const badges = D.labels().filter((l) => l.badge).map((l) => { const s = S(l); return { l, box: { x: s.x - s.w / 2, y: s.y - s.h / 2, w: s.w, h: s.h }, c: s }; }).filter((b) => inView(b.box));
    const taken = [...headers]; const d0 = [];
    for (const b of [...badges].sort((a, c) => Number(Boolean(c.l.selected)) - Number(Boolean(a.l.selected)) || (c.l.count ?? 0) - (a.l.count ?? 0))) { if (!b.l.selected && taken.some((t) => over(b.box, t))) continue; taken.push(b.box); d0.push(b); }
    const d2 = badges.filter((b) => !b.l.covered);
    const ink = (list) => +(list.reduce((s, b) => s + b.box.w * b.box.h, 0) / (cr.width * cr.height)).toFixed(4);
    const textPx = 10 * vp.zoom;
    return { zoom: +vp.zoom.toFixed(3), textPx: +textPx.toFixed(1), inView: badges.length, D0: { drawn: d0.length, ink: ink(d0), illegible: textPx < 6 ? d0.length : 0 }, D2: { drawn: d2.length, ink: ink(d2), illegible: textPx < 6 ? d2.filter((b) => !(b.l.selected || (b.l.focusRelated ?? 0) > 0)).length : 0, zoomHidden: badges.filter((b) => b.l.zoomHidden).length }, sameAsD0: JSON.stringify(d0.map((b) => b.l.edgeId).sort()) === JSON.stringify(d2.map((b) => b.l.edgeId).sort()), passes: window.__cogicWebglStats?.labelPlacement?.passes ?? null };
  });
  for (const view of (process.env.DVIEWS ?? "symbol,file,folder").split(",")) {
    await f.locator(`.viewOption[data-view="${view}"]`).click(); await sleep(1500);
    await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1800);
    const fit = await measure();
    const c = await f.evaluate(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const o = await frameOffset(ctx);
    await page.mouse.move(c.x + o.dx, c.y + o.dy);
    for (let i = 0; i < 12; i++) { const z = await f.evaluate(() => window.__cogicWebglDebug.geometry().viewport.zoom); if (z >= 0.62) break; await page.mouse.wheel(0, -240); await sleep(200); }
    await sleep(900);
    const near = await measure();
    out[view] = { fit, near, passStable: fit.passes === near.passes };
    if (process.env.DSHOTS) { const r = await f.evaluate(() => document.querySelector(".canvasFlow")?.getBoundingClientRect().toJSON()); await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1500); await page.screenshot({ path: `${process.env.DSHOTS}-${view}.png`, clip: { x: r.x + o.dx, y: r.y + o.dy, width: r.width, height: r.height } }); }
  }
  return out;
};
