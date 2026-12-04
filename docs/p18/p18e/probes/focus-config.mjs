// Focus a collapsed file group (FOCUS_SUFFIX, default "/config.ts") by clicking its body; dump badge alpha / mute /
// focus state, screenshot (FOCUS_SHOT), then Escape.
export default async ({ page, f, ctx, frameOffset, sleep }) => {
  const suffix = process.env.FOCUS_SUFFIX ?? "/config.ts";
  const target = await f.evaluate((suffix) => {
    const D = window.__cogicWebglDebug; const geo = D.geometry();
    const g = geo.nodes.find((n) => n.kind !== "code" && n.header && n.collapsed && n.id.toLowerCase().replace(/:0$/, "").endsWith(suffix));
    return g ? { x: g.rect.x + g.rect.w / 2, y: g.rect.y + g.rect.h * 0.7, id: g.id } : null;
  }, suffix);
  if (!target) return { error: "no group " + suffix };
  const o = await frameOffset(ctx);
  await page.mouse.click(target.x + o.dx, target.y + o.dy); await sleep(2000);
  const labels = await f.evaluate(() => window.__cogicWebglDebug.labels());
  const badges = labels.filter((l) => l.badge);
  const related = badges.filter((l) => (l.focusRelated ?? 0) > 0);
  const summary = {
    target: target.id, badges: badges.length, related: related.length,
    relatedDim: related.filter((l) => l.alpha < 0.9).map((l) => ({ edge: l.edgeId.slice(0, 160), alpha: l.alpha, muted: l.muted, count: l.count })),
    relatedMuted: related.filter((l) => l.muted).length,
    alphaOfRelated: [...new Set(related.map((l) => Math.round(l.alpha * 100) / 100))],
    alphaOfContext: [...new Set(badges.filter((l) => l.focusRelated === 0).map((l) => Math.round(l.alpha * 100) / 100))],
  };
  if (process.env.FOCUS_SHOT) {
    const r = await f.evaluate(() => document.querySelector(".canvasFlow")?.getBoundingClientRect().toJSON());
    await page.screenshot({ path: process.env.FOCUS_SHOT, clip: { x: r.x + o.dx, y: r.y + o.dy, width: r.width, height: r.height } });
  }
  await page.keyboard.press("Escape"); await sleep(900);
  return summary;
};
