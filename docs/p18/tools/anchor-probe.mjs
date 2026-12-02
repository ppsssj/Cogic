// P18-A, layers C (anchor resolution) and D (renderer path) in the real, installed 0.1.0 panel.
// Attaches over CDP to an isolated VS Code (CDP_PORT, default 9338) with the fixture open, generates the graph for
// FILE at DEPTH, and for each requested state reads the drawn geometry and classifies both ends of every drawn edge:
//   WebGL: window.__cogicWebglDebug.geometry() — edge routes sampled in screen space, cards, headers, member rows;
//   React Flow: the SVG edge paths and the DOM handles (data-handleid) in screen space.
// An end is classified by the nearest feature within TOL px: "row:<member>" (left/right edge of a member row),
// "classHeader:<class>" (a class card's border above its first row), "card:<title>" (other card border),
// "groupHeader:<file>" / "group:<file>" (file or folder group), or "none".
// Usage: CDP_PORT=9338 FILE=shapes.ts DEPTH=2 STATES=symbol,file,focus,reactflow,transition node anchor-probe.mjs <out.json> [shotDir]
import fs from "node:fs";
import { attach, cogicFrame, command, dismissPopups, frameOffset, sleep, done } from "./cap.mjs";
const OUT = process.argv[2] ?? "anchor-probe.json";
const SHOTS = process.argv[3] ?? null;
const FILE = process.env.FILE ?? "shapes.ts";
const DEPTH = process.env.DEPTH ?? "2";
const STATES = (process.env.STATES ?? "symbol,file,focus,reactflow,transition").split(",");
const TOL = Number(process.env.TOL ?? 6);
const ctx = await attach(Number(process.env.CDP_PORT ?? 9338));
const page = ctx.page;
await dismissPopups(ctx);
// open FILE (Quick Open; Enter only on the exact row)
await page.keyboard.press("Control+P");
const qi = page.locator(".quick-input-widget input.input"); await qi.waitFor({ state: "visible", timeout: 10000 });
await qi.fill(FILE);
let rn = ""; for (let i = 0; i < 40; i++) { await sleep(150); rn = (await page.locator(".quick-input-list .monaco-list-row.focused .label-name").first().innerText().catch(() => "")).trim(); if (rn === FILE.split("/").pop()) break; }
if (rn !== FILE.split("/").pop()) { await page.keyboard.press("Escape"); throw new Error("quick open row " + rn); }
await page.keyboard.press("Enter"); await sleep(1200);
if (!(await page.locator(".tab", { hasText: "Cogic" }).count())) await command(ctx, "Cogic: Open Editor Panel");
else { await page.locator(".tab", { hasText: "Cogic" }).first().click(); await sleep(1500); }
const f = await cogicFrame(ctx);
await sleep(1500);
await f.locator('select[aria-label="Graph depth"]').selectOption(DEPTH).catch(() => {});
await sleep(300);
await f.getByRole("button", { name: "Generate", exact: true }).click();
for (let i = 0; i < 80; i++) { await sleep(250); if (await f.evaluate(() => (window.__cogicWebglDebug?.geometry?.().nodes.length ?? 0) > 0).catch(() => false)) break; }
await sleep(1500);
const hideI = f.locator('button[title="Hide Inspector (I)"]'); if (await hideI.count()) { await hideI.first().click(); await sleep(600); }

const view = async (v) => { await f.locator(`.viewOption[data-view="${v}"]`).click(); await sleep(1400); };
const fit = async () => { await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1200); };

