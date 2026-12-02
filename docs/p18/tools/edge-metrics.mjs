// P18-A routing problem inventory: geometric metrics of the drawn edges in the real panel (WebGL, v0.1.0).
// Opens FILE, generates at DEPTH, and for each VIEW (symbol, file, detail) fits the graph and measures, from
// window.__cogicWebglDebug.geometry() (edge routes sampled in screen space, cards, member rows, group headers, badges):
//   cardCrossings   — edges whose route passes through a code card that is not one of its two ends
//   rowCrossings    — edges whose route passes over a member row other than its own end rows (incl. own class)
//   headerCrossings — edges passing through a group header that is not an end group
//   edgeCrossings   — pairs of edges whose routes intersect (proper segment intersections, sampled routes)
//   sharedEndpoints — end points shared by >= 3 edge ends (anchor congestion), with the largest bundle
//   badgeOverlaps   — aggregate badges overlapping a code card / member row
// Usage: CDP_PORT=9338 FILE=src/app/checkout.ts DEPTH=1 VIEWS=symbol,file node edge-metrics.mjs <out.json> [shotDir]
import fs from "node:fs";
import { attach, cogicFrame, command, dismissPopups, sleep, done } from "./cap.mjs";
const OUT = process.argv[2] ?? "edge-metrics.json";
const SHOTS = process.argv[3] ?? null;
const FILE = process.env.FILE ?? "shapes.ts";
const DEPTH = process.env.DEPTH ?? "1";
const VIEWS = (process.env.VIEWS ?? "symbol,file").split(",");
const ctx = await attach(Number(process.env.CDP_PORT ?? 9338));
const page = ctx.page;
await dismissPopups(ctx);
const base = FILE.split("/").pop();
await page.keyboard.press("Control+P");
const qi = page.locator(".quick-input-widget input.input"); await qi.waitFor({ state: "visible", timeout: 10000 });
await qi.fill(FILE);
let rn = ""; for (let i = 0; i < 40; i++) { await sleep(150); rn = (await page.locator(".quick-input-list .monaco-list-row.focused .label-name").first().innerText().catch(() => "")).trim(); if (rn === base) break; }
if (rn !== base) { await page.keyboard.press("Escape"); throw new Error("quick open row " + rn); }
await page.keyboard.press("Enter"); await sleep(1200);
if (!(await page.locator(".tab", { hasText: "Cogic" }).count())) await command(ctx, "Cogic: Open Editor Panel");
else { await page.locator(".tab", { hasText: "Cogic" }).first().click(); await sleep(1500); }
const f = await cogicFrame(ctx);
await sleep(1500);
await f.locator('select[aria-label="Graph depth"]').selectOption(DEPTH).catch(() => {});
await sleep(300);
await f.getByRole("button", { name: "Generate", exact: true }).click();
for (let i = 0; i < 120; i++) { await sleep(250); if (await f.evaluate(() => (window.__cogicWebglDebug?.geometry?.().nodes.length ?? 0) > 0).catch(() => false)) break; }
await sleep(2000);
const hideI = f.locator('button[title="Hide Inspector (I)"]'); if (await hideI.count()) { await hideI.first().click(); await sleep(600); }

