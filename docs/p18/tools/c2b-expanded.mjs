// P18-C2B live: all file and folder groups expanded at Symbol (where card orders show), original vs the hidden
// setting's mode, Fit-to-view screenshots and the live P18-C1 metric for each.
// Usage: WS_TITLE=demo-workspace NAME=demo-d2 SETTINGS=<settings.json> MODE=guarded node c2b-expanded.mjs <out.json> <shotDir>
import fs from "node:fs";
import path from "node:path";
import { attach, cogicFrame, frameOffset, sleep } from "./cap.mjs";
const [OUT, SHOTS] = process.argv.slice(2);
const NAME = process.env.NAME ?? "graph", MODE = process.env.MODE ?? "guarded", SETTINGS = process.env.SETTINGS;
const setMode = (m) => { const s = JSON.parse(fs.readFileSync(SETTINGS, "utf8").replace(/^\uFEFF/, "")); s["cogic.experimental.layoutOrder"] = m; fs.writeFileSync(SETTINGS, JSON.stringify(s, null, 2)); };
const ctx = await attach(Number(process.env.CDP_PORT ?? 9352));
if (process.env.WS_TITLE) for (const p of ctx.browser.contexts().flatMap((c) => c.pages())) if ((await p.title().catch(() => "")).includes(process.env.WS_TITLE)) ctx.page = p;
const page = ctx.page;
const f = await cogicFrame(ctx);
await page.keyboard.press("Escape");
await f.locator('.viewOption[data-view="symbol"]').click(); await sleep(1200);
for (let i = 0; i < 60; i++) { // expand every collapsed group through the canvas keyboard controls (filled on focus)
  await f.locator(".cgWebglKeyboard button").first().focus().catch(() => {}); await sleep(200);
  const v = await f.evaluate(() => [...document.querySelectorAll(".cgWebglKeyboard button")].find((b) => b.value.startsWith("group:") && b.getAttribute("aria-expanded") === "false")?.value ?? null);
  if (!v) break;
  await f.locator(`.cgWebglKeyboard button[value=${JSON.stringify(v)}]`).focus(); await sleep(100);
  await page.keyboard.press("Enter"); await sleep(700);
}
await f.evaluate(() => document.activeElement?.blur?.());
// leave no focus / selection and no Inspector, so every relation is drawn on the full canvas
await page.keyboard.press("Escape"); await sleep(400);
const clearFocus = f.locator("button", { hasText: /^Clear$/ }); if (await clearFocus.count()) { await clearFocus.first().click(); await sleep(600); }
const hideI = f.locator('button[title="Hide Inspector (I)"]'); if (await hideI.count()) { await hideI.first().click(); await sleep(800); }
const out = { name: NAME, modes: {} };
const shot = async (file) => { const off = await frameOffset({ ...ctx, frame: f }); const r = await f.evaluate(() => document.querySelector(".canvasFlow").getBoundingClientRect().toJSON()); await page.screenshot({ path: file, clip: { x: r.x + off.dx, y: r.y + off.dy, width: r.width, height: r.height } }); };
for (const m of ["original", MODE]) {
  setMode(m);
  for (let i = 0; i < 120; i++) { await sleep(250); const st = await f.evaluate(() => window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot().layoutOrders); if (st.mode === m && st.state !== "pending") break; }
  await sleep(1500);
  await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1500);
  const s = await f.evaluate(() => { const x = window.__cogicWebglDebug.metrics(); const sn = window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot(); return { metrics: { edges: x.edges, crossings: x.crossings, intersectingEdges: x.intersectingEdges, bends: x.bends, totalLength: Math.round(x.totalLength) }, status: sn.layoutOrders, bbox: sn.layout.bbox, boxes: sn.layout.boxes, positions: sn.layout.positions, zoom: window.__cogicWebglDebug.geometry().viewport.zoom }; });
  const file = path.join(SHOTS, `${NAME}-symbol-expanded-${m}.png`); await shot(file);
  out.modes[m] = { ...s, shot: path.basename(file) };
  const focusOn = await f.evaluate(() => (window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot().selectedNodeIds ?? []).length);
  out.modes[m].selected = focusOn;
  console.log(NAME, m, "selected", focusOn, s.status?.state, s.status?.decision, JSON.stringify(s.metrics), "boxes", s.boxes, "zoom", s.zoom.toFixed(3));
}
const a = out.modes.original.positions, b = out.modes[MODE].positions;
out.moved = Object.keys(a).filter((k) => b[k] && JSON.stringify(a[k]) !== JSON.stringify(b[k])).length;
console.log("moved boxes", out.moved, "of", Object.keys(a).length);
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
setMode("original");
process.exit(0);
