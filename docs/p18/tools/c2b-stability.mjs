// P18-C2B live stability in the isolated profile (guarded mode): what the guarded orders do while exploring.
// For every step: the layout-order state (key, request count, decision, deferred), the Symbol-level box positions
// (compared with the reference taken after the guarded result was applied), the camera, the selection.
// Usage: CDP_PORT=9352 FILE=src/context.ts OTHER=src/hono-base.ts DEPTH=2 NAME=hono SETTINGS=<settings.json> node c2b-stability.mjs <out.json>
import fs from "node:fs";
import { attach, cogicFrame, command, dismissPopups, sleep } from "./cap.mjs";

const OUT = process.argv[2];
const FILE = process.env.FILE, OTHER = process.env.OTHER, DEPTH = process.env.DEPTH ?? "2", NAME = process.env.NAME ?? "graph";
const SETTINGS = process.env.SETTINGS;
const setMode = (mode) => {
  const s = JSON.parse(fs.readFileSync(SETTINGS, "utf8").replace(/^﻿/, ""));
  s["cogic.experimental.layoutOrder"] = mode;
  fs.writeFileSync(SETTINGS, JSON.stringify(s, null, 2));
};
setMode("guarded");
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
const openFile = async (file) => {
  const base = file.split("/").pop();
  let rn = "";
  for (let attempt = 0; attempt < 5 && rn !== base; attempt++) {
    await page.keyboard.press("Control+P");
    const qi = page.locator(".quick-input-widget input.input"); await qi.waitFor({ state: "visible", timeout: 10000 });
    await qi.fill(file);
    for (let i = 0; i < 40; i++) { await sleep(150); rn = (await page.locator(".quick-input-list .monaco-list-row.focused .label-name").first().innerText().catch(() => "")).trim(); if (rn === base) break; }
    if (rn !== base) { await page.keyboard.press("Escape"); await sleep(3000); }
  }
  if (rn !== base) throw new Error("quick open row " + rn);
  await page.keyboard.press("Enter"); await sleep(1200);
};
await openFile(FILE);
if (!(await page.locator(".tab", { hasText: "Cogic" }).count())) await command(ctx, "Cogic: Open Editor Panel");
else { await page.locator(".tab", { hasText: "Cogic" }).first().click(); await sleep(1500); }
const f = await cogicFrame(ctx);
await sleep(1500);
if ((await page.locator(".editor-group-container").count()) > 1) { await page.locator(".tab", { hasText: "Cogic" }).first().click(); await sleep(300); await page.keyboard.press("Control+K"); await page.keyboard.press("Control+M"); await sleep(1200); }
const snap = () => f.evaluate(() => {
  const s = window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.();
  const g = window.__cogicWebglDebug?.geometry?.();
  return s ? { lo: s.layoutOrders, positions: s.layout?.positions ?? {}, graph: s.graph, selected: s.selectedNodeIds ?? [], viewport: g?.viewport ?? null, overlaps: s.layout?.overlapCount ?? null, containment: s.layout?.containment?.length ?? null, profile: s.layoutProfile } : null;
});
const waitSettled = async (pred = () => true, ms = 120000) => {
  let s = null;
  for (let t = 0; t < ms; t += 250) { await sleep(250); s = await snap(); if (s?.lo && s.lo.state !== "pending" && pred(s)) return s; }
  return s;
};
const generate = async () => {
  await f.getByRole("button", { name: "Generate", exact: true }).click();
  for (let i = 0; i < 480; i++) { await sleep(250); if (await f.evaluate(() => (window.__cogicWebglDebug?.geometry?.().nodes.length ?? 0) > 0).catch(() => false)) break; }
  await sleep(1500);
};
const view = async (v) => { await f.locator(`.viewOption[data-view="${v}"]`).click(); await sleep(1300); };
const cmp = (a, b) => { // mean / max centre displacement of boxes present in both, and how many moved at all
  let n = 0, sum = 0, max = 0, moved = 0;
  for (const [id, p] of Object.entries(a)) { const q = b[id]; if (!q) continue; const d = Math.hypot(p[0] + p[2] / 2 - q[0] - q[2] / 2, p[1] + p[3] / 2 - q[1] - q[3] / 2); n++; sum += d; max = Math.max(max, d); if (d > 0.5) moved++; }
  return { common: n, mean: n ? +(sum / n).toFixed(1) : 0, max: +max.toFixed(1), moved };
};
const log = [];
const step = (name, s, ref, extra = {}) => {
  const row = { step: name, state: s?.lo?.state, decision: s?.lo?.decision, key: s?.lo?.key?.split("|").slice(1, 3).join("|") + "|" + (s?.lo?.key?.split("|").pop() ?? ""), requests: s?.lo?.requests, cancels: s?.lo?.cancels, staleReplies: s?.lo?.staleReplies, inherited: s?.lo?.inherited, selected: s?.selected?.length, overlaps: s?.overlaps, containment: s?.containment, viewport: s?.viewport ? { x: Math.round(s.viewport.x), y: Math.round(s.viewport.y), zoom: +s.viewport.zoom.toFixed(3) } : null, vsRef: ref ? cmp(ref, s?.positions ?? {}) : null, ...extra };
  log.push(row); console.log(JSON.stringify(row));
  return row;
};

