// P25: Export demo. A real Generate in VS Code, the Export Inspector, Analysis Report saved through the real save dialog,
// the saved HTML opened in a real browser: select a node, filter a relation kind, zoom, read the provenance.
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import { attach, cogicFrame, record, sleep, done } from "./cap.mjs";
import { glide, clickAt, linger } from "./show.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("C:\\dev\\p13\\review-workbench\\node_modules\\playwright-core");
const OUTFILE = ["C:", "cogic-demo", "cogic-report.html"].join(String.fromCharCode(92)); const OUTURL = "file:///C:/cogic-demo/cogic-report.html";
fs.mkdirSync("C:/cogic-demo", { recursive: true }); try { fs.unlinkSync(OUTFILE); } catch {}
const ctx = await attach(), page = ctx.page, f = await cogicFrame(ctx);
const log = [];
// ---- prep (not recorded)
await page.locator(".tab", { hasText: "checkout.ts" }).first().click(); await sleep(300);
if (await f.locator(".exportPanel").count()) { await f.getByRole("button", { name: "Close Export", exact: true }).click(); await sleep(600); }
const hideI = f.locator('button[title="Hide Inspector (I)"]'); if (await hideI.count()) { await hideI.first().click(); await sleep(500); }
{ const g = await f.getByRole("button", { name: "Generate", exact: true }).boundingBox(); await page.mouse.click(g.x + g.width / 2, g.y + g.height / 2);
  for (let i = 0; i < 100; i++) { await sleep(100); if ((await f.evaluate(() => window.__cogicWebglDebug?.geometry().nodes.length ?? 0).catch(() => 0)) > 2) break; }
  await sleep(1500);
  await f.locator('.viewOption[data-view="symbol"]').click(); await sleep(1200);
  const fit = await f.locator('button[title="Fit Graph"]').boundingBox(); await page.mouse.click(fit.x + fit.width / 2, fit.y + fit.height / 2); await sleep(2000);
  await page.mouse.move(330, 560); ctx.cursor = { x: 330, y: 560 }; }
// ---- recording
const rec = record(ctx, "export-p25");
await sleep(600); await linger(1200);
const dl = await f.locator('button[aria-label="Download"]').boundingBox();
await clickAt(ctx, dl.x + dl.width / 2, dl.y + dl.height / 2, 900);
await f.locator(".exportPanel").waitFor({ state: "visible", timeout: 10000 }); await linger(2600);
log.push(["panel", (await f.locator(".exportPanel").innerText()).replace(/\s+/g, " ").slice(0, 400), rec.now()]);
const pick = async (name) => { const r = f.getByRole("radio", { name: new RegExp("^" + name) }); const lab = r.first(); const b = await lab.boundingBox().catch(() => null) ?? await f.locator(".exportPanel label", { hasText: name }).first().boundingBox(); await clickAt(ctx, b.x + Math.min(b.width / 2, 120), b.y + b.height / 2, 800); };
await pick("Graph Snapshot"); await linger(1300);
await pick("Graph Data"); await linger(1300);
await pick("Analysis Report"); await linger(2200);
const save = await f.getByRole("button", { name: "Save…", exact: true }).boundingBox();
await clickAt(ctx, save.x + save.width / 2, save.y + save.height / 2, 900);
const input = page.locator(".quick-input-widget input.input").first();
await input.waitFor({ state: "visible", timeout: 20000 }); await sleep(500);
await page.keyboard.press("Control+a"); await page.keyboard.type(OUTFILE, { delay: 55 }); await linger(700);
await page.keyboard.press("Enter");
for (let i = 0; i < 100 && !fs.existsSync(OUTFILE); i++) await sleep(200);
await linger(900);
log.push(["saved", fs.existsSync(OUTFILE) && fs.statSync(OUTFILE).size, (await f.locator(".exportPanel").innerText()).replace(/\s+/g, " ").slice(-300), rec.now()]);
await linger(2200);
// ---- the saved file in a real browser
const bp = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", ["--remote-debugging-port=9444", "--user-data-dir=C:\\tmp\\p25chrome", "--no-first-run", "--no-default-browser-check", "--window-position=0,0", "--window-size=1920,1032", "--disable-extensions", "--lang=en-US", "--accept-lang=en-US", "--disable-features=Translate,TranslateUI,TranslateSubFrames", "--app=" + OUTURL], { stdio: "ignore", detached: false });
let br; for (let i = 0; i < 60 && !br; i++) { try { br = await chromium.connectOverCDP("http://127.0.0.1:9444"); } catch { await sleep(500); } }
const rp = br.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes("cogic-report"));
await rp.bringToFront(); await rp.locator("#graphwrap svg").waitFor({ timeout: 20000 }); await sleep(1500); await rp.bringToFront();
const off = await rp.evaluate(() => ({ ox: window.screenX + (window.outerWidth - window.innerWidth) / 2, oy: window.screenY + window.outerHeight - window.innerHeight - (window.outerWidth - window.innerWidth) / 2, w: innerWidth, h: innerHeight }));
log.push(["browser", off, rec.now()]);
const bctx = { track: ctx.track, clicks: ctx.clicks, t0: ctx.t0, cursor: ctx.cursor,
  page: { mouse: { move: (x, y) => rp.mouse.move(x - off.ox, y - off.oy), down: () => rp.mouse.down(), up: () => rp.mouse.up(), wheel: (a, b) => rp.mouse.wheel(a, b) }, keyboard: rp.keyboard } };