/** Classifies a screen point against the drawn features (frame coordinates). */
const classifyIn = (features, p) => {
  let best = { what: "none", d: Infinity };
  const near = (what, d) => { if (d < best.d) best = { what, d }; };
  for (const r of features.rows) {
    if (p.y >= r.y - TOL && p.y <= r.y + r.h + TOL) { near(`row:${r.title}`, Math.min(Math.abs(p.x - r.x), Math.abs(p.x - (r.x + r.w)))); }
  }
  for (const c of features.cards) {
    const inY = p.y >= c.y - TOL && p.y <= c.y + c.h + TOL, inX = p.x >= c.x - TOL && p.x <= c.x + c.w + TOL;
    if (!inX || !inY) continue;
    const d = Math.min(Math.abs(p.x - c.x), Math.abs(p.x - (c.x + c.w)), Math.abs(p.y - c.y), Math.abs(p.y - (c.y + c.h)));
    const isHeader = c.firstRowTop !== null && p.y < c.firstRowTop - 1;
    near(c.firstRowTop !== null ? (isHeader ? `classHeader:${c.title}` : `classBody:${c.title}`) : `card:${c.title}`, d + 0.01);
  }
  for (const g of features.groups) {
    if (g.header && p.x >= g.header.x - TOL && p.x <= g.header.x + g.header.w + TOL && p.y >= g.header.y - TOL && p.y <= g.header.y + g.header.h + TOL) near(`groupHeader:${g.title}`, 0.02);
    const d = Math.min(Math.abs(p.x - g.x), Math.abs(p.x - (g.x + g.w)), Math.abs(p.y - g.y), Math.abs(p.y - (g.y + g.h)));
    if (p.x >= g.x - TOL && p.x <= g.x + g.w + TOL && p.y >= g.y - TOL && p.y <= g.y + g.h + TOL) near(`group:${g.title}`, d + 0.5);
  }
  return best.d <= TOL ? best.what : `none(${best.what} ${best.d.toFixed(1)}px)`;
};

const webglState = async (label) => {
  const g = await f.evaluate(() => window.__cogicWebglDebug.geometry());
  const features = {
    rows: g.nodes.flatMap((n) => n.children.map((c) => ({ ...c.rect, title: c.title, parent: n.title }))),
    cards: g.nodes.filter((n) => n.kind === "code").map((n) => {
      const r = n.drawn ?? n.rect;
      return { ...r, title: n.title, firstRowTop: n.children.length ? Math.min(...n.children.map((c) => c.rect.y)) : null };
    }),
    groups: g.nodes.filter((n) => n.kind !== "code").map((n) => ({ ...n.rect, title: n.title, header: n.header })),
  };
  const titleOf = new Map(g.nodes.map((n) => [n.id, n.title]));
  const edges = g.edges.filter((e) => e.points.length).map((e) => {
    const a = e.points[0], b = e.points[e.points.length - 1];
    return { id: e.id.replace(/^.*?(aggregate:)?/, "$1").slice(0, 140), source: titleOf.get(e.source) ?? e.source, target: titleOf.get(e.target) ?? e.target,
      start: classifyIn(features, a), end: classifyIn(features, b), a: { x: Math.round(a.x), y: Math.round(a.y) }, b: { x: Math.round(b.x), y: Math.round(b.y) } };
  });
  return { label, renderer: "webgl", viewport: g.viewport, edges, badges: g.badges.length, cards: features.cards.length, rows: features.rows.length };
};

