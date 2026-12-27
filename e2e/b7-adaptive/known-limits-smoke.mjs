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
  globalThis.__initBounds = await frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); let l = 1e9, t = 1e9, r = -1e9, b = -1e9; for (const n of g.nodes) { if (n.alpha === 0) continue; l = Math.min(l, n.rect.x); t = Math.min(t, n.rect.y); r = Math.max(r, n.rect.x + n.rect.w); b = Math.max(b, n.rect.y + n.rect.h); } return { l: Math.round(l - p.left), t: Math.round(t - p.top), r: Math.round(p.right - r), b: Math.round(p.bottom - b), w: Math.round(p.width), h: Math.round(p.height), zoom: +g.viewport.zoom.toFixed(3) }; }).catch(() => null);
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
  const chips = () => frame.evaluate(() => [...document.querySelectorAll(".cgFocusBar input, .cgFocusChip, [class*=ocusChip]")].map((e) => e.value ?? e.textContent).filter(Boolean));
  const focusText = () => frame.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Clear"); return b ? "Focus: " + b.parentElement.textContent.replace(/s+/g, " ").trim() : null; });
  const zoomNow = async () => (await snap()).vp[2];
  const shot = async (name) => { const box = await canvas.boundingBox(); await page.screenshot({ path: path.join(OUT, "shots", name + ".png"), clip: { x: box.x, y: box.y, width: box.width, height: box.height } }); };
  const T1 = "totalWeight()", T2 = "estimateShipping()";
  const card = (title) => frame.evaluate((t) => { const g = window.__cogicWebglDebug.geometry(); const z = g.viewport.zoom; const n = g.nodes.find((q) => q.kind === "code" && q.title === t && q.alpha !== 0); if (!n) return null; const d = n.drawn ?? n.rect; return { lod: g.labelState.lod, zoom: +z.toFixed(2), size: [Math.round(d.w / z), Math.round(d.h / z)], compact: n.secondaryHidden, nameScale: n.nameScale, sel: Boolean(n.selected) }; }, title);
  const cardPt = (t) => frame.evaluate((t) => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const n = g.nodes.find((q) => q.kind === "code" && q.title === t && q.alpha !== 0); if (!n) return null; const x = n.rect.x + n.rect.w / 2, y = n.rect.y + Math.min(n.rect.h / 2, 22); return x > p.left && x < p.right && y > p.top && y < p.bottom ? { x, y } : null; }, t);
  const clickCard = async (t, ctrl) => { const c = await cardPt(t); if (!c) return false; const pt = await toPage(c.x, c.y); if (ctrl) await page.keyboard.down("Control"); await page.mouse.click(pt.x, pt.y, { delay: 30 }); if (ctrl) await page.keyboard.up("Control"); await sleep(1800); return true; };
  const reset = async () => { const clr = frame.getByRole("button", { name: /^Clear focus$/i }); if (await clr.count()) { await clr.first().click({ delay: 40 }); await sleep(800); } await frame.locator('button[title="Fit Graph"]').click({ delay: 40 }); await sleep(2200); };
  const view = async (v) => { await frame.locator('button[data-view="' + v + '"]').click({ delay: 40 }); await sleep(1500); };
  const zoomTo = async (t, z) => { const c = await cardPt(t); if (!c) return; const p0 = await toPage(c.x, c.y); await page.mouse.move(p0.x, p0.y); for (let k = 0; k < 40 && (await frame.evaluate(() => window.__cogicWebglDebug.geometry().viewport.zoom)) < z; k++) { await page.mouse.wheel(0, -DY); await sleep(240); } await sleep(900); };
  const wheelTo = async (z) => { for (let k = 0; k < 50; k++) { const cur = await frame.evaluate(() => window.__cogicWebglDebug.geometry().viewport.zoom); if (Math.abs(cur - z) / z < 0.07) break; const b = await canvas.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.wheel(0, cur > z ? DY : -DY); await sleep(230); } await sleep(800); };
  const expr = async () => { const c = await card(T1); const lab = await frame.evaluate(() => window.__cogicWebglDebug.geometry().labelState.code); return c && { lod: c.lod, zoom: c.zoom, compact: c.compact, nameScale: c.nameScale, step: lab.step, secondaryOff: lab.secondaryOff }; };
  const integrity = () => frame.evaluate(() => {
    const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const z = g.viewport.zoom;
    const w = (n) => ({ id: n.id, kind: n.kind, parent: null, x: (n.rect.x - p.left - g.viewport.x) / z, y: (n.rect.y - p.top - g.viewport.y) / z, w: (n.drawn ?? n.rect).w / z, h: (n.drawn ?? n.rect).h / z, gw: n.rect.w / z, gh: n.rect.h / z });
    const nodes = g.nodes.filter((n) => n.alpha !== 0).map(w); const codes = nodes.filter((n) => n.kind === "code"); const groups = nodes.filter((n) => n.kind === "file");
    let overlaps = 0; for (let a = 0; a < codes.length; a++) for (let b = a + 1; b < codes.length; b++) { const A = codes[a], B = codes[b]; if (Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x) > 1 && Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y) > 1) overlaps++; }
    let outside = 0; for (const c of codes) { const cx = c.x + c.w / 2, cy = c.y + c.h / 2; const gr = groups.find((q) => cx > q.x && cx < q.x + q.gw && cy > q.y && cy < q.y + q.gh); if (gr && (c.x < gr.x - 1 || c.y < gr.y - 1 || c.x + c.w > gr.x + gr.gw + 1 || c.y + c.h > gr.y + gr.gh + 1)) outside++; }
    let gOverlaps = 0; for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) { const A = groups[a], B = groups[b]; if (Math.min(A.x + A.gw, B.x + B.gw) - Math.max(A.x, B.x) > 1 && Math.min(A.y + A.gh, B.y + B.gh) - Math.max(A.y, B.y) > 1) gOverlaps++; }
    const byId = new Map(g.nodes.map((n) => [n.id, n])); const border = (pt, r) => { const dx = Math.max(r.x - pt.x, 0, pt.x - (r.x + r.w)), dy = Math.max(r.y - pt.y, 0, pt.y - (r.y + r.h)); return dx || dy ? Math.hypot(dx, dy) : Math.min(pt.x - r.x, r.x + r.w - pt.x, pt.y - r.y, r.y + r.h - pt.y); };
    let gap = 0; for (const e of g.edges) { if (e.points.length < 2) continue; for (const [id, pt] of [[e.source, e.points[0]], [e.target, e.points.at(-1)]]) { const n = byId.get(id); if (!n || n.alpha === 0 || (n.children && n.children.length)) continue; gap = Math.max(gap, border(pt, n.drawn ?? n.rect)); } }
    return { cards: codes.length, cardOverlaps: overlaps, cardsOutsideGroup: outside, groupOverlaps: gOverlaps, maxEdgeEndGapPx: +gap.toFixed(1), groupBoxes: Object.fromEntries(groups.map((q) => [q.id.slice(-18), [Math.round(q.x), Math.round(q.y), Math.round(q.gw), Math.round(q.gh)]])) };
  });
  const inspectorText = () => frame.evaluate(() => document.body.innerText.includes("SELECTED NODE") ? (document.body.innerText.match(/SELECTED NODE[\s\S]{0,120}/)?.[0] ?? "").replace(/\s+/g, " ") : null);
  const setups = {
    "1 auto zoom to Symbol": async () => { for (let k = 0; k < 60 && (await lodNow()) !== "symbol"; k++) { const b = await canvas.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.wheel(0, -DY); await sleep(220); } await sleep(1000); },
    "2 manual Symbol View": async () => { await view("symbol"); },
    "3 manual Folder View, opened by clicks": async () => { await view("folder"); const f0 = await snap(); const folder = f0.folders.find((x) => x.collapsed && /shipping/.test(x.id)); if (folder) { await clickBody("folder", (l) => l.find((x) => x.id === folder.id)); await sleep(1500); const f1 = await snap(); const file = f1.files.find((x) => /shipping/.test(x.id) && x.collapsed); if (file) { await clickBody("file", (l) => l.find((x) => x.id === file.id)); await sleep(1500); } } },
    "4 manual File View, opened by a click": async () => { await view("file"); const g0 = await snap(); const gf = g0.files.find((x) => /shipping/.test(x.id) && x.collapsed); if (gf) { await clickBody("file", (l) => l.find((x) => x.id === gf.id)); await sleep(1500); } },
    "5 Auto File layer, opened by a click": async () => { await view("auto"); const h0 = await snap(); const hf = h0.files.find((x) => /shipping/.test(x.id) && x.collapsed); if (hf) { await clickBody("file", (l) => l.find((x) => x.id === hf.id)); await sleep(1500); } },
  };
  // ---- helpers for labels and centred labels (from the label smokes) ----
  const labelStats = () => frame.evaluate(() => {
    const L = window.__cogicWebglDebug.labels(); const g = window.__cogicWebglDebug.geometry(); const z = g.viewport.zoom; const p = document.querySelector(".canvasFlow").getBoundingClientRect();
    const rects = L.filter((l) => !l.covered && l.alpha > 0).map((l) => ({ edge: l.edgeId, x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h }));
    const inView = (r) => { const sx = r.x * z + g.viewport.x + p.left, sy = r.y * z + g.viewport.y + p.top; return sx < p.right && sx + r.w * z > p.left && sy < p.bottom && sy + r.h * z > p.top; };
    const vis = rects.filter(inView); const ov = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
    let pairs = 0; for (let a = 0; a < vis.length; a++) for (let b = a + 1; b < vis.length; b++) if (ov(vis[a], vis[b])) pairs++;
    const nodes = g.nodes.filter((n) => n.alpha !== 0).map((n) => ({ kind: n.kind, x: (n.rect.x - p.left - g.viewport.x) / z, y: (n.rect.y - p.top - g.viewport.y) / z, w: (n.drawn ?? n.rect).w / z, h: (n.drawn ?? n.rect).h / z, header: n.header ? { x: (n.header.x - p.left - g.viewport.x) / z, y: (n.header.y - p.top - g.viewport.y) / z, w: n.header.w / z, h: n.header.h / z } : null }));
    let onCard = 0; for (const r of vis) for (const n of nodes) if (n.kind === "code" && ov(r, n)) onCard++;
    const cl = g.nodes.filter((n) => n.labelBlock && n.alpha !== 0).map((n) => n.labelBlock); const inside = (q, r) => q.x > r.x && q.x < r.x + r.w && q.y > r.y && q.y < r.y + r.h;
    let crossing = 0; const crossIds = []; for (const e of g.edges) { if (e.points.length < 2) continue; let hit = false; for (let k = 1; k < e.points.length && !hit; k++) for (let u = 0; u <= 6 && !hit; u++) { const a = e.points[k - 1], b = e.points[k]; const q = { x: a.x + (b.x - a.x) * u / 6, y: a.y + (b.y - a.y) * u / 6 }; for (const r of cl) if (inside(q, r)) hit = true; } if (hit) { crossing++; crossIds.push(e.id + " " + e.source.slice(-22) + " -> " + e.target.slice(-22) + " pts " + e.points.length); } }
    return { labels: vis.length, overlappingPairs: pairs, onCard, edgesCrossingCentreLabels: crossing, crossIds, centreLabels: cl.length, unclear: window.__cogicWebglStats?.labelPlacement?.unclear ?? null };
  });
  const focusChips = () => frame.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Clear"); return b ? b.parentElement.textContent.replace(/s+/g, " ").trim() : null; });
  await record("fit");
  const fitGraph = async () => { await frame.locator('button[title="Fit Graph"]').dispatchEvent("click"); await sleep(2200); };
  const clearFocus = async () => { const c = frame.getByRole("button", { name: /^Clear focus$/i }); if (await c.count()) await c.first().dispatchEvent("click"); await sleep(1200); };
  const T = (re) => (re instanceof RegExp ? re : new RegExp(re));
  const vp = () => frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); const el = document.querySelector(".canvasFlow"); const p = el.getBoundingClientRect(); let l = 1e9, t = 1e9, r = -1e9, b = -1e9; for (const n of g.nodes) { if (n.alpha === 0) continue; l = Math.min(l, n.rect.x); t = Math.min(t, n.rect.y); r = Math.max(r, n.rect.x + n.rect.w); b = Math.max(b, n.rect.y + n.rect.h); } return { x: g.viewport.x, y: g.viewport.y, zoom: g.viewport.zoom, lod: el.dataset.semanticLod, pane: { w: p.width, h: p.height }, bounds: { l: l - p.left, t: t - p.top, r: r - p.left, b: b - p.top } }; });
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const fitG = async () => { await frame.locator('button[title="Fit Graph"]').dispatchEvent("click"); await sleep(2200); };
  const altWheel = async (dy, n) => { const box = await canvas.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.keyboard.down("Alt"); for (let k = 0; k < n; k++) { await page.mouse.wheel(0, dy); await sleep(60); } await page.keyboard.up("Alt"); await sleep(1200); };
  const plainWheel = async (dy, n) => { const box = await canvas.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); for (let k = 0; k < n; k++) { await page.mouse.wheel(0, dy); await sleep(90); } await sleep(1500); };
  // ===== known limitations: each condition judged by expected vs measured =====
  const labelStats2 = () => frame.evaluate(() => { const L = window.__cogicWebglDebug.labels(); const g = window.__cogicWebglDebug.geometry(); const z = g.viewport.zoom; const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const rects = L.filter((l) => !l.covered && l.alpha > 0).map((l) => ({ id: l.edgeId, x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h })); const inView = (r) => { const sx = r.x * z + g.viewport.x + p.left, sy = r.y * z + g.viewport.y + p.top; return sx < p.right && sx + r.w * z > p.left && sy < p.bottom && sy + r.h * z > p.top; }; const v = rects.filter(inView); let pairs = 0; for (let a = 0; a < v.length; a++) for (let b = a + 1; b < v.length; b++) { const A = v[a], B = v[b]; if (Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x) > 1 && Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y) > 1) pairs++; } const st = window.__cogicWebglStats?.labelPlacement ?? null; return { labels: v.length, pairs, unclear: st && st.unclear, leaders: st && st.leaders, wrapped: st && st.wrapped, pos: Object.fromEntries(v.map((r) => [r.id, [Math.round(r.x), Math.round(r.y)]])) }; });
  const decisions = () => frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); const r = window.__cogicWebglDebug.refiner(g.edges.map((e) => e.id)); const m = {}; for (const d of r) { const k = d.method + (d.reason ? ":" + d.reason.split(";")[0] : ""); m[k] = (m[k] ?? 0) + 1; } return m; });
  const boundsNow = () => frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); let l = 1e9, t = 1e9, r = -1e9, b = -1e9; for (const n of g.nodes) { if (n.alpha === 0) continue; l = Math.min(l, n.rect.x); t = Math.min(t, n.rect.y); r = Math.max(r, n.rect.x + n.rect.w); b = Math.max(b, n.rect.y + n.rect.h); } return { l: Math.round(l - p.left), t: Math.round(t - p.top), r: Math.round(p.right - r), b: Math.round(p.bottom - b), w: Math.round(p.width), h: Math.round(p.height), zoom: g.viewport.zoom }; });
  // 1. D-FRAME-01: the framing right after Generate (before any Fit) shows the whole graph and is centred
  const bA = globalThis.__initBounds;
  note("L1 D-FRAME-01: right after Generate the whole graph is inside the pane (margins >= -2 px) and centred (left/right and top/bottom differ by <= 6 px)", Boolean(bA) && bA.l >= -2 && bA.t >= -2 && bA.r >= -2 && bA.b >= -2 && Math.abs(bA.l - bA.r) <= 6 && Math.abs(bA.t - bA.b) <= 6, JSON.stringify(bA));
  await frame.locator('button[title="Fit Graph"]').dispatchEvent("click"); await sleep(2200);
  const bF = await boundsNow();
  note("L1b Fit Graph shows the whole graph (margins >= -2 px)", bF.l >= -2 && bF.t >= -2 && bF.r >= -2 && bF.b >= -2, JSON.stringify(bF));
  // 2. fallbacks of the centred-label detour: with a few groups shown
  await view("file"); await sleep(1200);
  for (let k = 0; k < 3; k++) { const sn = await snap(); const t = sn.files.find((x) => x.collapsed && x.header && x.header.w > 8); if (t) { await clickBody("file", (l) => l.find((x) => x.id === t.id)); await sleep(900); await frame.locator('button[title="Fit Graph"]').dispatchEvent("click"); await sleep(1500); } }
  await sleep(3000); const dec = await decisions();
  const fb = Object.entries(dec).filter(([k]) => /^fallback/.test(k)).reduce((a, [, n]) => a + n, 0);
  note("L2 centred-label detour: no route is left in fallback (every blocked route found a way round)", fb === 0, JSON.stringify(dec));
  // 3. label overlaps and leaders at this state, then during Detail expansion and release (7)
  const ls0 = await labelStats2();
  note("L3 labels at rest: no overlapping pair, no unplaced label; leaders counted", ls0.pairs === 0 && (ls0.unclear ?? 0) === 0, JSON.stringify({ labels: ls0.labels, pairs: ls0.pairs, unclear: ls0.unclear, leaders: ls0.leaders, wrapped: ls0.wrapped }));
  const cards = await frame.evaluate(() => window.__cogicWebglDebug.geometry().nodes.filter((n) => n.kind === "code" && n.alpha !== 0).map((n) => n.title));
  const samples = [];
  const sampleLoop = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { samples.push({ t: Date.now() - t0, ...(await labelStats2()) }); await sleep(90); } };
  if (cards[0]) { await clickCard(cards[0]); }
  if (cards[1]) { await page.keyboard.down("Control"); await clickCard(cards[1], true); await page.keyboard.up("Control"); }
  const exp = []; const t00 = Date.now(); for (let k = 0; k < 14; k++) { exp.push(await labelStats2()); await sleep(100); }
  const maxPairsExpand = Math.max(...exp.map((s) => s.pairs));
  await clearFocus(); const rel = []; for (let k = 0; k < 14; k++) { rel.push(await labelStats2()); await sleep(100); }
  const maxPairsRelease = Math.max(...rel.map((s) => s.pairs)); console.log("PAIRSEQ", JSON.stringify({ expand: exp.map((x) => [x.labels, x.pairs]), release: rel.map((x) => [x.labels, x.pairs]) }));
  if (maxPairsRelease > 0) console.log("OVERLAP_DETAIL", JSON.stringify(await frame.evaluate(() => { const L = window.__cogicWebglDebug.labels().filter((l) => !l.covered && l.alpha > 0); const out = []; for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) { const A = { x: L[a].x - L[a].w / 2, y: L[a].y - L[a].h / 2, w: L[a].w, h: L[a].h }, B = { x: L[b].x - L[b].w / 2, y: L[b].y - L[b].h / 2, w: L[b].w, h: L[b].h }; if (Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x) > 1 && Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y) > 1) out.push([[L[a].edgeId && L[a].edgeId.slice(-70), L[a].badge, Math.round(A.x), Math.round(A.y), Math.round(A.w), Math.round(A.h)], [L[b].edgeId && L[b].edgeId.slice(-70), L[b].badge, Math.round(B.x), Math.round(B.y), Math.round(B.w), Math.round(B.h)]]); } return { all: L.map((l) => [l.edgeId && l.edgeId.slice(-60), l.badge, Math.round(l.x), Math.round(l.y)]), overlaps: out }; })));
  const settled = rel.at(-1).pos, before = ls0.pos; let drift = 0; for (const k of Object.keys(before)) if (settled[k] && (Math.abs(settled[k][0] - before[k][0]) > 2 || Math.abs(settled[k][1] - before[k][1]) > 2)) drift++;
  note("L7 label re-placement during Detail expansion and release: no overlapping pair in any sample, and after release every label is back at its position", maxPairsExpand === 0 && maxPairsRelease === 0 && drift === 0, JSON.stringify({ samples: exp.length + rel.length, maxPairsExpand, maxPairsRelease, driftedLabels: drift }));
  // 4. high-zoom Symbol click: at 1.8 and 2.2 the card is centred, zoom kept, one camera move
  const vzoom = () => frame.evaluate(() => window.__cogicWebglDebug.geometry().viewport.zoom);
  const centreOff = (title) => frame.evaluate((t) => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const n = g.nodes.find((q) => q.kind === "code" && q.title === t && q.alpha !== 0); if (!n) return null; const d = n.drawn ?? n.rect; return { dx: Math.round(d.x + d.w / 2 - p.left - p.width / 2), dy: Math.round(d.y + d.h / 2 - p.top - p.height / 2), w: p.width, h: p.height }; }, title);
  for (const target of [1.8, 2.2]) {
    await clearFocus(); await frame.locator('button[title="Fit Graph"]').dispatchEvent("click"); await sleep(1500);
    if (cards[0]) { await clickCard(cards[0]); await sleep(1500); }
    for (let k = 0; k < 40 && Math.abs((await vzoom()) - target) / target > 0.06; k++) { const box = await canvas.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.wheel(0, (await vzoom()) > target ? DY : -DY); await sleep(260); }
    await sleep(800); const z0 = await vzoom();
    const other = await frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const cx = p.left + p.width / 2, cy = p.top + p.height / 2; const vis = g.nodes.filter((q) => q.kind === "code" && q.alpha !== 0 && q.rect.x > p.left + 4 && q.rect.x + q.rect.w < p.right - 4 && q.rect.y > p.top + 4 && q.rect.y + q.rect.h < p.bottom - 4).map((q) => ({ t: q.title, d: Math.hypot(q.rect.x + q.rect.w / 2 - cx, q.rect.y + q.rect.h / 2 - cy) })).sort((a, b) => b.d - a.d); return vis.length ? vis[0].t : null; });
    if (!other) { console.log("SKIP_HIGHZOOM_NO_VISIBLE_CARD", target); continue; }
    const t0 = Date.now(); const ok = await clickCard(other); await sleep(900); const z1 = await vzoom(); const off = await centreOff(other);
    note("L4 Symbol click at zoom " + target + ": zoom kept (+-2 %), the card ends within 6 % of the pane centre", ok && Math.abs(z1 - z0) / z0 < 0.02 && off && Math.abs(off.dx) < off.w * 0.06 && Math.abs(off.dy) < off.h * 0.06, JSON.stringify({ z0: +z0.toFixed(3), z1: +z1.toFixed(3), off }));
  }
  // 5. several groups wipe at once: a layer change with many groups changing; no clip or ghost may stay afterwards
  await clearFocus(); await view("symbol"); await sleep(1500); await view("folder"); await sleep(250);
  const mid = await frame.evaluate(() => ({ stats: window.__cogicWebglStats?.wipe ?? null }));
  await sleep(1500); const after = await frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); return { nodes: g.nodes.filter((n) => n.alpha !== 0).length, lod: document.querySelector(".canvasFlow").dataset.semanticLod }; });
  const rest = await frame.evaluate(() => window.__cogicWebglStats?.wipe ?? null);
  note("L5 several groups wiping at once (Symbol -> Folder layer): the state ends committed (Folder layer, nodes drawn) and no wipe is still running 1.5 s later", after.lod === "folder" && after.nodes > 0 && (rest === null || !rest.active), JSON.stringify({ mid, after, rest }));
  // 6. long class member signatures: find the class card with the longest member subtitles and check the drawn card stays within the Detail width cap
  await view("symbol"); await sleep(1500);
  const clsRows = await frame.evaluate(() => window.__cogicWebglDebug.geometry().nodes.filter((n) => n.kind === "code" && n.children && n.children.length).map((n) => ({ t: n.title, w: Math.round((n.drawn ?? n.rect).w / window.__cogicWebglDebug.geometry().viewport.zoom), kids: n.children.length })).sort((a, b) => b.kids - a.kids).slice(0, 3));
  console.log("CLASSCARDS", JSON.stringify(clsRows));
  if (clsRows.length) note("L6 class cards stay within the maximum card width (440 world px)", clsRows.every((c) => c.w <= 440), JSON.stringify(clsRows)); else console.log("NA_L6 no class card in this project");
  await page.screenshot({ path: path.join(OUT, "shots", "classcards.png") });
  const failed = checks.filter((c) => !c.ok); console.log("SUMMARY", checks.length - failed.length, "pass", failed.length, "fail");
    fs.writeFileSync(path.join(OUT, "smoke17.json"), JSON.stringify({ params: paramsArg ?? null, checks }, null, 1));
  fs.writeFileSync(path.join(OUT, "steps.json"), JSON.stringify({ policy, params: paramsArg ?? null, steps }, null, 1));
  console.log("done", steps.length);
} catch (e) {
  console.error("FAILED", e?.message ?? e, String(e?.stack).split(String.fromCharCode(10)).slice(0, 6).join(" | "));
  process.exitCode = 1;
} finally {
  await app?.close().catch(() => {});
}
