// world-space nodes (rects, headers, collapsed), routes and labels of the drawn state
export default async ({ f }) => f.evaluate(() => {
  const D = window.__cogicWebglDebug; const geo = D.geometry(); const vp = geo.viewport; const cr = document.querySelector("canvas").getBoundingClientRect();
  const W = (r) => r && ({ x: Math.round((r.x - cr.left - vp.x) / vp.zoom), y: Math.round((r.y - cr.top - vp.y) / vp.zoom), w: Math.round(r.w / vp.zoom), h: Math.round(r.h / vp.zoom) });
  return {
    zoom: vp.zoom,
    nodes: geo.nodes.map((n) => ({ id: n.id, kind: n.kind, collapsed: n.collapsed ?? null, rect: W(n.drawn ?? n.rect), header: W(n.header), rows: (n.children ?? []).map((c) => W(c.rect)) })),
    routes: D.routes(),
    labels: D.labels(),
  };
});