const measure = () => f.evaluate(() => {
  const g = window.__cogicWebglDebug.geometry();
  const inset = (r, k) => ({ x: r.x + k, y: r.y + k, w: Math.max(0, r.w - 2 * k), h: Math.max(0, r.h - 2 * k) });
  const segHitsRect = (a, b, r) => {
    // Liang–Barsky clip: does segment ab enter the open rectangle r?
    let t0 = 0, t1 = 1; const dx = b.x - a.x, dy = b.y - a.y;
    const clip = (p, q) => { if (p === 0) return q > 0; const t = q / p; if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
    return clip(-dx, a.x - r.x) && clip(dx, r.x + r.w - a.x) && clip(-dy, a.y - r.y) && clip(dy, r.y + r.h - a.y) && t1 - t0 > 1e-6;
  };
  const routeHitsRect = (pts, r) => { for (let i = 1; i < pts.length; i++) if (segHitsRect(pts[i - 1], pts[i], r)) return true; return false; };
  const cards = g.nodes.filter((n) => n.kind === "code").map((n) => ({ id: n.id, title: n.title, r: n.drawn ?? n.rect, rows: n.children }));
  const groups = g.nodes.filter((n) => n.kind !== "code");
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const nearRow = (p, rows) => rows.find((c) => p.y >= c.rect.y - 2 && p.y <= c.rect.y + c.rect.h + 2);
  let cardCrossings = 0, rowCrossings = 0, headerCrossings = 0; const cardCross = [], rowCross = [];
  const edges = g.edges.filter((e) => e.points.length > 1);
  for (const e of edges) {
    const pts = e.points; const a = pts[0], b = pts[pts.length - 1];
    let hitCards = 0, hitRows = 0, hitHeaders = 0;
    for (const c of cards) {
      const isEnd = c.id === e.source || c.id === e.target;
      if (!isEnd) { if (routeHitsRect(pts, inset(c.r, 2))) { hitCards++; if (cardCross.length < 12) cardCross.push(`${byId.get(e.source)?.title} -> ${byId.get(e.target)?.title} through ${c.title}`); } continue; }
      // own class card: rows other than the end rows
      const endRows = new Set([nearRow(a, c.rows)?.id, nearRow(b, c.rows)?.id].filter(Boolean));
      for (const row of c.rows) {
        if (endRows.has(row.id)) continue;
        if (routeHitsRect(pts, inset(row.rect, 2))) { hitRows++; if (rowCross.length < 12) rowCross.push(`${byId.get(e.source)?.title} -> ${byId.get(e.target)?.title} over row ${row.title}`); }
      }
    }
    for (const gr of groups) {
      if (!gr.header || gr.id === e.source || gr.id === e.target) continue;
      if (routeHitsRect(pts, inset(gr.header, 1))) hitHeaders++;
    }
    if (hitCards) cardCrossings++; if (hitRows) rowCrossings++; if (hitHeaders) headerCrossings++;
  }
  // edge-edge proper intersections (ignoring shared end points)
  const inter = (p1, p2, p3, p4) => { const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x); if (Math.abs(d) < 1e-9) return false; const u = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d; const v = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d; return u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98; };
  const bbox = (pts) => pts.reduce((m, p) => ({ l: Math.min(m.l, p.x), r: Math.max(m.r, p.x), t: Math.min(m.t, p.y), b: Math.max(m.b, p.y) }), { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity });
  const boxes = edges.map((e) => bbox(e.points));
  let edgeCrossings = 0;
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
    const A = boxes[i], B = boxes[j]; if (A.r < B.l || B.r < A.l || A.b < B.t || B.b < A.t) continue;
    const P = edges[i].points, Q = edges[j].points; let hit = false;
    for (let s = 1; s < P.length && !hit; s++) for (let t = 1; t < Q.length && !hit; t++) if (inter(P[s - 1], P[s], Q[t - 1], Q[t])) hit = true;
    if (hit) edgeCrossings++;
  }
  // shared end points (rounded to 1 px)
  const ends = new Map();
  for (const e of edges) for (const p of [e.points[0], e.points[e.points.length - 1]]) { const k = `${Math.round(p.x)},${Math.round(p.y)}`; ends.set(k, (ends.get(k) ?? 0) + 1); }
  const bundles = [...ends.values()].filter((n) => n >= 3).sort((x, y) => y - x);
  // badges over cards / rows
  const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const visibleBadges = g.badges.filter((x) => !x.covered);
  const badgeOverCard = visibleBadges.filter((x) => cards.some((c) => over(x.rect, c.r))).length;
  const badgeOverRow = visibleBadges.filter((x) => cards.some((c) => c.rows.some((r) => over(x.rect, r.rect)))).length;
  return {
    zoom: +g.viewport.zoom.toFixed(3), cards: cards.length, rows: cards.reduce((s, c) => s + c.rows.length, 0), groups: groups.length, edges: edges.length,
    cardCrossings, rowCrossings, headerCrossings, edgeCrossings,
    sharedEndpoints: { points: bundles.length, ends: bundles.reduce((s, n) => s + n, 0), largest: bundles[0] ?? 0 },
    badges: { total: g.badges.length, hiddenAsCovered: g.badges.length - visibleBadges.length, overCard: badgeOverCard, overRow: badgeOverRow },
    examples: { cardCross, rowCross },
  };
});
const out = { file: FILE, depth: DEPTH, views: {} };
for (const v of VIEWS) {
  await f.locator(`.viewOption[data-view="${v}"]`).click(); await sleep(1500);
  await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1500);
  out.views[v] = await measure();
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); const b = await f.locator(".canvasFlow").boundingBox(); await page.mouse.move(b.x + b.width - 4, b.y + b.height - 4); await sleep(200); await page.screenshot({ path: `${SHOTS}\\${(process.env.TAG ?? base)}-${v}.png`, clip: { x: b.x, y: b.y, width: b.width, height: b.height } }); }
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(Object.fromEntries(Object.entries(out.views).map(([k, v]) => [k, { edges: v.edges, cardCrossings: v.cardCrossings, rowCrossings: v.rowCrossings, headerCrossings: v.headerCrossings, edgeCrossings: v.edgeCrossings, shared: v.sharedEndpoints, badges: v.badges }]))));
done();
