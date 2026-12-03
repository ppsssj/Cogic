// P18-C3B §13: why refined routing shows through-node edges on typeorm (live 0 → 4). In the live window (refined,
// Symbol, settled): for every edge the live metric counts as hitting an unrelated obstacle, which live obstacle it hits
// (kind, live box) and the box the ROUTING obstacle model uses for the same thing (routeObstaclesOf formula).
// Usage: WS_TITLE=typeorm CDP_PORT=9353 node c3b-typeorm-probe.mjs <out.json>
import fs from "node:fs";
import { attach, cogicFrame, sleep } from "./cap.mjs";
const ctx = await attach(Number(process.env.CDP_PORT ?? 9353));
for (const p of ctx.browser.contexts().flatMap((c) => c.pages())) if ((await p.title().catch(() => "")).includes(process.env.WS_TITLE ?? "")) ctx.page = p;
const f = await cogicFrame(ctx);
for (let i = 0; i < 240; i++) { const st = await f.evaluate(() => window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.()?.routing?.stats ?? null); if (st && st.pending === 0 && st.settledAt !== null) break; await sleep(500); }
await sleep(800);
const out = await f.evaluate(() => {
  const D = window.__cogicWebglDebug; const snap = window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot();
  const geo = D.geometry(); const vp = geo.viewport; const cr = document.querySelector("canvas").getBoundingClientRect();
  const W = (r) => r && ({ x: (r.x - cr.left - vp.x) / vp.zoom, y: (r.y - cr.top - vp.y) / vp.zoom, w: r.w / vp.zoom, h: r.h / vp.zoom });
  const obs = [];
  for (const n of geo.nodes) {
    if (n.kind === "code") { obs.push({ id: n.id, owner: n.id, kind: "card", box: W(n.drawn ?? n.rect), layout: W(n.rect) }); n.children.forEach((c, i) => obs.push({ id: "row:" + c.id, owner: n.id, kind: "row", i, box: W(c.rect) })); }
    else if (n.header) obs.push({ id: "header:" + n.id, owner: n.id, kind: "header", box: W(n.header), group: W(n.rect), collapsed: n.collapsed });
  }
  const m = D.metrics(); const routes = new Map(D.routes().map((r) => [r.id, r]));
  const sample = (cmds) => { const pts = []; let cur = null; for (const c of cmds) { const p = c.p; if (c.c === "M") { cur = { x: p[0], y: p[1] }; pts.push(cur); } else if (c.c === "L") { cur = { x: p[0], y: p[1] }; pts.push(cur); } else if (c.c === "Q") { for (let t = 1; t <= 8; t++) { const s = t / 8, a = (1 - s) ** 2, b = 2 * (1 - s) * s, d = s * s; pts.push({ x: a * cur.x + b * p[0] + d * p[2], y: a * cur.y + b * p[1] + d * p[3] }); } cur = { x: p[2], y: p[3] }; } else if (c.c === "C") { for (let t = 1; t <= 12; t++) { const s = t / 12, a = (1 - s) ** 3, b = 3 * (1 - s) ** 2 * s, e = 3 * (1 - s) * s * s, d = s ** 3; pts.push({ x: a * cur.x + b * p[0] + e * p[2] + d * p[4], y: a * cur.y + b * p[1] + e * p[3] + d * p[5] }); } cur = { x: p[4], y: p[5] }; } } return pts; };
  const segBox = (a, b, o) => { const I = 2; const x0 = o.x + I, y0 = o.y + I, x1 = o.x + o.w - I, y1 = o.y + o.h - I; for (let t = 0; t <= 1; t += 0.02) { const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; if (x > x0 && x < x1 && y > y0 && y < y1) return true; } return false; };
  const hits = [];
  for (const pe of m.perEdge.filter((e) => e.intersections > 0)) {
    const r = routes.get(pe.id); const pts = sample(r.cmds); const own = new Set([r.source, r.target]);
    for (const o of obs) { if (own.has(o.id) || own.has(o.owner)) continue; for (let k = 1; k < pts.length; k++) if (segBox(pts[k - 1], pts[k], o.box)) { hits.push({ edge: pe.id, source: r.source, target: r.target, obstacle: o, segment: [pts[k - 1], pts[k]], cmds: r.cmds }); break; } }
  }
  return { mode: snap.routing?.mode, stats: snap.routing?.stats, through: m.intersectingEdges, hits };
});
fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
console.log(JSON.stringify({ mode: out.mode, through: out.through, hits: out.hits.map((h) => ({ e: h.edge.slice(-50), kind: h.obstacle.kind, id: h.obstacle.id.slice(-50), box: h.obstacle.box, seg: h.segment })) }, null, 1));
process.exit(0);
