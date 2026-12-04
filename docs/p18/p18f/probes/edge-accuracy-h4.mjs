// P18-E H4: accuracy on the new routes after a canonical -> refined swap and after a collapse / expand.
import fs from "node:fs";
import accuracy from "./edge-accuracy.mjs";
export default async (tools) => {
  const { f, page, ctx, frameOffset, sleep } = tools;
  const out = { before: await accuracy(tools) };
  const S = process.env.SETTINGS;
  const s = JSON.parse(fs.readFileSync(S, "utf8").replace(/^\uFEFF/, ""));
  s["cogic.experimental.edgeRouting"] = "refined"; fs.writeFileSync(S, JSON.stringify(s, null, 2));
  for (let i = 0; i < 240; i++) { await sleep(500); const st = await f.evaluate(() => window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.()?.routing ?? null); if (st?.mode === "refined" && st.stats && st.stats.pending === 0 && st.stats.settledAt !== null && i > 6) break; }
  await sleep(1500);
  out.afterSwap = await accuracy(tools);
  out.afterSwap.hitStats = await f.evaluate(() => window.__cogicWebglStats?.edgeHit ?? null);
  // collapse / expand: toggle the header of the first group whose header is in view
  const h = await f.evaluate(() => { const cr = document.querySelector("canvas").getBoundingClientRect(); const g = window.__cogicWebglDebug.geometry().nodes.find((n) => n.kind !== "code" && n.header && n.header.x > cr.left && n.header.y > cr.top && n.header.x + n.header.w < cr.right && n.header.y + n.header.h < cr.bottom && !/^folder:.*\/src$/.test(n.id)); return g ? { x: g.header.x + 20, y: g.header.y + g.header.h / 2, id: g.id, collapsed: g.collapsed } : null; });
  if (h) {
    const o = await frameOffset(ctx);
    await page.mouse.click(h.x + o.dx, h.y + o.dy); await sleep(3500);
    out.toggled = h;
    out.afterToggle = await accuracy(tools);
    const header = await f.evaluate((id) => { const n = window.__cogicWebglDebug.geometry().nodes.find((x) => x.id === id); return n?.header ? { x: n.header.x + 20, y: n.header.y + n.header.h / 2, collapsed: n.collapsed } : null; }, h.id);
    out.afterToggleState = header;
    if (header) {
      const o2 = await frameOffset(ctx);
      await page.mouse.click(header.x + o2.dx, header.y + o2.dy); await sleep(3500);
      out.afterReturnState = await f.evaluate((id) => { const n = window.__cogicWebglDebug.geometry().nodes.find((x) => x.id === id); return n ? { collapsed: n.collapsed } : null; }, h.id);
      out.afterReturn = await accuracy(tools);
    }
  }
  return out;
};
