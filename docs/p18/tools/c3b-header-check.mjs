// P18-C3B §13: live group header boxes vs the routing obstacle model (routeObstaclesOf), expanded and collapsed groups.
import fs from "node:fs";
import { attach, cogicFrame } from "./cap.mjs";
const ctx = await attach(Number(process.env.CDP_PORT ?? 9353));
for (const p of ctx.browser.contexts().flatMap((c) => c.pages())) if ((await p.title().catch(() => "")).includes(process.env.WS_TITLE ?? "")) ctx.page = p;
const f = await cogicFrame(ctx);
const rows = await f.evaluate(() => {
  const geo = window.__cogicWebglDebug.geometry(); const vp = geo.viewport; const cr = document.querySelector("canvas").getBoundingClientRect();
  const W = (r) => r && ({ x: (r.x - cr.left - vp.x) / vp.zoom, y: (r.y - cr.top - vp.y) / vp.zoom, w: r.w / vp.zoom, h: r.h / vp.zoom });
  const hasChild = new Set(); // groups whose children are drawn
  return geo.nodes.filter((n) => n.kind !== "code" && n.header).map((n) => ({ id: n.id, kind: n.kind, collapsed: n.collapsed, group: W(n.rect), header: W(n.header) }));
});
const HW = 220, HH = 46;
const out = rows.map((r) => {
  const model = { x: r.group.x + r.group.w / 2 - HW / 2, y: r.group.y - HH * 0.46, w: HW, h: HH };
  const inter = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const bodyTop = r.group.y + HH * 0.54;
  const liveArea = r.header.w * r.header.h;
  const coveredByBody = r.collapsed ? inter(r.header, { x: r.group.x, y: bodyTop, w: r.group.w, h: r.group.h }) : 0;
  return { id: r.id.slice(-50), kind: r.kind, collapsed: r.collapsed, live: r.header, model, coveredByModelHeader: +(inter(r.header, model) / liveArea).toFixed(2), coveredByModelBody: +(coveredByBody / liveArea).toFixed(2), uncovered: +(1 - Math.min(1, (inter(r.header, model) + coveredByBody) / liveArea)).toFixed(2) };
});
fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
const s = (c) => out.filter((r) => Boolean(r.collapsed) === c);
for (const c of [false, true]) { const l = s(c); console.log(c ? "collapsed" : "expanded", l.length, "mean uncovered", l.length ? (l.reduce((a, r) => a + r.uncovered, 0) / l.length).toFixed(2) : "-", "sample", JSON.stringify(l[0])); }
process.exit(0);