const hide0 = f.locator('button[title="Hide Inspector (I)"]'); if (await hide0.count()) { await hide0.first().click(); await sleep(600); }
await f.locator('select[aria-label="Graph depth"]').selectOption(DEPTH).catch(() => {});
await sleep(300);
await generate();
const hideI = f.locator('button[title="Hide Inspector (I)"]'); if (await hideI.count()) { await hideI.first().click(); await sleep(600); }
await view("symbol");
let s = await waitSettled();
const ref = s.positions;
const refReq = s.lo.requests;
const refKey = s.lo.key;
step("guarded result (reference)", s, null, { roundTripMs: s.lo.roundTripMs && Math.round(s.lo.roundTripMs), workerMs: s.lo.workerMs && Math.round(s.lo.workerMs), timings: s.lo.timings, failures: s.lo.failures });

// 1. levels: round trips Symbol → File → Folder → Symbol → Detail → Symbol (x2)
for (let r = 0; r < 2; r++) for (const v of ["file", "folder", "symbol", "detail", "symbol"]) { await view(v); s = await snap(); step(`level ${v} (round ${r + 1})`, s, v === "symbol" ? ref : null); }
// 2. Auto Semantic Zoom: wheel out and back in
await view("auto");
await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1200);
const box = await f.evaluate(() => document.querySelector(".canvasFlow")?.getBoundingClientRect().toJSON());
const off = await (async () => { const el = f.locator("body"); const b = await el.boundingBox(); const i = await f.evaluate(() => document.body.getBoundingClientRect().toJSON()); return { dx: b.x - i.x, dy: b.y - i.y }; })();
const cx = box.x + off.dx + box.width / 2, cy = box.y + off.dy + box.height / 2;
await page.mouse.move(cx, cy);
for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 400); await sleep(350); }
s = await snap(); step("auto SZ zoomed out", s, null);
for (let i = 0; i < 16; i++) { await page.mouse.wheel(0, -400); await sleep(350); }
s = await snap(); step("auto SZ zoomed in", s, null);
await view("symbol"); s = await snap(); step("symbol after auto SZ", s, ref);
// 3. Edge Focus and a real two-node Multi-Focus (asserted from the selection)
await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1200);
const codes = await f.evaluate(() => window.__cogicWebglDebug.geometry().nodes.filter((n) => n.kind === "code" && n.rect && n.rect.w > 20 && n.rect.h > 10).slice(0, 40).map((n) => ({ id: n.id, r: n.rect })));
const pick = codes.slice().sort((a, b) => b.r.w * b.r.h - a.r.w * a.r.h);
const [a, b] = [pick[0], pick.find((x) => x.id !== pick[0]?.id && Math.abs(x.r.x - pick[0].r.x) + Math.abs(x.r.y - pick[0].r.y) > 40)];
if (a) { await page.mouse.click(a.r.x + off.dx + a.r.w / 2, a.r.y + off.dy + 12); await sleep(1200); }
s = await snap(); step("edge focus: one node", s, ref, { clicked: a?.id ?? null, selectedIds: s.selected });
// the first click moves the camera (focus): read the second node's rectangle again
const bNow = b ? await f.evaluate((id) => window.__cogicWebglDebug.geometry().nodes.find((n) => n.id === id)?.rect ?? null, b.id) : null;
if (b && bNow) { await page.keyboard.down("Control"); await page.mouse.click(bNow.x + off.dx + bNow.w / 2, bNow.y + off.dy + Math.min(12, bNow.h / 3)); await page.keyboard.up("Control"); await sleep(1400); }
s = await snap(); step("multi-focus: two nodes", s, ref, { clicked: b?.id ?? null, selectedIds: s.selected, twoSelected: s.selected.length === 2 && s.selected.includes(a?.id) && s.selected.includes(b?.id) });
await page.keyboard.press("Escape"); await sleep(800);
// 4. Inspector resize (show / hide)
const showI = f.locator('button[title="Show Inspector (I)"]'); if (await showI.count()) { await showI.first().click(); await sleep(1200); }
s = await snap(); step("inspector shown", s, ref);
const hideI2 = f.locator('button[title="Hide Inspector (I)"]'); if (await hideI2.count()) { await hideI2.first().click(); await sleep(1200); }
s = await snap(); step("inspector hidden", s, ref);
// 5. collapse one file group, then expand it again (keyboard controls of the WebGL canvas)
const groupKey = await f.evaluate(() => [...document.querySelectorAll(".cgWebglKeyboard button")].find((x) => x.value.startsWith("group:") && x.value.includes(".ts") && x.getAttribute("aria-expanded") === "true")?.value ?? null);
const toggle = async () => { await f.locator(`.cgWebglKeyboard button[value=${JSON.stringify(groupKey)}]`).focus(); await sleep(150); await page.keyboard.press("Enter"); await sleep(1500); await f.evaluate(() => document.activeElement?.blur?.()); };
if (groupKey) { await toggle(); s = await snap(); step("file collapsed", s, ref, { group: groupKey.slice(-50) }); await toggle(); s = await snap(); step("file expanded", s, ref); }
// 6. depth change and back (a new graph: inherited orders + guard; back: the cached state)
const other = DEPTH === "2" ? "1" : "2";
await f.locator('select[aria-label="Graph depth"]').selectOption(other); await sleep(300); await generate(); await view("symbol");
s = await waitSettled((x) => x.lo.key && x.lo.key !== refKey); step(`depth ${other}`, s, ref);
await f.locator('select[aria-label="Graph depth"]').selectOption(DEPTH); await sleep(300); await generate(); await view("symbol");
s = await waitSettled((x) => x.lo.key === refKey); step(`depth ${DEPTH} again`, s, ref, { sameKey: s?.lo?.key === refKey });
// 7. root change (another root file) and back
// root change through Cogic's own file picker (the panel stays visible; switching editor tabs would recreate the webview)
const pickRoot = async (file) => {
  await f.locator('button[aria-label="File"]').first().click(); await sleep(500);
  await f.locator('input[placeholder="Search files..."]').fill(file.split("/").pop()); await sleep(600);
  const item = f.locator(".projectMenuItemLabel", { hasText: file.split("/").pop() }).first();
  await item.click(); await sleep(800);
  for (let i = 0; i < 480; i++) { await sleep(250); if (await f.evaluate(() => (window.__cogicWebglDebug?.geometry?.().nodes.length ?? 0) > 0).catch(() => false)) break; }
  await sleep(1500);
};
if (OTHER) {
  await pickRoot(OTHER); await view("symbol");
  s = await waitSettled((x) => x.lo.key && x.lo.key !== refKey); step(`root ${OTHER}`, s, ref);
  await pickRoot(FILE); await view("symbol");
  s = await waitSettled((x) => x.lo.key === refKey, 60000); step(`root ${FILE} again`, s, ref, { sameKey: s?.lo?.key === refKey });
}
// 8. explicit Re-layout: a new profile revision, a fresh search
await f.locator('button[aria-label="Re-layout for this canvas shape"]').first().click(); await sleep(400);
s = await waitSettled((x) => x.lo.key && x.lo.key !== refKey); step("re-layout", s, ref, { profile: s.profile });
const relayoutKey = s.lo.key;
const refRelayout = s.positions;
// 9. a result that arrives while the user explores is deferred (Re-layout, then wheel at once)
await f.locator('button[aria-label="Re-layout for this canvas shape"]').first().click();
await page.mouse.move(cx, cy); await page.mouse.wheel(0, -120); await sleep(50); await page.mouse.wheel(0, 120);
s = await waitSettled((x) => x.lo.key && x.lo.key !== relayoutKey); step("re-layout + immediate wheel (deferred expected unless instant)", s, refRelayout);
// 10. request race: mode switches while a request runs; the last mode wins, stale replies are dropped
setMode("cards"); await sleep(60); setMode("guarded"); await sleep(60); setMode("cards"); await sleep(60); setMode("guarded");
s = await waitSettled((x) => x.lo.mode === "guarded"); step("race: cards/guarded x2", s, null);
fs.writeFileSync(OUT, JSON.stringify({ name: NAME, file: FILE, depth: DEPTH, referenceRequests: refReq, steps: log }, null, 1));
setMode("original");
console.log("ok", OUT);
process.exit(0);
