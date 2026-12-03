// P18-C3A live stability of hybrid routing (isolated profile, cogic.experimental.edgeRouting = hybrid). Each step records:
// node positions vs the reference (routing must never move a node), a hash of the WebGL canonical routes at Symbol vs
// the reference (same state → same routes), the refiner stats (cache hits, kept routes, deferred, pending, methods),
// the selection. Steps: level round trips, Auto SZ, Edge Focus, two-node Multi-Focus, Inspector, collapse → expand one
// file, depth and root round trips.
// Usage: WS_TITLE=<window title part> FILE=src/a.ts OTHER=src/b.ts DEPTH=2 SETTINGS=<settings.json> node c3-stability.mjs <out.json>
import fs from "node:fs";
import { attach, cogicFrame, command, dismissPopups, frameOffset, sleep } from "./cap.mjs";
const OUT = process.argv[2];
const FILE = process.env.FILE, OTHER = process.env.OTHER, DEPTH = process.env.DEPTH ?? "2", SETTINGS = process.env.SETTINGS;
const setMode = (m) => { const s = JSON.parse(fs.readFileSync(SETTINGS, "utf8").replace(/^﻿/, "")); s["cogic.experimental.edgeRouting"] = m; fs.writeFileSync(SETTINGS, JSON.stringify(s, null, 2)); };
setMode(process.env.MODE ?? "hybrid");
const ctx = await attach(Number(process.env.CDP_PORT ?? 9353));
if (process.env.WS_TITLE) for (let i = 0; i < 60 && !(await ctx.page.title()).includes(process.env.WS_TITLE); i++) { for (const p of ctx.browser.contexts().flatMap((c) => c.pages())) if ((await p.title().catch(() => "")).includes(process.env.WS_TITLE)) ctx.page = p; await sleep(500); }
const page = ctx.page;
await dismissPopups(ctx);
await command(ctx, "View: Close All Editor Groups").catch(() => {}); await sleep(1000);
const quickOpen = async (file) => { const base = file.split("/").pop(); let rn = ""; for (let a = 0; a < 5 && rn !== base; a++) { await page.keyboard.press("Control+P"); const qi = page.locator(".quick-input-widget input.input"); await qi.waitFor({ state: "visible", timeout: 10000 }); await qi.fill(file); for (let i = 0; i < 40; i++) { await sleep(150); rn = (await page.locator(".quick-input-list .monaco-list-row.focused .label-name").first().innerText().catch(() => "")).trim(); if (rn === base) break; } if (rn !== base) { await page.keyboard.press("Escape"); await sleep(3000); } } if (rn !== base) throw new Error("quick open " + rn); await page.keyboard.press("Enter"); await sleep(1200); };
await quickOpen(FILE);
await command(ctx, "Cogic: Open Editor Panel");
const f = await cogicFrame(ctx);
await sleep(1500);
if ((await page.locator(".editor-group-container").count()) > 1) { await page.locator(".tab", { hasText: "Cogic" }).first().click(); await sleep(300); await page.keyboard.press("Control+K"); await page.keyboard.press("Control+M"); await sleep(1200); }
const hide = async () => { const h = f.locator('button[title="Hide Inspector (I)"]'); if (await h.count()) { await h.first().click(); await sleep(700); } };
await hide();
const generate = async () => { await f.getByRole("button", { name: "Generate", exact: true }).click(); for (let i = 0; i < 480; i++) { await sleep(250); if (await f.evaluate(() => (window.__cogicWebglDebug?.geometry?.().nodes.length ?? 0) > 0).catch(() => false)) break; } await sleep(1500); };
await f.locator('select[aria-label="Graph depth"]').selectOption(DEPTH).catch(() => {}); await sleep(300);
await generate(); await hide();
const view = async (v) => { await f.locator(`.viewOption[data-view="${v}"]`).click(); await sleep(1400); };
const settle = async () => { for (let i = 0; i < 120; i++) { const r = await f.evaluate(() => window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot().routing); if (!r.stats || r.stats.pending === 0) break; await sleep(250); } await sleep(600); };
const snap = () => f.evaluate(() => {
  const s = window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot();
  const routes = window.__cogicWebglDebug.routes();
  let h = 2166136261; for (const r of routes.slice().sort((a, b) => (a.id < b.id ? -1 : 1))) { const t = r.id + JSON.stringify(r.cmds ?? ""); for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); }
  return { routing: s.routing, positions: s.layout?.positions ?? {}, selected: s.selectedNodeIds ?? [], routes: routes.length, routeHash: (h >>> 0).toString(36), overlaps: s.layout?.overlapCount };
});
const moved = (a, b) => Object.keys(a).filter((k) => b[k] && JSON.stringify(a[k]) !== JSON.stringify(b[k])).length;
const log = [];
const step = (name, s, ref, extra = {}) => { const st = s.routing?.stats; const row = { step: name, mode: s.routing?.mode, routes: s.routes, sameRoutes: ref ? s.routeHash === ref.routeHash : null, nodesMoved: ref ? moved(ref.positions, s.positions) : null, overlaps: s.overlaps, selected: s.selected.length, stats: st ? { reuse: st.reuse, detour: st.detour, search: st.search, fallback: st.fallback, cacheHits: st.cacheHits, kept: st.kept, deferred: st.deferred, pending: st.pending, refineMs: Math.round(st.refineMs), maxEdgeMs: +st.maxEdgeMs.toFixed(1) } : null, ...extra }; log.push(row); console.log(JSON.stringify(row)); return row; };
await view("symbol"); await settle();
const ref = await snap(); step("reference (Symbol, hybrid settled)", ref, null);
for (let r = 0; r < 2; r++) for (const v of ["file", "folder", "symbol", "detail", "symbol"]) { await view(v); await settle(); const s = await snap(); step(`level ${v} (round ${r + 1})`, s, v === "symbol" ? ref : null); }
await view("auto"); await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1200);
const off = await frameOffset({ ...ctx, frame: f });
const box = await f.evaluate(() => document.querySelector(".canvasFlow").getBoundingClientRect().toJSON());
await page.mouse.move(box.x + off.dx + box.width / 2, box.y + off.dy + box.height / 2);
for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 400); await sleep(300); }
for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -400); await sleep(300); }
await view("symbol"); await settle(); step("Symbol after Auto SZ out / in", await snap(), ref);
await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1300);
const visible = async () => (await f.evaluate(() => window.__cogicWebglDebug.geometry().nodes.filter((n) => n.kind === "code").map((n) => ({ id: n.id, r: n.rect })))).filter((n) => n.r.x > box.x + 10 && n.r.y > box.y + 10 && n.r.x + n.r.w < box.x + box.width - 10 && n.r.y + n.r.h < box.y + box.height - 10 && n.r.w > 30);
const a = (await visible())[0];
await page.mouse.click(a.r.x + off.dx + a.r.w / 2, a.r.y + off.dy + Math.min(14, a.r.h / 3)); await sleep(1500);
step("Edge Focus (one card)", await snap(), ref, { clicked: a.id });
await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1300);
const b = (await visible()).find((n) => n.id !== a.id);
if (b) { await page.keyboard.down("Control"); await page.mouse.click(b.r.x + off.dx + b.r.w / 2, b.r.y + off.dy + Math.min(14, b.r.h / 3)); await page.keyboard.up("Control"); await sleep(1500); }
const mf = await snap(); step("Multi-Focus (two cards)", mf, ref, { twoSelected: mf.selected.length === 2 && mf.selected.includes(a.id) && mf.selected.includes(b?.id) });
await page.keyboard.press("Escape"); await sleep(500); const cf = f.locator("button", { hasText: /^Clear$/ }); if (await cf.count()) { await cf.first().click(); await sleep(600); }
const showI = f.locator('button[title="Show Inspector (I)"]'); if (await showI.count()) { await showI.first().click(); await sleep(1200); }
step("Inspector shown", await snap(), ref); await hide(); await settle(); step("Inspector hidden", await snap(), ref);
// collapse → expand one open file group (canvas keyboard controls fill on focus)
await f.locator(".cgWebglKeyboard button").first().focus().catch(() => {}); await sleep(300);
const gk = await f.evaluate(() => [...document.querySelectorAll(".cgWebglKeyboard button")].find((x) => x.value.startsWith("group:") && x.value.includes(".ts") && x.getAttribute("aria-expanded") === "true")?.value ?? null);
if (gk) {
  const toggle = async () => { await f.locator(".cgWebglKeyboard button").first().focus().catch(() => {}); await sleep(200); await f.locator(`.cgWebglKeyboard button[value=${JSON.stringify(gk)}]`).focus(); await sleep(150); await page.keyboard.press("Enter"); await sleep(1600); await f.evaluate(() => document.activeElement?.blur?.()); await settle(); };
  await toggle(); step("file collapsed", await snap(), null, { group: gk.slice(-40) }); await toggle(); step("file expanded again", await snap(), ref);
} else step("collapse / expand: no open file group found", await snap(), null);
const other = DEPTH === "2" ? "1" : "2";
await f.locator('select[aria-label="Graph depth"]').selectOption(other); await sleep(300); await generate(); await view("symbol"); await settle(); step(`depth ${other}`, await snap(), null);
await f.locator('select[aria-label="Graph depth"]').selectOption(DEPTH); await sleep(300); await generate(); await view("symbol"); await settle(); step(`depth ${DEPTH} again`, await snap(), ref);
if (OTHER) {
  const pick = async (file) => { await f.locator('button[aria-label="File"]').first().click(); await sleep(500); await f.locator('input[placeholder="Search files..."]').fill(file.split("/").pop()); await sleep(600); await f.locator(".projectMenuItemLabel", { hasText: file.split("/").pop() }).first().click(); await sleep(800); for (let i = 0; i < 480; i++) { await sleep(250); if (await f.evaluate(() => (window.__cogicWebglDebug?.geometry?.().nodes.length ?? 0) > 0).catch(() => false)) break; } await sleep(1500); };
  await pick(OTHER); await view("symbol"); await settle(); step(`root ${OTHER}`, await snap(), null);
  await pick(FILE); await view("symbol"); await settle(); step(`root ${FILE} again`, await snap(), ref);
}
setMode("canonical"); await sleep(2500); await view("symbol"); step("mode canonical (routing off)", await snap(), null);
fs.writeFileSync(OUT, JSON.stringify({ file: FILE, depth: DEPTH, steps: log }, null, 1));
process.exit(0);
