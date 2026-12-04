// P18-E H1-H3 (EXPERIMENT-PROTOCOL 짠4): an oracle independent of the implementation. Routes are evaluated from their
// commands here (256 steps per curve), the nearest edges to a screen point are found by brute force over all routes,
// node bodies / headers / rows / badges are excluded (they take the click first), and the app's answer is
// window.__cogicWebglDebug.hitAt(clientX, clientY).
export default async ({ f }) => f.evaluate(async (opt) => {
  const D = window.__cogicWebglDebug; const geo = D.geometry(); const vp = geo.viewport; const cr = document.querySelector("canvas").getBoundingClientRect();
  let seed = opt.seed; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const routes = D.routes().filter((r) => r.cmds && r.cmds.length);
  // oracle polylines in screen px (canvas-relative)
  const S = (x, y) => [x * vp.zoom + vp.x, y * vp.zoom + vp.y];
  const polys = routes.map((r) => {
    const pts = []; let cur = null; let curved = false;
    for (const c of r.cmds) {
      const p = c.p;
      if (c.c === "M" || c.c === "L") { cur = [p[0], p[1]]; pts.push(S(...cur)); continue; }
      curved = true;
      if (c.c === "Q") { for (let k = 1; k <= 256; k++) { const t = k / 256, a = (1 - t) ** 2, b = 2 * (1 - t) * t, d = t * t; pts.push(S(a * cur[0] + b * p[0] + d * p[2], a * cur[1] + b * p[1] + d * p[3])); } cur = [p[2], p[3]]; }
      else if (c.c === "C") { for (let k = 1; k <= 256; k++) { const t = k / 256, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, e = 3 * (1 - t) * t * t, d = t ** 3; pts.push(S(a * cur[0] + b * p[0] + e * p[2] + d * p[4], a * cur[1] + b * p[1] + e * p[3] + d * p[5])); } cur = [p[4], p[5]]; }
    }
    let len = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const acc = [0];
    for (let i = 0; i < pts.length; i++) { const [x, y] = pts[i]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); if (i) { len += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]); acc.push(len); } }
    return { id: r.id, source: r.source, target: r.target, pts, acc, len, curved, x0, y0, x1, y1 };
  });
  const segDist = (px, py, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1]; const L = vx * vx + vy * vy; const t = L ? Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / L)) : 0; return Math.hypot(a[0] + t * vx - px, a[1] + t * vy - py); };
  const nearest = (px, py, lim) => { const out = []; for (const q of polys) { if (px < q.x0 - lim || px > q.x1 + lim || py < q.y0 - lim || py > q.y1 + lim) continue; let d = Infinity; for (let i = 1; i < q.pts.length; i++) d = Math.min(d, segDist(px, py, q.pts[i - 1], q.pts[i])); if (d <= lim) out.push({ id: q.id, d }); } return out.sort((a, b) => a.d - b.d); };
  // blocked areas (screen, canvas-relative): code cards, rows, headers, collapsed groups, drawn badges
  const R = (r) => r && { x: r.x - cr.left, y: r.y - cr.top, w: r.w, h: r.h };
  const blocked = [];
  for (const n of geo.nodes) { if (n.kind === "code") { blocked.push(R(n.drawn ?? n.rect)); } else { if (n.header) blocked.push(R(n.header)); if (n.collapsed) blocked.push(R(n.rect)); } }
  const labels = D.labels();
  for (const l of labels) if (l.badge && !l.covered) { const w = l.w * vp.zoom, h = l.h * vp.zoom; const [cx, cy] = S(l.x, l.y); blocked.push({ x: cx - w / 2, y: cy - h / 2, w, h }); }
  const nodeRects = geo.nodes.filter((n) => n.kind === "code" || n.collapsed).map((n) => R(n.drawn ?? n.rect));
  const inB = (x, y, pad = 0) => blocked.some((b) => b && x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad);
  const inView = (x, y) => x > 2 && y > 2 && x < cr.width - 2 && y < cr.height - 2;
  const pairCount = new Map(); for (const r of routes) { const k = r.source < r.target ? r.source + "|" + r.target : r.target + "|" + r.source; pairCount.set(k, (pairCount.get(k) ?? 0) + 1); }
  const badgeEdges = new Set(labels.filter((l) => l.badge && !l.covered).map((l) => l.edgeId));
  const hit = (x, y) => D.hitAt(x + cr.left, y + cr.top);
  const res = { zoom: vp.zoom, routes: polys.length, onRoute: { n: 0, unambiguous: 0, correct: 0, ambiguous: 0, ambiguousOk: 0, ambiguousReported: 0, gray: 0, wrong: [] }, offRoute: { n: 0, hitEdge: 0, wrong: [] }, classes: {} };
  const cls = (name, ok) => { const c = (res.classes[name] ??= { n: 0, ok: 0 }); c.n++; if (ok) c.ok++; };
  const visible = polys.filter((q) => q.len > 0 && q.x1 > 0 && q.x0 < cr.width && q.y1 > 0 && q.y0 < cr.height);
  for (let tries = 0; res.onRoute.n < opt.on && tries < opt.on * 40 && visible.length; tries++) {
    const q = visible[Math.floor(rnd() * visible.length)];
    const d = rnd() * q.len; let i = 1; while (i < q.acc.length - 1 && q.acc[i] < d) i++;
    const a = q.pts[i - 1], b = q.pts[i]; const seg = q.acc[i] - q.acc[i - 1] || 1; const t = (d - q.acc[i - 1]) / seg;
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    if (!inView(x, y) || inB(x, y, 1)) continue;
    const near = nearest(x, y, 12);
    if (!near.length) continue;
    res.onRoute.n++;
    const h = hit(x, y);
    const gap = (near[1]?.d ?? Infinity) - near[0].d;
    const key = q.source < q.target ? q.source + "|" + q.target : q.target + "|" + q.source;
    const nearBorder = nodeRects.some((r) => r && Math.min(Math.abs(x - r.x), Math.abs(x - r.x - r.w), Math.abs(y - r.y), Math.abs(y - r.y - r.h)) <= 8);
    if (gap > 1) { const a = (res.falseAmbiguity ??= { eligible: 0, reported: 0, examples: [] }); a.eligible++; if (h.type === "edge" && (h.others?.length ?? 0) > 0) { a.reported++; if (a.examples.length < 20) a.examples.push({ gap, zoom: vp.zoom, hit: h }); } }
    if (gap > 2) {
      res.onRoute.unambiguous++;
      const ok = h.type === "edge" && h.id === near[0].id;
      if (ok) res.onRoute.correct++; else if (res.onRoute.wrong.length < 12) res.onRoute.wrong.push({ x: Math.round(x), y: Math.round(y), expected: near[0].id.slice(0, 120), d: +near[0].d.toFixed(2), got: h });
      cls(q.curved ? "curved" : "straight", ok);
      if ((pairCount.get(key) ?? 0) > 1) cls("parallel (same pair)", ok);
      if (near.length > 1 && near[1].d < 12) cls("crossing / near another edge (< 12 px)", ok);
      if (q.source === q.target) cls("same-card bracket", ok);
      if (q.len < 60) cls("short (< 60 px)", ok); else if (q.len > 1500) cls("long (> 1500 px)", ok);
      if (nearBorder) cls("near a node border (<= 8 px)", ok);
      cls(badgeEdges.has(q.id) ? "badge drawn" : "no badge drawn", ok);
    } else if (gap <= 1) {
      res.onRoute.ambiguous++;
      const close = near.filter((n) => n.d <= near[0].d + 1).map((n) => n.id);
      if (h.type === "edge" && close.includes(h.id)) res.onRoute.ambiguousOk++;
      if (h.type === "edge" && (h.others?.length ?? 0) > 0) res.onRoute.ambiguousReported++;
      else if ((res.onRoute.missDetail ??= []).length < 20) res.onRoute.missDetail.push({ oracle: near.slice(0, 3).map((n) => [n.id.slice(-40), +n.d.toFixed(3)]), impl: (h.near ?? []).slice(0, 3).map((n) => [n[0].slice(-40), n[1]]), zoom: +vp.zoom.toFixed(3) });
    } else res.onRoute.gray++;
  }
  for (let tries = 0; res.offRoute.n < opt.off && tries < opt.off * 60; tries++) {
    const x = rnd() * cr.width, y = rnd() * cr.height;
    if (inB(x, y, 2)) continue;
    const near = nearest(x, y, 9);
    if (near.length && near[0].d <= 8) continue;
    res.offRoute.n++;
    const h = hit(x, y);
    if (h.type === "edge") { res.offRoute.hitEdge++; if (res.offRoute.wrong.length < 8) res.offRoute.wrong.push({ x: Math.round(x), y: Math.round(y), got: h, nearest: near[0] ?? null }); }
  }
  res.H1 = res.onRoute.unambiguous ? +(res.onRoute.correct / res.onRoute.unambiguous).toFixed(4) : null;
  res.H2 = res.onRoute.ambiguous ? { ok: +(res.onRoute.ambiguousOk / res.onRoute.ambiguous).toFixed(4), reported: +(res.onRoute.ambiguousReported / res.onRoute.ambiguous).toFixed(4) } : null;
  res.H3 = res.offRoute.n ? +(1 - res.offRoute.hitEdge / res.offRoute.n).toFixed(4) : null;
  return res;
}, { seed: Number(process.env.SEED ?? 4242), on: Number(process.env.ON ?? 300), off: Number(process.env.OFF ?? 200) });
