// P18-E source navigation: select the App -> Button relation, open its two recorded use sites and a declaration,
// and read where the editor went (status bar "Ln x, Col y" and the active tab).
export default async ({ page, f, ctx, frameOffset, sleep }) => {
  const checks = []; const check = (name, pass, detail) => checks.push({ name, pass: Boolean(pass), detail });
  const o = await frameOffset(ctx);
  const SH = process.env.SHOTDIR;
  const where0 = async () => ({ pos: (await page.locator(".statusbar-item[id*='selection'], .statusbar-item a[aria-label^='Ln'], [id='status.editor.selection']").first().innerText().catch(() => "")).trim(), tab: (await page.locator(".tab.active .label-name").first().innerText().catch(() => "")).trim() });
  const where = async () => { for (let i = 0; i < 10; i++) { const w = await where0(); if (w.pos) return w; await sleep(300); } return where0(); };
  const pt = await f.evaluate(() => {
    const D = window.__cogicWebglDebug; const cr = document.querySelector("canvas").getBoundingClientRect();
    for (let y = cr.top + 20; y < cr.bottom - 20; y += 2) for (let x = cr.left + 20; x < cr.right - 80; x += 2) { const h = D.hitAt(x, y); if (h.type === "edge" && /calls:.*App.*->.*Button/.test(h.id) && !h.others?.length) return { x, y, id: h.id }; }
    return null;
  });
  if (!pt) return { checks, error: "no App -> Button edge point", routes: await f.evaluate(() => window.__cogicWebglDebug.routes().map((r) => r.id)) };
  await page.mouse.click(pt.x + o.dx, pt.y + o.dy); await sleep(1200);
  const sites = await f.locator(".panel--aggregate [data-site]").evaluateAll((els) => els.map((e) => e.getAttribute("data-site")));
  check("JSX relation lists its two use sites", sites.length === 2, { sites });
  if (SH) await page.screenshot({ path: `${SH}/source-nav-detail.png` });
  for (let i = 0; i < sites.length; i++) {
    await f.locator(".panel--aggregate [data-site]").nth(i).click(); await sleep(1500);
    const w = await where();
    const [line, col] = sites[i].split(":");
    check(`use site ${i + 1} opens App.tsx at line ${line}`, w.tab === "App.tsx" && w.pos === `Ln ${line}, Col ${col}`, { site: sites[i], ...w });
    if (SH) await page.screenshot({ path: `${SH}/source-nav-site-${i + 1}.png` });
  }
  // a declaration (the target end button) opens Button.tsx at the declaration
  const end = f.locator(".panel--aggregate .aggregateEndBtn").nth(1);
  if (await end.count()) { await end.click(); await sleep(1500); const w = await where(); check("target button opens the declaration (Button.tsx line 1)", w.tab === "Button.tsx" && /Ln 1,/.test(w.pos), w); if (SH) await page.screenshot({ path: `${SH}/source-nav-declaration.png` }); }
  return { checks, edge: pt.id };
};
