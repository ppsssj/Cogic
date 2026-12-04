// P18-C3A live benchmark in the isolated VS Code profile: the same graph, projection, profile, levels and the P18-C1
// metric (window.__cogicWebglDebug.metrics(): the webview's own canonical routes and obstacles) for the three layouts
// of the hidden setting cogic.experimental.edgeRouting: canonical, hybrid. Fit-to-view screenshots per mode
// and level (same canvas size and the Fit command, so the same rule sets the scale).
// Usage: CDP_PORT=9352 FILE=src/context.ts DEPTH=2 NAME=hono SETTINGS=<settings.json> node c2b-live.mjs <out.json> <shotDir>
import fs from "node:fs";
import path from "node:path";
import { attach, cogicFrame, command, dismissPopups, frameOffset, sleep } from "./cap.mjs";

const OUT = process.argv[2], SHOTS = process.argv[3];
const FILE = process.env.FILE, DEPTH = process.env.DEPTH ?? "2", NAME = process.env.NAME ?? "graph";
const VIEWS = (process.env.VIEWS ?? "symbol,file,folder").split(",");
const MODES = (process.env.MODES ?? "canonical,hybrid,refined").split(",");
const SETTINGS = process.env.SETTINGS;
const setMode = (mode) => {
  const s = JSON.parse(fs.readFileSync(SETTINGS, "utf8").replace(/^﻿/, ""));
  s["cogic.experimental.edgeRouting"] = mode;
  fs.writeFileSync(SETTINGS, JSON.stringify(s, null, 2));
};
setMode("canonical");
const ctx = await attach(Number(process.env.CDP_PORT ?? 9352));
// pick the window of this run's workspace (the review instance may hold other windows)
if (process.env.WS_TITLE) {
  for (let i = 0; i < 60; i++) {
    const pages = ctx.browser.contexts().flatMap((c) => c.pages()).filter((p) => p.url().includes("workbench"));
    let found = null;
    for (const p of pages) { if ((await p.title().catch(() => "")).includes(process.env.WS_TITLE)) { found = p; break; } }
    if (found) { ctx.page = found; break; }
    await sleep(500);
  }
}
const page = ctx.page;
await dismissPopups(ctx);

