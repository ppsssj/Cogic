// P18-E: open a graph in the review profile (as c3-live.mjs does), set routing mode and level, Fit, optionally zoom,
// then run probe expressions (files exporting a JS function source) in the Cogic webview and write their results.
// Usage: CDP_PORT=9353 WS_TITLE=<ws> FILE=src/x.ts DEPTH=2 SETTINGS=<settings.json> MODE=canonical VIEW=folder
//        ZOOM=<wheel steps> PROBES=a.js,b.js SHOT=<png> node p18e-probe.mjs <out.json>
import fs from "node:fs";
import { attach, cogicFrame, command, dismissPopups, frameOffset, sleep } from "./cap.mjs";
const OUT = process.argv[2];
const FILE = process.env.FILE, DEPTH = process.env.DEPTH ?? "2", MODE = process.env.MODE ?? "canonical", VIEW = process.env.VIEW ?? "file";
const SETTINGS = process.env.SETTINGS;
const setMode = (mode) => { const s = JSON.parse(fs.readFileSync(SETTINGS, "utf8").replace(/^﻿/, "")); s["cogic.experimental.edgeRouting"] = mode; if (process.env.RENDERER) s["cogic.experimental.renderer"] = process.env.RENDERER; else delete s["cogic.experimental.renderer"]; fs.writeFileSync(SETTINGS, JSON.stringify(s, null, 2)); };
setMode(MODE);
const ctx = await attach(Number(process.env.CDP_PORT ?? 9353));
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
try { const s = await page.context().newCDPSession(page); const { windowId } = await s.send("Browser.getWindowForTarget"); await s.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "maximized" } }); } catch {}
await sleep(800);
if (await page.locator(".part.sidebar").isVisible().catch(() => false)) { await page.keyboard.press("Control+B"); await sleep(500); }
if (await page.locator(".part.panel").isVisible().catch(() => false)) { await page.keyboard.press("Control+J"); await sleep(500); }
await command(ctx, "View: Close All Editor Groups").catch(() => {}); await sleep(1200);
const base = FILE.split("/").pop();
let rn = "";
for (let a = 0; a < 5 && rn !== base; a++) {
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
if (!process.env.KEEP_INSPECTOR) { const h = f.locator('button[title="Hide Inspector (I)"]'); if (await h.count()) { await h.first().click(); await sleep(600); } }
await f.locator('select[aria-label="Graph depth"]').selectOption(DEPTH).catch(() => {});
await sleep(300);
await f.getByRole("button", { name: "Generate", exact: true }).click();
for (let i = 0; i < 480; i++) { await sleep(250); if (await f.evaluate(() => (window.__cogicWebglDebug?.geometry?.().nodes.length ?? 0) > 0 || document.querySelectorAll(".react-flow__node").length > 0).catch(() => false)) break; }
await sleep(1500);
if (!process.env.KEEP_INSPECTOR) { const h = f.locator('button[title="Hide Inspector (I)"]'); if (await h.count()) { await h.first().click(); await sleep(600); } }
if (!process.env.RENDERER) { await f.locator(`.viewOption[data-view="${VIEW}"]`).click(); await sleep(1500); }
for (let i = 0; i < 240 && MODE !== "canonical"; i++) { const st = await f.evaluate(() => window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.()?.routing?.stats ?? null); if (st && st.pending === 0 && st.settledAt !== null) break; await sleep(500); }
await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1500);
if (process.env.ZOOM) {
  const c = await f.evaluate(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const o = await frameOffset(ctx);
  await page.mouse.move(c.x + o.dx, c.y + o.dy);
  for (let i = 0; i < Number(process.env.ZOOM); i++) { await page.mouse.wheel(0, -240); await sleep(150); }
  await sleep(1500);
}
const out = { file: FILE, mode: MODE, view: VIEW, zoomSteps: Number(process.env.ZOOM ?? 0), probes: {} };
// expose page helpers to the probe runner (screen interaction from node)
const tools = { page, f, ctx, frameOffset, sleep };
for (const p of (process.env.PROBES ?? "").split(",").filter(Boolean)) {
  const mod = await import("file:///" + p.split(String.fromCharCode(92)).join("/"));
  out.probes[p.split("/").pop()] = await mod.default(tools);
}
if (process.env.SHOT) {
  const off = await frameOffset(ctx);
  const r = await f.evaluate(() => document.querySelector(".canvasFlow")?.getBoundingClientRect().toJSON());
  if (r) await page.screenshot({ path: process.env.SHOT, clip: { x: r.x + off.dx, y: r.y + off.dy, width: r.width, height: r.height } });
}
setMode("canonical");
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log("ok", OUT);
process.exit(0);
