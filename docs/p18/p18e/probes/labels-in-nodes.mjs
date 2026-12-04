// badges / labels whose box overlaps a drawn node body (card, collapsed group, group header), with their route
export default async ({ f }) => f.evaluate(() => {
  const D = window.__cogicWebglDebug; const geo = D.geometry(); const vp = geo.viewport; const cr = document.querySelector("canvas").getBoundingClientRect();
  const W = (r) => r && ({ x: (r.x - cr.left - vp.x) / vp.zoom, y: (r.y - cr.top - vp.y) / vp.zoom, w: r.w / vp.zoom, h: r.h / vp.zoom });
  const obs = [];
  for (const n of geo.nodes) {
    if (n.kind === "code") obs.push({ id: n.id, kind: "card", box: W(n.drawn ?? n.rect) });
    else { if (n.header) obs.push({ id: n.id, kind: "header", box: W(n.header) }); if (n.collapsed) obs.push({ id: n.id, kind: "group", box: W(n.rect) }); }
  }
  const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const routes = new Map(D.routes().map((r) => [r.id, r]));
  const len = (cmds) => { let L = 0, cur = null; for (const c of cmds) { const p = c.p; const e = c.c === "M" || c.c === "L" ? [p[0], p[1]] : c.c === "Q" ? [p[2], p[3]] : [p[4], p[5]]; if (cur && c.c !== "M") L += Math.hypot(e[0] - cur[0], e[1] - cur[1]); cur = e; } return Math.round(L); };
  const all = D.labels();
  const bad = [];
  for (const l of all) {
    const box = { x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h };
    const hits = obs.filter((o) => o.box && over(box, o.box));
    if (!hits.length) continue;
    const r = routes.get(l.edgeId);
    // how much of the route lies inside node bodies (sampled on M/L/Q/C end points + midpoints)
    bad.push({ edgeId: l.edgeId, badge: l.badge, count: l.count, at: [Math.round(l.x), Math.round(l.y)], hits: hits.map((h) => `${h.kind}:${h.id.slice(0, 80)}`), source: r?.source, target: r?.target, routeLen: r ? len(r.cmds) : null, cmds: r?.cmds?.map((c) => c.c + c.p.map((v) => Math.round(v)).join(",")).join(" ") });
  }
  return { labels: all.length, inNodes: bad.length, zoom: vp.zoom, bad, stats: window.__cogicWebglStats?.labelPlacement ?? null };
});