const reactFlowState = async (label) => {
  return f.evaluate(([label, TOL]) => {
    const vp = document.querySelector(".react-flow__viewport");
    const m = new DOMMatrixReadOnly(getComputedStyle(vp).transform);
    const toScreen = (x, y) => { const p = m.transformPoint(new DOMPoint(x, y)); const r = vp.parentElement.getBoundingClientRect(); return { x: p.x + r.left, y: p.y + r.top }; };
    const handles = [...document.querySelectorAll(".react-flow__handle")].map((h) => {
      const r = h.getBoundingClientRect();
      return { node: h.getAttribute("data-nodeid"), id: h.getAttribute("data-handleid"), x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    const nodeTitle = (id) => document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"] .cgNodeTitle, .react-flow__node[data-id="${CSS.escape(id)}"] .cgGroupTitle`)?.textContent?.trim() ?? id;
    const edges = [...document.querySelectorAll(".react-flow__edge")].map((el) => {
      const id = (el.getAttribute("data-testid") ?? "").replace(/^rf__edge-/, "");
      const path = el.querySelector("path.react-flow__edge-path");
      if (!path) return null;
      const len = path.getTotalLength();
      const s = path.getPointAtLength(0), t = path.getPointAtLength(len);
      const a = toScreen(s.x, s.y), b = toScreen(t.x, t.y);
      const nearest = (p) => { let best = null; for (const h of handles) { const d = Math.hypot(h.x - p.x, h.y - p.y); if (!best || d < best.d) best = { d, h }; } return best; };
      const na = nearest(a), nb = nearest(b);
      const cls = (n) => !n ? "none" : `${n.d <= TOL ? "" : `far(${n.d.toFixed(1)}px) `}${n.h.id?.startsWith("out-child-") || n.h.id?.startsWith("in-child-") ? "row" : n.h.id}:${nodeTitle(n.h.node)}${n.h.id?.includes("-child-") ? "/" + (document.querySelector(`[data-handleid="${CSS.escape(n.h.id)}"]`)?.closest(".cgChildNode")?.querySelector(".cgChildTitle")?.textContent?.trim() ?? "?") : ""}`;
      return { id: id.slice(0, 140), start: cls(na), end: cls(nb) };
    }).filter(Boolean);
    return { label, renderer: "reactflow", edges };
  }, [label, TOL]);
};

const shot = async (name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const b = await f.locator(".canvasFlow").boundingBox(); await page.screenshot({ path: `${SHOTS}\\${name}.png`, clip: { x: b.x, y: b.y, width: b.width, height: b.height } }); };

const out = { file: FILE, depth: DEPTH, tol: TOL, states: [] };
for (const st of STATES) {
  if (st === "symbol" || st === "detail" || st === "file" || st === "folder") {
    await view(st); await fit();
    out.states.push(await webglState(st)); await shot(`webgl-${st}`);
  } else if (st === "focus") {
    await view("symbol"); await fit();
    const g = await f.evaluate(() => window.__cogicWebglDebug.geometry());
    const o = await frameOffset(ctx);
    const row = g.nodes.flatMap((n) => n.children).find((c) => /describe|report/.test(c.title));
    if (row) { await page.mouse.click(row.rect.x + Math.min(50, row.rect.w * 0.3) + o.dx, row.rect.y + row.rect.h / 2 + o.dy); await sleep(1600); }
    const s = await webglState(`focus:${row?.title ?? "?"}`);
    s.focusBar = await f.evaluate(() => document.querySelector(".cgFocusBar, .focusBar")?.textContent?.replace(/\s+/g, " ").trim() ?? null);
    out.states.push(s); await shot("webgl-focus");
    await page.keyboard.press("Escape"); await sleep(800);
  } else if (st === "transition") {
    // sample the routes while a level change animates (File -> Symbol): an end is wrong if it is off every feature
    await view("file"); await fit(); await sleep(400);
    const samples = [];
    const t0 = Date.now();
    await f.locator('.viewOption[data-view="symbol"]').click();
    for (let i = 0; i < 30 && Date.now() - t0 < 1600; i++) { const s = await webglState(`t+${Date.now() - t0}ms`); samples.push({ label: s.label, total: s.edges.length, offFeature: s.edges.filter((e) => e.start.startsWith("none") || e.end.startsWith("none")).map((e) => `${e.source}->${e.target}: ${e.start} | ${e.end}`).slice(0, 6) }); }
    await sleep(800);
    out.states.push({ label: "transition File->Symbol", renderer: "webgl", samples });
  } else if (st === "reactflow") {
    await view("symbol"); await fit();
    // the live setting; restored to the default afterwards (no key)
    const settings = "C:\\dev\\p13\\p18-review\\user-data\\User\\settings.json";
    const base = JSON.parse(fs.readFileSync(settings, "utf8"));
    fs.writeFileSync(settings, JSON.stringify({ ...base, "cogic.experimental.renderer": "reactflow" }, null, 2));
    for (let i = 0; i < 40; i++) { await sleep(250); if (await f.evaluate(() => Boolean(document.querySelector(".react-flow__renderer"))).catch(() => false)) break; }
    await sleep(1500); await fit();
    out.states.push(await reactFlowState("reactflow:symbol")); await shot("reactflow-symbol");
    delete base["cogic.experimental.renderer"]; fs.writeFileSync(settings, JSON.stringify(base, null, 2));
    for (let i = 0; i < 40; i++) { await sleep(250); if (await f.evaluate(() => !document.querySelector(".react-flow__renderer")).catch(() => false)) break; }
    await sleep(1200);
  }
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
const summary = out.states.map((s) => s.edges ? { state: s.label, renderer: s.renderer, edges: s.edges.length, ends: Object.entries(s.edges.reduce((m, e) => { for (const k of [e.start, e.end]) { const c = k.replace(/:.*$/, ""); m[c] = (m[c] ?? 0) + 1; } return m; }, {})) } : { state: s.label, samples: s.samples.length, withOffFeature: s.samples.filter((x) => x.offFeature.length).length });
console.log(JSON.stringify(summary));
done();
