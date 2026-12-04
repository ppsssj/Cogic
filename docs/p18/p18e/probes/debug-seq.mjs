// reproduce: card click -> edge click -> Esc, dumping selection / focus and the webview debug events after each step
export default async ({ page, f, ctx, frameOffset, sleep }) => {
  const o = await frameOffset(ctx);
  const st = () => f.evaluate(() => { const s = window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot(); return { sel: s.selectedRelation?.id?.slice(0, 60) ?? null, nodes: s.selectedNodeIds, focus: s.edgeFocus?.focus }; });
  const ev = (from) => f.evaluate((from) => window.__CODEGRAPH_WEBVIEW_DEBUG__.entries.filter((e) => e.seq > from).map((e) => e.event + " " + JSON.stringify(e.detail ?? {}).slice(0, 160)), from);
  const seq = () => f.evaluate(() => window.__CODEGRAPH_WEBVIEW_DEBUG__.nextSeq - 1);
  const pts = await f.evaluate(() => {
    const D = window.__cogicWebglDebug; const geo = D.geometry(); const cr = document.querySelector("canvas").getBoundingClientRect();
    const card = geo.nodes.find((n) => n.kind === "code" && n.rect.x > cr.left && n.rect.y > cr.top && n.rect.x + n.rect.w < cr.right && n.rect.y + n.rect.h < cr.bottom);
    let edge = null;
    for (let y = cr.top + 30; y < cr.bottom - 30 && !edge; y += 3) for (let x = cr.left + 30; x < cr.right - 60 && !edge; x += 3) { const h = D.hitAt(x, y); if (h.type === "edge" && !h.others?.length) edge = { x, y, id: h.id }; }
    return { card: card && { x: card.rect.x + card.rect.w / 2, y: card.rect.y + 12, id: card.id }, edge };
  });
  const out = { pts, steps: [] };
  const step = async (name, fn) => { const s0 = await seq(); await fn(); await sleep(1500); out.steps.push({ name, state: await st(), events: await ev(s0) }); };
  await step("card click", () => page.mouse.click(pts.card.x + o.dx, pts.card.y + o.dy));
  const again = await f.evaluate((id) => { const D = window.__cogicWebglDebug; const cr = document.querySelector("canvas").getBoundingClientRect(); for (let y = cr.top + 30; y < cr.bottom - 30; y += 3) for (let x = cr.left + 30; x < cr.right - 60; x += 3) { const h = D.hitAt(x, y); if (h.type === "edge" && !h.others?.length) return { x, y, id: h.id }; } return null; });
  out.edgeAfterCard = again;
  await step("edge click", () => page.mouse.click(again.x + o.dx, again.y + o.dy));
  await step("Esc", () => page.keyboard.press("Escape"));
  return out;
};