await linger(2200);

const wrapB = await rp.locator("#graphwrap").boundingBox();
const rects = () => rp.evaluate((w) => [...document.querySelectorAll("#graphwrap svg [data-node-id]")].map((g) => { const r = g.getBoundingClientRect(); return { id: g.getAttribute("data-node-id"), label: g.getAttribute("aria-label"), x: r.x, y: r.y, w: r.width, h: r.height }; }).filter((n) => n.label && n.x > w.x + 10 && n.y > w.y + 10 && n.x + n.w < w.x + w.width - 10 && n.y + n.h < w.y + w.height - 10), wrapB);
let vis = await rects();
log.push(["visible", vis.map((n) => n.label + "@" + Math.round(n.w) + "x" + Math.round(n.h))]);
const pickT = (list) => list.find((n) => /^class CheckoutService/.test(n.label)) ?? list.find((n) => /^function checkout/.test(n.label)) ?? list[0];
let target = pickT(vis);
await glide(bctx, off.ox + target.x + target.w / 2, off.oy + target.y + target.h / 2, 900);
for (let i = 0; i < 6; i++) { await bctx.page.mouse.wheel(0, -120); await sleep(380); }
await linger(900);
vis = await rects(); target = vis.find((n) => n.id === target.id) ?? pickT(vis);
log.push(["zoomed target", target.label, Math.round(target.w) + "x" + Math.round(target.h)]);
await clickAt(bctx, off.ox + target.x + target.w / 2, off.oy + target.y + Math.min(target.h / 2, 24), 1000);
await linger(3000);
log.push(["selected", target.label, (await rp.locator("#detail").innerText()).replace(/\s+/g, " ").slice(0, 300)]);
const cb = await rp.locator("#filters input").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { k: e.getAttribute("data-kind"), x: r.x, y: r.y, w: r.width, h: r.height }; }));
const c0 = cb.find((c) => c.k === "dataflow") ?? cb[0];
if (c0) { await clickAt(bctx, off.ox + c0.x + c0.w / 2, off.oy + c0.y + c0.h / 2, 900); await linger(2200); await clickAt(bctx, off.ox + c0.x + c0.w / 2, off.oy + c0.y + c0.h / 2, 700); await linger(1600); }
const fitb = await rp.locator("#fit").boundingBox(); await clickAt(bctx, off.ox + fitb.x + fitb.width / 2, off.oy + fitb.y + fitb.height / 2, 800); await linger(1500);
// read the side panel: provenance and limits
await glide(bctx, off.ox + 900, off.oy + 940, 800);
for (let i = 0; i < 5; i++) { await rp.mouse.wheel(0, 300); await sleep(500); bctx.track.push({ t: Date.now() - bctx.t0, x: bctx.cursor.x, y: bctx.cursor.y }); }
await linger(2400);
log.push(["side", (await rp.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 900)]);
const r = await rec.stop(300);
console.log(JSON.stringify({ ...r, log }, null, 1));
try { spawn("taskkill", ["/F", "/T", "/PID", String(bp.pid)], { stdio: "ignore" }); } catch {}
done();
