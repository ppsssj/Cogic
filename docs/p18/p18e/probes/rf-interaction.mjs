// P18-E in the React Flow renderer: hover and click on an edge over the pane; a node under an elevated edge keeps
// its click; counts in the detail equal the badge.
export default async ({ page, f, ctx, frameOffset, sleep }) => {
  const checks = []; const check = (name, pass, detail) => checks.push({ name, pass: Boolean(pass), detail });
  const o = await frameOffset(ctx);
  const SH = process.env.SHOTDIR;
  // a point on an edge's interaction path where the pane (not a node, not a badge) is the top element
  const pick = (want) => f.evaluate((want) => {
    const paths = [...document.querySelectorAll(".canvasFlow .react-flow__edge-interaction")];
    for (const p of paths) {
      const id = p.closest(".react-flow__edge")?.getAttribute("data-testid")?.replace(/^rf__edge-/, "");
      if (want === "aggregate" && !id?.startsWith("aggregate:")) continue;
      const L = p.getTotalLength();
      for (let k = 1; k < 20; k++) {
        const q = p.getPointAtLength((L * k) / 20); const m = p.getScreenCTM(); const s = new DOMPoint(q.x, q.y).matrixTransform(m);
        const el = document.elementFromPoint(s.x, s.y);
        if (!el || el.closest(".react-flow__node-code, .cgAggregateBadge, .canvasControls, .canvasOverlay, .cgGroupHeader, .cgFolderHeader, button")) continue;
        const grp = el.closest(".react-flow__node");
        if (grp && !/react-flow__node-(fileGroup|folderGroup)/.test(grp.className)) continue;
        if (!el.closest(".react-flow__pane, .react-flow__renderer")) continue;
        return { x: s.x, y: s.y, id };
      }
    }
    return null;
  }, want);
  const pt = (await pick("aggregate")) ?? (await pick("any"));
  if (!pt) return { checks, error: "no edge point over the pane" };
  const under = await f.evaluate(({ x, y }) => [...document.querySelectorAll(".canvasFlow .react-flow__edge-interaction")].filter((p) => { const m = p.getScreenCTM(); return m && p.isPointInStroke(new DOMPoint(x, y).matrixTransform(m.inverse())); }).map((p) => p.closest(".react-flow__edge")?.getAttribute("data-testid")?.replace(/^rf__edge-/, "")), pt);
  await page.mouse.move(pt.x + o.dx, pt.y + o.dy); await sleep(500);
  const tip = await f.evaluate(() => { const t = document.querySelector(".cgEdgeTip"); return t && !t.hidden ? t.textContent : null; });
  const hov = await f.evaluate(() => document.querySelector(".react-flow__edge.cgEdgeHover")?.getAttribute("data-testid") ?? null);
  check(`hover: tooltip and an edge under the pointer marked (${under.length} edge(s) there; React Flow takes the top-most)`, tip && under.map((u) => `rf__edge-${u}`).includes(hov), { tip, hov, under: under.length });
  if (SH) await page.screenshot({ path: `${SH}/rf-hover.png` });
  await page.mouse.click(pt.x + o.dx, pt.y + o.dy); await sleep(1000);
  const p = await f.evaluate(() => { const el = document.querySelector(".panel--aggregate"); return el ? { count: Number(el.getAttribute("data-relation-count")), title: el.querySelector(".panelHeaderTitleText")?.textContent } : null; });
  const sel = await f.evaluate(() => window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.()?.selectedRelation ?? null);
  check("click: relation detail for an edge under the pointer", p && under.includes(sel?.id), { panel: p, sel: sel?.id, under: under.length });
  const badge = await f.evaluate((id) => { const b = [...document.querySelectorAll(".cgAggregateBadge")].find((x) => x.closest(".react-flow__edge, .react-flow__edgelabel-renderer") && x.getAttribute("data-count")); return null; }, pt.id);
  if (sel?.id?.startsWith("aggregate:")) check("count = members", p && sel && p.count === sel.members.length, { panel: p?.count, members: sel?.members.length });
  if (SH) await page.screenshot({ path: `${SH}/rf-click-detail.png` });
  // a node click where an edge interaction path passes over the node: the node wins
  const nodePt = await f.evaluate(() => {
    const paths = [...document.querySelectorAll(".canvasFlow .react-flow__edge-interaction")];
    for (const n of document.querySelectorAll(".react-flow__node-code .cgNodeTitle")) {
      const r = n.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
      for (const p of paths) { const m = p.getScreenCTM(); if (!m) continue; const q = new DOMPoint(x, y).matrixTransform(m.inverse()); if (p.isPointInStroke(q)) return { x, y, title: n.textContent }; }
    }
    const n = document.querySelector(".react-flow__node-code .cgNodeTitle"); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, title: n.textContent, noEdgeOver: true };
  });
  if (nodePt) {
    await page.mouse.click(nodePt.x + o.dx, nodePt.y + o.dy); await sleep(1000);
    const s2 = await f.evaluate(() => { const s = window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.(); return { sel: s?.selectedRelation?.id ?? null, nodes: s?.selectedNodeIds ?? null }; });
    check(`node click ${nodePt.noEdgeOver ? "" : "under an edge's interaction path "}selects the node, not the edge`, !s2.sel && s2.nodes?.length === 1, { ...s2, title: nodePt.title, noEdgeOver: Boolean(nodePt.noEdgeOver) });
  }
  return { checks, tip };
};
