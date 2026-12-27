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
  // ===== formal large-graph run: repeated by the caller; one JSON per run =====
  const D2 = process.env.D2 === "1";
  let cdp = null; try { cdp = await page.context().newCDPSession(page); await cdp.send("Performance.enable"); } catch {}
  const startSampler = () => frame.evaluate(() => { window.__fs = { t: [], lt: 0, on: true, id: Math.random() }; const my = window.__fs; try { my.obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) my.lt += e.duration; }); my.obs.observe({ entryTypes: ["longtask"] }); } catch {} const loop = (n) => { if (!my.on) return; my.t.push(n); requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
  const stopSampler = () => frame.evaluate(() => { const s = window.__fs; s.on = false; try { s.obs.disconnect(); } catch {} const d = []; for (let i = 1; i < s.t.length; i++) d.push(s.t[i] - s.t[i - 1]); d.sort((a, b) => a - b); const q = (f) => (d.length ? d[Math.min(d.length - 1, Math.floor(f * d.length))] : null); return { frames: d.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: d.length ? d[d.length - 1] : null, over33: d.filter((x) => x > 33).length, over100: d.filter((x) => x > 100).length, longTaskMs: Math.round(s.lt) }; });
  const procMetrics = () => app.evaluate(({ app: a }) => a.getAppMetrics().map((m) => ({ type: m.type, cpu: m.cpu.percentCPUUsage, memMB: Math.round((m.memory.workingSetSize || 0) / 1024) }))).catch(() => []);
  const gc = async () => { if (!cdp) return null; try { await cdp.send("HeapProfiler.collectGarbage"); await sleep(250); await cdp.send("HeapProfiler.collectGarbage"); const u = await cdp.send("Runtime.getHeapUsage"); return Math.round(u.usedSize / 1048576); } catch { return null; } };
  const wsStats = () => frame.evaluate(() => { const s = window.__cogicWebglStats; if (!s) return null; const out = {}; const walk = (o, p) => { for (const [k, v] of Object.entries(o)) { if (typeof v === "number" && /ms|time|count|nodes|edges|textures|sprites|rebuild|route|label/i.test(k)) out[p + k] = Math.round(v * 100) / 100; else if (v && typeof v === "object" && !Array.isArray(v) && p.length < 24) walk(v, p + k + "."); } }; walk(s, ""); return out; });
  const results = { meta: { d2: D2, policy: policy }, ops: {} };
  const measure = async (label, action, tail = 1200) => {
    const m0 = cdp ? await cdp.send("Performance.getMetrics").catch(() => null) : null; const p0 = await procMetrics(); const w0 = Date.now();
    await startSampler(); const t0 = Date.now(); await action(); const actionMs = Date.now() - t0; await sleep(tail);
    const s = await stopSampler(); const wall = Date.now() - w0; const m1 = cdp ? await cdp.send("Performance.getMetrics").catch(() => null) : null; const p1 = await procMetrics();
    const met = (m, n) => m?.metrics?.find((x) => x.name === n)?.value ?? null;
    const task = m0 && m1 ? (met(m1, "TaskDuration") - met(m0, "TaskDuration")) : null; const script = m0 && m1 ? (met(m1, "ScriptDuration") - met(m0, "ScriptDuration")) : null; const layout = m0 && m1 ? (met(m1, "LayoutDuration") - met(m0, "LayoutDuration")) : null;
    const gpu = p1.filter((x) => x.type === "GPU").map((x) => x.cpu); const tab = p1.filter((x) => x.type === "Tab").map((x) => x.cpu);
    const r = { ...s, actionMs, wallMs: wall, mainThreadTaskS: task && +task.toFixed(3), scriptS: script && +script.toFixed(3), layoutS: layout && +layout.toFixed(3), gpuProcCpuPct: gpu.length ? +Math.max(...gpu).toFixed(1) : null, tabProcCpuPct: tab.length ? +Math.max(...tab).toFixed(1) : null };
    results.ops[label] = r; console.log("PERF", label, JSON.stringify({ p95: r.p95 && +r.p95.toFixed(1), max: r.max && +r.max.toFixed(1), o33: r.over33, o100: r.over100, lt: r.longTaskMs, task: r.mainThreadTaskS, gpu: r.gpuProcCpuPct })); return r;
  };
  const viewTo = async (v) => { await frame.locator('button[data-view="' + v + '"]').dispatchEvent("click"); };
  // the prelude's corner click can select/show/focus a group under D2 (big group geometry fills the corner): start every run from the clean default state
  await clearFocus(); await view("symbol"); await sleep(1200); await view("auto"); await sleep(2000); await clearFocus(); await frame.locator('button[title="Fit Graph"]').dispatchEvent("click"); await sleep(1800);
  results.startFocus = await frame.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /Clear focus/i.test(x.title || x.getAttribute("aria-label") || "")); return b ? b.parentElement.textContent.replace(/s+/g, " ").trim().slice(0, 60) : null; });
  results.graphDefault = await frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); return { nodes: g.nodes.length, edges: g.edges.length }; });
  results.heapStartMiB = await gc();
  await measure("default:fit", async () => { await frame.locator('button[title="Fit Graph"]').dispatchEvent("click"); await sleep(1500); });
  await measure("default:wheel-in x30", async () => { const box = await canvas.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); for (let k = 0; k < 30; k++) { await page.mouse.wheel(0, -DY); await sleep(30); } });
  await measure("default:wheel-out x30", async () => { const box = await canvas.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); for (let k = 0; k < 30; k++) { await page.mouse.wheel(0, DY); await sleep(30); } });
  // ---- all groups open: the manual Symbol view ----
  await measure("allopen:enter Symbol view", async () => { await viewTo("symbol"); await sleep(1500); }, 2500);
  results.graphAllOpen = await frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); return { nodes: g.nodes.length, cards: g.nodes.filter((n) => n.kind === "code").length, edges: g.edges.length }; });
  console.log("ALLOPEN", JSON.stringify(results.graphAllOpen));
  results.statsAllOpen = await wsStats();
  const integ2 = () => frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const z = g.viewport.zoom; const codes = g.nodes.filter((n) => n.kind === "code" && n.alpha !== 0).map((n) => { const d = n.drawn ?? n.rect; return { x: (d.x - p.left - g.viewport.x) / z, y: (d.y - p.top - g.viewport.y) / z, w: d.w / z, h: d.h / z }; }); let ov = 0; for (let a = 0; a < codes.length; a++) for (let b = a + 1; b < codes.length; b++) { const A = codes[a], B = codes[b]; if (Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x) > 1 && Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y) > 1) ov++; } const byId = new Map(g.nodes.map((n) => [n.id, n])); const border = (pt, r) => { const dx = Math.max(r.x - pt.x, 0, pt.x - (r.x + r.w)), dy = Math.max(r.y - pt.y, 0, pt.y - (r.y + r.h)); return dx || dy ? Math.hypot(dx, dy) : Math.min(pt.x - r.x, r.x + r.w - pt.x, pt.y - r.y, r.y + r.h - pt.y); }; let gap = 0, n = 0; for (const e of g.edges) { if (e.points.length < 2) continue; for (const [id, pt] of [[e.source, e.points[0]], [e.target, e.points.at(-1)]]) { const nd = byId.get(id); if (!nd || nd.alpha === 0 || (nd.children && nd.children.length)) continue; gap = Math.max(gap, border(pt, nd.drawn ?? nd.rect)); n++; } } const L = window.__cogicWebglDebug.labels(); const lab = L.filter((l) => !l.covered && l.alpha > 0).map((l) => ({ x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h })); let lp = 0; for (let a = 0; a < lab.length; a++) for (let b = a + 1; b < lab.length; b++) { const A = lab[a], B = lab[b]; if (Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x) > 1 && Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y) > 1) lp++; } return { cards: codes.length, cardOverlaps: ov, maxEdgeEndGapPx: +gap.toFixed(1), edgeEnds: n, labels: lab.length, labelOverlapPairs: lp }; });
  results.integrityAllOpen = await integ2(); console.log("INTEGRITY", JSON.stringify(results.integrityAllOpen));
  await measure("allopen:fit", async () => { await frame.locator('button[title="Fit Graph"]').dispatchEvent("click"); await sleep(1500); });
  await measure("allopen:wheel-in x30", async () => { const box = await canvas.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); for (let k = 0; k < 30; k++) { await page.mouse.wheel(0, -DY); await sleep(30); } });
  await measure("allopen:wheel-out x30", async () => { const box = await canvas.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); for (let k = 0; k < 30; k++) { await page.mouse.wheel(0, DY); await sleep(30); } });
  await measure("allopen:pan", async () => { const box = await canvas.boundingBox(); const sx = box.x + 8, sy = box.y + 8; await page.mouse.move(sx, sy); await page.mouse.down(); for (let k = 1; k <= 30; k++) await page.mouse.move(sx + k * 8, sy + k * 4); await page.mouse.up(); });
  for (const v of ["file", "folder", "symbol", "file", "symbol"]) await measure("allopen:view " + v, async () => { await viewTo(v); await sleep(1200); }, 1500);
  results.integrityAfterViews = await integ2();
  if (D2) {
    await viewTo("file"); await sleep(1500); await frame.locator('button[title="Fit Graph"]').dispatchEvent("click"); await sleep(1500);
    const pickFile = async () => { const sn = await snap(); return sn.files.find((x) => x.collapsed && x.header && x.header.w > 8); };
    await measure("D2:show group", async () => { const t = await pickFile(); if (t) await clickBody("file", (l) => l.find((x) => x.id === t.id)); }, 1800);
    const cardTitles = await frame.evaluate(() => window.__cogicWebglDebug.geometry().nodes.filter((n) => n.kind === "code" && n.alpha !== 0).map((n) => n.title));
    results.d2ShownCards = cardTitles.length;
    await measure("D2:single Focus (Detail)", async () => { if (cardTitles[0]) await clickCard(cardTitles[0]); }, 1800);
    results.integrityDetail = await integ2();
    await measure("D2:multi Focus (Detail x2)", async () => { if (cardTitles[1]) await clickCard(cardTitles[1], true); }, 1800);
    results.integrityMulti = await integ2();
    await measure("D2:release Focus", async () => { await clearFocus(); }, 1800);
    results.integrityReleased = await integ2();
    await measure("D2:hide group", async () => { const sn = await snap(); const t = sn.files.find((x) => !x.collapsed && x.header); if (t) await clickHeader("file", (l) => l.find((x) => x.id === t.id)); }, 1800);
    await measure("D2:rapid x8 clicks", async () => { for (let k = 0; k < 8; k++) { const sn = await snap(); const t = sn.files.find((x) => x.header && x.header.w > 8); if (t) await clickBody("file", (l) => l.find((x) => x.id === t.id)); await sleep(100); } }, 2000);
    // heap trend: 4 rounds x 30 show/hide clicks, forced GC after each
    const trend = [await gc()];
    for (let r = 1; r <= 4; r++) { for (let k = 0; k < 30; k++) { const sn = await snap(); const t = sn.files.find((x) => x.header && x.header.w > 8); if (t) await clickBody("file", (l) => l.find((x) => x.id === t.id)); await sleep(130); } await sleep(1200); trend.push(await gc()); }
    results.heapTrendMiB = trend; console.log("HEAPTREND", JSON.stringify(trend));
  } else {
    const trend = [await gc()];
    for (let r = 1; r <= 4; r++) { for (let k = 0; k < 30; k++) { await viewTo(k % 2 ? "symbol" : "file"); await sleep(250); } await sleep(1200); trend.push(await gc()); }
    results.heapTrendMiB = trend; console.log("HEAPTREND", JSON.stringify(trend));
  }
  results.heapEndMiB = await gc(); results.procEnd = await procMetrics();
  fs.writeFileSync(path.join(OUT, "perf-run.json"), JSON.stringify(results, null, 1));
  console.log("RUNDONE");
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