// Same canvas for every run: maximized window, no side bar, editor group maximized, Inspector hidden before Generate
// (the layout profile is taken from the canvas when the first graph is drawn).
const prepareWindow = async () => {
  try {
    const s = await page.context().newCDPSession(page);
    const { windowId } = await s.send("Browser.getWindowForTarget");
    await s.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "maximized" } });
  } catch (e) { console.log("maximize failed", String(e).slice(0, 80)); }
  await sleep(800);
  if (await page.locator(".part.sidebar").isVisible().catch(() => false)) { await page.keyboard.press("Control+B"); await sleep(500); }
  if (await page.locator(".part.panel").isVisible().catch(() => false)) { await page.keyboard.press("Control+J"); await sleep(500); }
};
await prepareWindow();
await command(ctx, "View: Close All Editor Groups").catch(() => {}); await sleep(1200);
const base = FILE.split("/").pop();
let rn = "";
for (let attempt = 0; attempt < 5 && rn !== base; attempt++) { // a fresh window may still be indexing files
  await page.keyboard.press("Control+P");
  const qi = page.locator(".quick-input-widget input.input"); await qi.waitFor({ state: "visible", timeout: 10000 });
  await qi.fill(FILE);
  for (let i = 0; i < 40; i++) { await sleep(150); rn = (await page.locator(".quick-input-list .monaco-list-row.focused .label-name").first().innerText().catch(() => "")).trim(); if (rn === base) break; }
  if (rn !== base) { await page.keyboard.press("Escape"); await sleep(3000); }
}
if (rn !== base) throw new Error("quick open row " + rn);
await page.keyboard.press("Enter"); await sleep(1200);
if (!(await page.locator(".tab", { hasText: "Cogic" }).count())) await command(ctx, "Cogic: Open Editor Panel");
else { await page.locator(".tab", { hasText: "Cogic" }).first().click(); await sleep(1500); }
const f = await cogicFrame(ctx);
await sleep(1500);
if ((await page.locator(".editor-group-container").count()) > 1) { await page.locator(".tab", { hasText: "Cogic" }).first().click(); await sleep(300); await page.keyboard.press("Control+K"); await page.keyboard.press("Control+M"); await sleep(1200); }
const hide0 = f.locator('button[title="Hide Inspector (I)"]'); if (await hide0.count()) { await hide0.first().click(); await sleep(600); }
await f.locator('select[aria-label="Graph depth"]').selectOption(DEPTH).catch(() => {});
await sleep(300);
if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${NAME}-window-before-generate.png`) });
const tGen = Date.now();
await f.getByRole("button", { name: "Generate", exact: true }).click();
for (let i = 0; i < 480; i++) { await sleep(250); if (await f.evaluate(() => (window.__cogicWebglDebug?.geometry?.().nodes.length ?? 0) > 0).catch(() => false)) break; }
const firstDrawMs = Date.now() - tGen;
await sleep(1500);
const hideI = f.locator('button[title="Hide Inspector (I)"]'); if (await hideI.count()) { await hideI.first().click(); await sleep(600); }

const snap = () => f.evaluate(() => { const s = window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.(); return s ? { routing: s.routing, profile: s.layoutProfile, bbox: s.layout?.bbox, overlaps: s.layout?.overlapCount, containment: s.layout?.containment?.length ?? 0, boxes: s.layout?.boxes, graph: s.graph, positions: s.layout?.positions } : null; });
const shot = async (file) => {
  const off = await frameOffset(ctx);
  const r = await f.evaluate(() => document.querySelector(".canvasFlow")?.getBoundingClientRect().toJSON());
  if (r) await page.screenshot({ path: file, clip: { x: r.x + off.dx, y: r.y + off.dy, width: r.width, height: r.height } });
};
const out = { name: NAME, file: FILE, depth: DEPTH, firstDrawMs, modes: {} };
for (const mode of MODES) {
  // the level the layout is decided on does not matter (one decision for all levels); start from Symbol
  await f.locator('.viewOption[data-view="symbol"]').click(); await sleep(800);
  // P18-C3B: long tasks (> 50 ms) and the largest frame gap in the webview while the mode settles
  await f.evaluate(() => {
    const w = window; w.__c3bPerf = { long: [], maxGap: 0, last: performance.now(), on: true };
    try { const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__c3bPerf.long.push(Math.round(e.duration)); }); po.observe({ type: "longtask", buffered: false }); w.__c3bPerf.po = po; } catch { w.__c3bPerf.long = null; }
    const tick = () => { if (!w.__c3bPerf.on) return; const n = performance.now(); w.__c3bPerf.maxGap = Math.max(w.__c3bPerf.maxGap, n - w.__c3bPerf.last); w.__c3bPerf.last = n; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const tMode = Date.now();
  setMode(mode);
  let s = null;
  for (let i = 0; i < 600; i++) {
    await sleep(200);
    s = await snap();
    const r = s?.routing;
    if (r && r.mode === mode && (mode === "canonical" ? r.stats === null : r.stats && r.stats.pending === 0 && r.stats.settledAt !== null && i > 5)) break;
  }
  const settleMs = Date.now() - tMode;
  const perf = await f.evaluate(() => { const p = window.__c3bPerf; p.on = false; p.po?.disconnect(); return { longTasks: p.long ? p.long.length : null, longMax: p.long && p.long.length ? Math.max(...p.long) : 0, maxFrameGapMs: Math.round(p.maxGap), swap: window.__cogicWebglStats?.swap ?? null }; });
  await sleep(1200);
  const row = { status: s?.routing ?? null, settleMs, perf, profile: s?.profile ?? null, views: {} };
  for (const view of VIEWS) {
    await f.locator(`.viewOption[data-view="${view}"]`).click(); await sleep(1500);
    await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1500);
    // P18-C3B: measure only after this view's state has swapped to its final routes (vite File was measured too early)
    for (let i = 0; i < 120 && mode !== "canonical"; i++) { const st = await f.evaluate(() => window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.()?.routing?.stats ?? null); if (st && st.pending === 0 && st.settledAt !== null) break; await sleep(500); }
    await sleep(600);
    const m = await f.evaluate(() => { const x = window.__cogicWebglDebug?.metrics?.(); return x ? { edges: x.edges, crossings: x.crossings, intersectingEdges: x.intersectingEdges, intersections: x.intersections, bends: x.bends, totalLength: Math.round(x.totalLength), overlapLength: Math.round(x.overlapLength) } : null; });
    await sleep(800);
    const sv = await snap();
    const zoom = await f.evaluate(() => window.__cogicWebglDebug?.geometry?.().viewport?.zoom ?? null);
    const file = SHOTS ? path.join(SHOTS, `${NAME}-${view}-${mode}.png`) : null;
    if (file) await shot(file);
    row.views[view] = { metrics: m, bbox: sv?.bbox ?? null, overlaps: sv?.overlaps ?? null, containment: sv?.containment ?? null, boxes: sv?.boxes ?? null, routing: sv?.routing ?? null, fitZoom: zoom, shot: file ? path.basename(file) : null, positions: view === "symbol" ? sv?.positions : undefined };
    console.log(NAME, mode, view, JSON.stringify(m), "zoom", zoom && zoom.toFixed(3), "routing", JSON.stringify(row.status?.stats ? { reuse: row.status.stats.reuse, detour: row.status.stats.detour, search: row.status.stats.search, fallback: row.status.stats.fallback, ms: Math.round(row.status.stats.refineMs) } : null));
  }
  out.modes[mode] = row;
}
setMode("canonical");
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log("ok", OUT);
process.exit(0);
