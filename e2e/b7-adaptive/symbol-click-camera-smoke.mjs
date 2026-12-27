// B7 comparison harness: one policy, same graph, same window, wheel sweep in then out; records zoom, level, label scale
// and graph use per step, plus screenshots and a video. Element-targeted (Playwright locators); no screen coordinates
// beyond the canvas element's own bounding box; GitHub/Copilot/AI UI is disabled in the settings and never touched.
// Usage: node b7-compare.mjs <policy> <outDir> [adaptiveParamsJson] [depth]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { _electron: electron } = require("playwright-core");
const REPO = "C:/dev/Cogic";
const VSCODE = "C:/Users/tt/AppData/Local/Programs/Microsoft VS Code/Code.exe";
const [policy, outArg, paramsArg, depthArg] = process.argv.slice(2);
const OUT = path.resolve(outArg);
if (fs.existsSync(OUT)) fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "shots"), { recursive: true });
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace");
fs.mkdirSync(path.join(userData, "User"), { recursive: true });
fs.cpSync(process.env.WORKSPACE ? path.resolve(process.env.WORKSPACE) : path.join(REPO, "docs", "demo-workspace"), workspace, { recursive: true });
const settings = {
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
  "window.commandCenter": false, "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
  "cogic.experimental.renderer": "webgl", "cogic.experimental.semanticZoomPolicy": policy,
};
if (paramsArg) settings["cogic.experimental.adaptiveParams"] = JSON.parse(paramsArg);
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify(settings));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DY = Number(process.env.DY ?? 40);
const NOMINAL = { folder: 14, file: 12, symbol: 13, detail: 13 };
let app;
try {
  app = await electron.launch({
    executablePath: VSCODE,
    args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-telemetry"],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1" }, timeout: 60000,
    ...(process.env.NOVIDEO ? {} : { recordVideo: { dir: path.join(OUT, "video"), size: { width: 1280, height: 720 } } }),
  });
  const page = await app.firstWindow();
  await page.waitForSelector(".monaco-workbench", { timeout: 60000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 0, y: 0, width: 1900, height: 1000 }); });
  await sleep(3000);
  const quick = async (key, text, row) => {
    await page.keyboard.press(key);
    const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible", timeout: 15000 });
    await input.fill(text); await sleep(900);
    await page.locator(".quick-input-widget .quick-input-list-row", { hasText: row }).first().waitFor({ timeout: 15000 });
    await page.keyboard.press("Enter"); await sleep(1500);
  };
  await quick("Control+P", process.env.ROOT_FILE ?? "checkout.ts", process.env.ROOT_FILE ?? "checkout.ts");
  await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame;
  for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count()) frame = f; if (!frame) await sleep(1000); }
  if (!frame) throw new Error("no Cogic webview");
  await frame.locator('select[aria-label="Graph depth"]').selectOption(depthArg ?? "3");
  await sleep(1500);
  const gen = frame.getByRole("button", { name: "Generate" });
  if (await gen.count()) await gen.first().click({ delay: 60 });
  await frame.locator('[data-renderer="webgl"] canvas').first().waitFor({ timeout: 60000 });
  await sleep(6000);
  console.log("generated");
  await page.screenshot({ path: path.join(OUT, "after-gen.png") });
  // Same conditions as the earlier readability comparison: Cogic panel maximized, Inspector closed.
  await frame.locator('[data-renderer="webgl"] canvas').first().click({ position: { x: 8, y: 8 }, delay: 60 }); // focus the Cogic group (element-targeted)
  await sleep(500);
  await quick("Control+Shift+P", ">View: Toggle Maximize Editor Group", "Toggle Maximize Editor Group");
  await sleep(2500);
  console.log("maximized");
  await page.screenshot({ path: path.join(OUT, "after-max.png") });
  const fit = async () => { await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2200); };
  await fit();
  const canvas = frame.locator('[data-renderer="webgl"] canvas').first();
  const read = () => frame.evaluate((NOM) => {
    const g = window.__cogicWebglDebug.geometry();
    const el = document.querySelector(".canvasFlow"); const p = el.getBoundingClientRect();
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9, drawn = 0;
    for (const n of g.nodes) { if (n.alpha === 0) continue; drawn++; l = Math.min(l, n.rect.x); t = Math.min(t, n.rect.y); r = Math.max(r, n.rect.x + n.rect.w); b = Math.max(b, n.rect.y + n.rect.h); }
    const vl = Math.max(l, p.left), vr = Math.min(r, p.right), vt = Math.max(t, p.top), vb = Math.min(b, p.bottom);
    const inView = g.nodes.filter((n) => n.alpha !== 0 && n.kind === "code" && n.rect.x < p.right && n.rect.x + n.rect.w > p.left && n.rect.y < p.bottom && n.rect.y + n.rect.h > p.top).length;
    // Geometry integrity of what is drawn (screen px): card overlaps, cards sticking out of their file group, edge ends off the card border.
    const vis = (n) => n.alpha !== 0 && n.rect.x < p.right && n.rect.x + n.rect.w > p.left && n.rect.y < p.bottom && n.rect.y + n.rect.h > p.top;
    const codes = g.nodes.filter((n) => n.kind === "code" && vis(n));
    const groups = g.nodes.filter((n) => n.kind === "file" && n.alpha !== 0);
    let overlaps = 0;
    for (let i = 0; i < codes.length; i++) for (let j = i + 1; j < codes.length; j++) { const a = codes[i].rect, b = codes[j].rect; const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); if (ox > 1.5 && oy > 1.5) overlaps++; }
    let outside = 0, maxOut = 0;
    for (const c of codes) { const cx = c.rect.x + c.rect.w / 2, cy = c.rect.y + c.rect.h / 2; const grp = groups.find((q) => cx > q.rect.x && cx < q.rect.x + q.rect.w && cy > q.rect.y && cy < q.rect.y + q.rect.h); if (!grp) continue; const o = Math.max(grp.rect.x - c.rect.x, c.rect.x + c.rect.w - (grp.rect.x + grp.rect.w), grp.rect.y - c.rect.y, c.rect.y + c.rect.h - (grp.rect.y + grp.rect.h)); if (o > 1.5) { outside++; maxOut = Math.max(maxOut, o); } }
    const byId = new Map(g.nodes.map((n) => [n.id, n]));
    const border = (pt, r) => { const dx = Math.max(r.x - pt.x, 0, pt.x - (r.x + r.w)), dy = Math.max(r.y - pt.y, 0, pt.y - (r.y + r.h)); if (dx || dy) return Math.hypot(dx, dy); return Math.min(pt.x - r.x, r.x + r.w - pt.x, pt.y - r.y, r.y + r.h - pt.y); };
    let maxGap = 0, gaps = 0;
    for (const e of g.edges) { if (!e.points.length) continue; for (const [id, pt] of [[e.source, e.points[0]], [e.target, e.points[e.points.length - 1]]]) { const n = byId.get(id); if (!n || n.kind !== "code" || (n.children && n.children.length) || !vis(n)) continue; const d = border(pt, n.rect); gaps++; maxGap = Math.max(maxGap, d); } }
    const shownGap = Math.max(0, ...codes.filter((c) => c.shown).map((c) => Math.max(Math.abs(c.shown.x - c.rect.x), Math.abs(c.shown.y - c.rect.y), Math.abs(c.shown.w - c.rect.w), Math.abs(c.shown.h - c.rect.h))));
    // What each plain card's name really got (the card's own room limits the wanted step): px = nominal x zoom x its scale.
    const cardPx = codes.filter((n) => !(n.children && n.children.length)).map((n) => NOM[el.dataset.semanticLod] * g.viewport.zoom * (n.nameScale ?? 1)).sort((a, b) => a - b);
    const q = (f) => (cardPx.length ? +cardPx[Math.min(cardPx.length - 1, Math.floor(f * cardPx.length))].toFixed(2) : null);
    const centre = { x: Math.round(((p.width / 2 - g.viewport.x) / g.viewport.zoom)), y: Math.round(((p.height / 2 - g.viewport.y) / g.viewport.zoom)) };
    // Visibility experiment metrics: group geometry in world units (does a layer change keep it?), edge paths (length, detour, end gap on any visible end box incl. groups).
    const z0 = g.viewport.zoom, w0 = (n) => [Math.round((n.rect.x - p.left - g.viewport.x) / z0), Math.round((n.rect.y - p.top - g.viewport.y) / z0), Math.round(n.rect.w / z0), Math.round(n.rect.h / z0)];
    const groupsWorld = Object.fromEntries(g.nodes.filter((n) => (n.kind === "file" || n.kind === "folder") && n.alpha !== 0).map((n) => [n.id, w0(n)]));
    let eLen = 0, detourSum = 0, detourN = 0, gGap = 0, nEdges = 0;
    for (const e of g.edges) { if (e.points.length < 2) continue; nEdges++; let L = 0; for (let i = 1; i < e.points.length; i++) L += Math.hypot(e.points[i].x - e.points[i - 1].x, e.points[i].y - e.points[i - 1].y); eLen += L / z0; const a0 = e.points[0], b0 = e.points.at(-1); const st = Math.hypot(a0.x - b0.x, a0.y - b0.y); if (st > 20) { detourSum += L / st; detourN++; } for (const [id, pt] of [[e.source, a0], [e.target, b0]]) { const n = byId.get(id); if (n && (n.kind === "file" || n.kind === "folder")) gGap = Math.max(gGap, border(pt, n.rect)); } }
    const edgeStats = { n: nEdges, worldLen: Math.round(eLen), meanDetour: detourN ? +(detourSum / detourN).toFixed(2) : null, maxGroupEndGapPx: +gGap.toFixed(1) };
    const rs = window.__cogicWebglStats; const render = rs ? { visibleNodes: rs.visibleNodes ?? null, nodes: rs.nodes ?? null } : null;
    const hdrs = g.nodes.filter((n) => (n.kind === "file" || n.kind === "folder") && n.alpha !== 0 && n.header).map((n) => ({ h: n.header, hh: n.header.h })); 
    const headerPxMin = hdrs.length ? +Math.min(...hdrs.map((q) => q.hh)).toFixed(1) : null;
    return { groupsWorld, edgeStats, render, headerPxMin, nodesDrawn: g.nodes.length, cardNamePx: { n: cardPx.length, min: q(0), p10: q(0.1), median: q(0.5) }, worldCentre: centre, integrity: { cards: codes.length, overlaps, outsideGroup: outside, maxOutsidePx: +maxOut.toFixed(1), edgeEnds: gaps, maxEdgeGapPx: +maxGap.toFixed(1), shownVsBoxPx: +shownGap.toFixed(2) }, lod: el.dataset.semanticLod, zoom: +g.viewport.zoom.toFixed(4), pane: [Math.round(p.width), Math.round(p.height)], label: g.labelState, drawn, codeInView: inView,
      margins: { top: Math.round(t - p.top), bottom: Math.round(p.bottom - b), left: Math.round(l - p.left), right: Math.round(p.right - r) },
      useOfPane: +(Math.max(0, vr - vl) * Math.max(0, vb - vt) / (p.width * p.height)).toFixed(3) };
  }, NOMINAL);
  const steps = [];
  let n = 0;
  const record = async (phase) => {
    const s = await read();
    const lvl = s.lod;
    const header = lvl === "folder" || lvl === "file";
    const step = header ? s.label?.headerStep ?? 1 : s.label?.code?.step ?? 1;
    s.namePx = +(NOMINAL[lvl] * s.zoom * step).toFixed(2); s.step = step; s.secondaryOff = s.label?.code?.secondaryOff ?? null;
    s.phase = phase; s.i = n++;
    steps.push(s);
    const box = await canvas.boundingBox();
    await page.screenshot({ path: path.join(OUT, "shots", `${String(s.i).padStart(3, "0")}-${phase}-${s.lod}-z${s.zoom}.png`), clip: { x: box.x, y: box.y, width: box.width, height: box.height } });
    return s;
  };
  const wheel = async (dy) => {
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, dy); await sleep(1100);
  };
  const checks = [];
  const note = (name, ok, extra) => { checks.push({ name, ok, ...(extra ? { extra } : {}) }); console.log(ok ? "PASS" : "FAIL", name, extra ?? ""); };
  const lodNow = () => frame.evaluate(() => document.querySelector(".canvasFlow").dataset.semanticLod);
  const snap = () => frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const z = g.viewport.zoom;
    const gw = Object.fromEntries(g.nodes.filter((n) => (n.kind === "file" || n.kind === "folder") && n.alpha !== 0).map((n) => [n.id, [Math.round((n.rect.x - p.left - g.viewport.x) / z), Math.round((n.rect.y - p.top - g.viewport.y) / z), Math.round(n.rect.w / z), Math.round(n.rect.h / z)].join(",")]));
    const byId = new Map(g.nodes.map((n) => [n.id, n]));
    const border = (pt, r) => { const dx = Math.max(r.x - pt.x, 0, pt.x - (r.x + r.w)), dy = Math.max(r.y - pt.y, 0, pt.y - (r.y + r.h)); return dx || dy ? Math.hypot(dx, dy) : Math.min(pt.x - r.x, r.x + r.w - pt.x, pt.y - r.y, r.y + r.h - pt.y); };
    let gap = 0, ends = 0; for (const e of g.edges) { if (e.points.length < 2) continue; for (const [id, pt] of [[e.source, e.points[0]], [e.target, e.points.at(-1)]]) { const n = byId.get(id); if (!n) { gap = 999; continue; } if (n.children && n.children.length) continue; ends++; gap = Math.max(gap, border(pt, n.rect)); } }
    return { lod: document.querySelector(".canvasFlow").dataset.semanticLod, vp: [+g.viewport.x.toFixed(2), +g.viewport.y.toFixed(2), +z.toFixed(4)], nodes: g.nodes.length, cards: g.nodes.filter((n) => n.kind === "code").length, groups: gw, edges: g.edges.length, edgeEnds: ends, maxEdgeGapPx: +gap.toFixed(1),
      files: g.nodes.filter((n) => n.kind === "file").map((n) => ({ id: n.id, collapsed: n.collapsed, header: n.header, rect: n.rect })), folders: g.nodes.filter((n) => n.kind === "folder").map((n) => ({ id: n.id, collapsed: n.collapsed, header: n.header, rect: n.rect })) }; });
  // geometry rects are in the webview frame's coordinates; the page click needs the frame's offset (the canvas element's own box in both).
  const toPage = async (x, y) => { const box = await canvas.boundingBox(); const cr = await frame.evaluate(() => { const r = document.querySelector('[data-renderer="webgl"] canvas').getBoundingClientRect(); return { l: r.left, t: r.top }; }); return { x: box.x + (x - cr.l), y: box.y + (y - cr.t) }; };
  const clickHeader = async (kind, pick) => { const sn = await snap(); const list = (kind === "file" ? sn.files : sn.folders).filter((x) => x.header && x.header.w > 20); const t = pick(list); if (!t) return null; const pt = await toPage(t.header.x + t.header.w / 2, t.header.y + t.header.h / 2); await page.mouse.click(pt.x, pt.y, { delay: 60 }); await sleep(1500); return t; };
  const sameGroups = (a, b) => Object.keys(a).filter((k) => b[k]).every((k) => a[k] === b[k]) && Object.keys(a).filter((k) => b[k]).length > 0;
  const banner = () => frame.evaluate(() => [...document.querySelectorAll(".selectionBanner button")].map((b) => b.textContent.trim()));
  const clickBody = async (kind, pick) => { const sn = await snap(); const list = (kind === "file" ? sn.files : sn.folders).filter((x) => x.rect); const t = pick(list); if (!t) return null; const pt = await toPage(t.rect.x + t.rect.w * 0.5, t.rect.y + t.rect.h * 0.85); await page.mouse.click(pt.x, pt.y, { delay: 60 }); await sleep(1500); return t; };
  const shot = async (name) => { const box = await canvas.boundingBox(); await page.screenshot({ path: path.join(OUT, "shots", name + ".png"), clip: { x: box.x, y: box.y, width: box.width, height: box.height } }); };
  const policyName = policy + (paramsArg ? " " + paramsArg : "");
  await record("fit");
  const scen = async (ZT, PICK, MODE) => { const MULTI = MODE === "multi";
  // get to the Symbol layer, then to about ZT by wheel steps at the pane centre
  const wheelAt = async (dy) => { const b = await canvas.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.wheel(0, dy); await sleep(260); };
  const zoomNow = async () => frame.evaluate(() => window.__cogicWebglDebug.geometry().viewport.zoom);
  const pick = (skip = []) => frame.evaluate(({ how, skip }) => {
    const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect();
    const cx = p.left + p.width / 2, cy = p.top + p.height / 2;
    const cs = g.nodes.filter((n) => n.kind === "code" && n.alpha !== 0 && !skip.includes(n.id) && n.rect.x > p.left + 20 && n.rect.x + n.rect.w < p.right - 80 && n.rect.y > p.top + 20 && n.rect.y + n.rect.h < p.bottom - 20)
      .map((n) => ({ id: n.id, title: n.title, d: Math.hypot(n.rect.x + n.rect.w / 2 - cx, n.rect.y + n.rect.h / 2 - cy), hasKids: Boolean(n.children && n.children.length), w: n.rect.w / g.viewport.zoom, h: n.rect.h / g.viewport.zoom, x: n.rect.x + n.rect.w / 2, y: n.rect.y + Math.min(n.rect.h / 2, 22) }));
    if (!cs.length) { const part = g.nodes.filter((n) => n.kind === "code" && n.alpha !== 0 && !skip.includes(n.id) && n.rect.x + n.rect.w / 2 > p.left + 40 && n.rect.x + n.rect.w / 2 < p.right - 90 && n.rect.y + Math.min(n.rect.h / 2, 22) > p.top + 30 && n.rect.y + Math.min(n.rect.h / 2, 22) < p.bottom - 30).map((n) => ({ id: n.id, title: n.title, d: Math.hypot(n.rect.x + n.rect.w / 2 - cx, n.rect.y + n.rect.h / 2 - cy), hasKids: Boolean(n.children && n.children.length), w: n.rect.w / g.viewport.zoom, h: n.rect.h / g.viewport.zoom, x: n.rect.x + n.rect.w / 2, y: n.rect.y + Math.min(n.rect.h / 2, 22) })); cs.push(...part); }
    cs.sort((a, b) => a.d - b.d);
    return how === "far" ? cs.at(-1) : how === "class" ? (cs.find((c) => c.hasKids) ?? cs[0]) : cs[0];
  }, { how: PICK, skip });
  const startRec = (id) => frame.evaluate((id) => { window.__rec = []; window.__recOn = true; const t0 = performance.now(); const tick = () => { if (!window.__recOn) return; const g = window.__cogicWebglDebug.geometry(); const v = g.viewport; const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const n = id ? g.nodes.find((q) => q.id === id) : null; window.__rec.push({ t: Math.round(performance.now() - t0), x: v.x, y: v.y, z: v.zoom, tr: window.__cogicWebglStats.transitions.started, cw: n ? [Math.round((n.rect.x - p.left - v.x) / v.zoom), Math.round((n.rect.y - p.top - v.y) / v.zoom), Math.round(n.rect.w / v.zoom), Math.round(n.rect.h / v.zoom)] : null }); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, id);
  const stopRec = () => frame.evaluate(() => { window.__recOn = false; return window.__rec; });
  const cardState = (id) => frame.evaluate((id) => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const n = g.nodes.find((q) => q.id === id); if (!n) return null; const d = n.drawn ?? n.rect; return { cx: d.x + d.w / 2 - (p.left + p.width / 2), cy: d.y + d.h / 2 - (p.top + p.height / 2), w: Math.round(d.w / g.viewport.zoom), h: Math.round(d.h / g.viewport.zoom), z: +g.viewport.zoom.toFixed(3), onScreen: d.x > p.left && d.x + d.w < p.right && d.y > p.top && d.y + d.h < p.bottom }; }, id);
  const worldBoxes = () => frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const z = g.viewport.zoom; return Object.fromEntries(g.nodes.filter((n) => n.alpha !== 0).map((n) => [n.id.slice(-28), [Math.round((n.rect.x - p.left - g.viewport.x) / z), Math.round((n.rect.y - p.top - g.viewport.y) / z), Math.round(n.rect.w / z), Math.round(n.rect.h / z)]])); });
  let anchored = null;
  if (ZT > 1.0) {
    for (let k = 0; k < 60 && ((await lodNow()) !== "symbol" || (await zoomNow()) < 0.55); k++) await wheelAt(-DY);
    await sleep(1200);
    anchored = await pick();
    if (anchored) { const ap = await toPage(anchored.x, anchored.y); await page.mouse.move(ap.x, ap.y); for (let k = 0; k < 40 && (await zoomNow()) < ZT * 0.97; k++) { await page.mouse.wheel(0, -DY); await sleep(260); } }
  }
  for (let k = 0; k < 60 && ZT <= 1.0 && ((await lodNow()) !== "symbol" || (await zoomNow()) < ZT * 0.97); k++) await wheelAt(-DY);
  for (let k = 0; k < 30 && (await zoomNow()) > ZT * 1.12 && (await lodNow()) === "symbol"; k++) await wheelAt(DY);
  await sleep(1500);
  const pickId = (id) => frame.evaluate((id) => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const n = g.nodes.find((q) => q.id === id && q.kind === "code" && q.alpha !== 0); if (!n) return null; const x = n.rect.x + n.rect.w / 2, y = n.rect.y + Math.min(n.rect.h / 2, 22); if (x < p.left + 40 || x > p.right - 90 || y < p.top + 30 || y > p.bottom - 30) return null; return { id: n.id, title: n.title, x, y, hasKids: Boolean(n.children && n.children.length) }; }, id);
  const c1 = (anchored ? await pickId(anchored.id) : null) ?? await pick();
  const wb0 = c1 ? await worldBoxes() : null;
  if (!c1) { note("a card to click", false); } else {
    const before = await cardState(c1.id), z0 = await zoomNow(), st0 = await frame.evaluate(() => window.__cogicWebglStats.transitions.started);
    await startRec(c1.id);
    const pt = await toPage(c1.x, c1.y); await page.mouse.click(pt.x, pt.y, { delay: 30 });
    await sleep(1600);
    const rec = await stopRec();
    if (process.env.RAW) { const wb1 = await worldBoxes(); const moved = Object.keys(wb0).filter((k) => wb1[k] && (Math.abs(wb0[k][0] - wb1[k][0]) > 3 || Math.abs(wb0[k][1] - wb1[k][1]) > 3 || Math.abs(wb0[k][2] - wb1[k][2]) > 3 || Math.abs(wb0[k][3] - wb1[k][3]) > 3)).map((k) => [k, wb0[k].join(","), wb1[k].join(",")]); console.log("NODESCHANGED", moved.length, JSON.stringify(moved.slice(0, 8))); }
    const after = await cardState(c1.id);
    // motion segments of the camera
    const segs = []; let cur = null; let prev = rec[0];
    for (const f of rec.slice(1)) { const moved = Math.abs(f.x - prev.x) > 0.05 || Math.abs(f.y - prev.y) > 0.05 || Math.abs(f.z - prev.z) > 1e-5; if (moved) { if (!cur || f.t - cur.last > 70) { cur = { start: prev.t, z0: prev.z, x0: prev.x, y0: prev.y, last: f.t, z1: f.z }; segs.push(cur); } else { cur.last = f.t; cur.z1 = f.z; } } prev = f; }
    const st1 = await frame.evaluate(() => window.__cogicWebglStats.transitions.started);
    const lo = Math.min(...rec.map((f) => f.z)), hi = Math.max(...rec.map((f) => f.z));
    if (process.env.RAW) {
      const f0 = rec[0], fN = rec.at(-1); const dz = fN.z - f0.z || 1, dx = fN.x - f0.x || 1, dy = fN.y - f0.y || 1;
      const rows = rec.filter((f, i) => i === 0 || i === rec.length - 1 || Math.abs(f.x - rec[i - 1].x) > 0.05 || Math.abs(f.y - rec[i - 1].y) > 0.05 || Math.abs(f.z - rec[i - 1].z) > 1e-5 || f.tr !== rec[i - 1].tr);
      console.log("RAWHEAD", JSON.stringify({ title: c1.title, from: [f0.x, f0.y, f0.z].map((q) => +q.toFixed(3)), to: [fN.x, fN.y, fN.z].map((q) => +q.toFixed(3)) }));
      let last = -1;
      for (const f of rows) { if (f.t - last < 0 && f.t !== 0) continue; last = f.t; console.log("RAW", f.t + "ms", "z%", Math.round(100 * (f.z - f0.z) / dz), "x%", Math.round(100 * (f.x - f0.x) / dx), "y%", Math.round(100 * (f.y - f0.y) / dy), "layoutTr#", f.tr); }
      const gaps = rec.slice(1).map((f, i) => f.t - rec[i].t); const motion = rec.filter((f) => f.t > 250 && f.t < 560); const mg = motion.slice(1).map((f, i) => f.t - motion[i].t);
      console.log("FRAMES", JSON.stringify({ frames: rec.length, maxGapMs: Math.max(...gaps), over25: gaps.filter((g) => g > 25).length, motionMaxGap: Math.max(...mg), motionOver25: mg.filter((g) => g > 25).length, motionMean: +(mg.reduce((x, y) => x + y, 0) / mg.length).toFixed(1) }));
      const early = rec.filter((f) => f.t < 285 && (Math.abs(f.x - f0.x) > 0.01 || Math.abs(f.y - f0.y) > 0.01 || Math.abs(f.z - f0.z) > 1e-6)).map((f) => [f.t, +(f.x - f0.x).toFixed(2), +(f.y - f0.y).toFixed(2), +(f.z - f0.z).toFixed(4)]);
      console.log("EARLYNUDGE", JSON.stringify(early.slice(0, 8)));
      const cwTrack = rec.filter((f, i) => f.cw && (i === 0 || JSON.stringify(f.cw) !== JSON.stringify(rec[i - 1].cw))).map((f) => [f.t, ...f.cw]);
      console.log("CARDWORLD", JSON.stringify(cwTrack.slice(0, 14)));
      const st = await frame.evaluate(() => { const s = window.__cogicWebglStats; return { build: s.buildMs, lp: s.labelPlacement, tr: s.transitions.last }; });
      console.log("STATS", JSON.stringify(st));
    }
    console.log("CLICK", JSON.stringify({ policy: policyName, ZT, PICK, title: c1.title, zoomBefore: +z0.toFixed(3), zoomAfter: after?.z, zoomMin: +lo.toFixed(3), zoomMax: +hi.toFixed(3), segments: segs.map((q) => ({ startMs: q.start, endMs: q.last, z: [+q.z0.toFixed(3), +q.z1.toFixed(3)] })), cardBefore: before && { cx: Math.round(before.cx), cy: Math.round(before.cy), w: before.w, h: before.h }, cardAfter: after && { cx: Math.round(after.cx), cy: Math.round(after.cy), w: after.w, h: after.h, onScreen: after.onScreen }, layoutTransitions: st1 - st0 }));
    if (MULTI) {
      const c2 = await pick([c1.id]);
      if (c2) { await startRec(); const p2 = await toPage(c2.x, c2.y); await page.keyboard.down("Control"); await page.mouse.click(p2.x, p2.y, { delay: 30 }); await page.keyboard.up("Control"); await sleep(1600); const rec2 = await stopRec(); const a2 = await cardState(c2.id), a1 = await cardState(c1.id);
        let moved = 0; let pv = rec2[0]; for (const f of rec2.slice(1)) { if (Math.abs(f.x - pv.x) > 0.05 || Math.abs(f.y - pv.y) > 0.05 || Math.abs(f.z - pv.z) > 1e-5) moved++; pv = f; }
        console.log("MULTI", JSON.stringify({ policy: policyName, second: c2.title, zoomAfter: a2?.z, cameraMovedFrames: moved, second_center_px: a2 && [Math.round(a2.cx), Math.round(a2.cy)], first_center_px: a1 && [Math.round(a1.cx), Math.round(a1.cy)], secondSize: a2 && [a2.w, a2.h] })); }
    }
    if (MODE === "seq") {
      const c2 = await pick([c1.id]);
      if (c2) { const z1 = await zoomNow(); await startRec(c2.id); const p2 = await toPage(c2.x, c2.y); await page.mouse.click(p2.x, p2.y, { delay: 30 }); await sleep(1600); const rec2 = await stopRec(); const a2 = await cardState(c2.id);
        const segs2 = []; let cur2 = null, pv = rec2[0]; for (const f of rec2.slice(1)) { const mv = Math.abs(f.x - pv.x) > 0.05 || Math.abs(f.y - pv.y) > 0.05 || Math.abs(f.z - pv.z) > 1e-5; if (mv) { if (!cur2 || f.t - cur2.last > 70) { cur2 = { s: pv.t, last: f.t }; segs2.push(cur2); } else cur2.last = f.t; } pv = f; }
        console.log("SEQ", JSON.stringify({ policy: policyName, ZT, second: c2.title, zoomBefore: +z1.toFixed(3), zoomAfter: a2?.z, segments: segs2.map((q) => [q.s, q.last]), center_px: a2 && [Math.round(a2.cx), Math.round(a2.cy)], size: a2 && [a2.w, a2.h], zoomMin: +Math.min(...rec2.map((f) => f.z)).toFixed(3) })); }
    }
    if (MODE === "wheel") {
      const c2 = await pick([c1.id]);
      if (c2) {
        const z1 = await zoomNow(); const p2 = await toPage(c2.x, c2.y);
        await page.mouse.click(p2.x, p2.y, { delay: 30 });
        await sleep(150);
        const zMid = await zoomNow(); await wheelAt(DY); // zoom out one step while the move runs
        const zA = await zoomNow(); await sleep(800); const zB = await zoomNow();
        await wheelAt(-DY); const zC = await zoomNow();
        console.log("WHEELDURING", JSON.stringify({ policy: policyName, ZT, zoomBeforeClick: +z1.toFixed(3), zoomAtWheel: +zMid.toFixed(3), zoomRightAfterWheel: +zA.toFixed(3), zoomLater: +zB.toFixed(3), zoomAfterNextWheel: +zC.toFixed(3), stoppedAtWheel: Math.abs(zB - zA) < 0.03, wheelStillWorks: Math.abs(zC - zB) > 0.01 }));
      }
    }
  }
  };
  const clearAndFit = async () => { const clr = frame.getByRole("button", { name: "Clear", exact: true }); if (await clr.count()) { await clr.first().click({ delay: 40 }); await sleep(800); } await frame.locator('button[title="Fit Graph"]').click({ delay: 40 }); await sleep(2200); };
  for (const spec of (process.env.SCEN ?? "0.6:near").split(";")) { const [z, how, multi] = spec.split(":"); await clearAndFit(); await scen(Number(z), how, multi ?? ""); }
  fs.writeFileSync(path.join(OUT, "symclick.json"), JSON.stringify({ params: paramsArg ?? null, checks }, null, 1));
  fs.writeFileSync(path.join(OUT, "steps.json"), JSON.stringify({ policy, params: paramsArg ?? null, steps }, null, 1));
  console.log("done", steps.length);
} catch (e) {
  console.error("FAILED", e?.message ?? e);
  process.exitCode = 1;
} finally {
  await app?.close().catch(() => {});
}
