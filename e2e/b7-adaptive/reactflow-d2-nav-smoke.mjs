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
  "cogic.experimental.renderer": process.env.RENDERER ?? "webgl", "cogic.experimental.semanticZoomPolicy": policy,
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
  await frame.locator(process.env.RENDERER === "reactflow" ? ".react-flow__node" : (process.env.RENDERER === "reactflow" ? ".react-flow__pane" : '[data-renderer="webgl"] canvas')).first().waitFor({ timeout: 60000 }).catch((e) => console.log("WAITFAIL", String(e).slice(0, 80)));
  await sleep(6000);
  console.log("generated");
  await page.screenshot({ path: path.join(OUT, "after-gen.png") });
  // Same conditions as the earlier readability comparison: Cogic panel maximized, Inspector closed.
  await frame.locator((process.env.RENDERER === "reactflow" ? ".react-flow__pane" : '[data-renderer="webgl"] canvas')).first().click({ position: { x: 8, y: 8 }, delay: 60 }); // focus the Cogic group (element-targeted)
  await sleep(500);
  await quick("Control+Shift+P", ">View: Toggle Maximize Editor Group", "Toggle Maximize Editor Group");
  await sleep(2500);
  console.log("maximized");
  await page.screenshot({ path: path.join(OUT, "after-max.png") });
  const fit = async () => { await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2200); };
  await fit();
  const canvas = frame.locator((process.env.RENDERER === "reactflow" ? ".react-flow__pane" : '[data-renderer="webgl"] canvas')).first();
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
  const toPage = async (x, y) => { const box = await canvas.boundingBox(); const cr = await frame.evaluate(() => { const r = document.querySelector((process.env.RENDERER === "reactflow" ? ".react-flow__pane" : '[data-renderer="webgl"] canvas')).getBoundingClientRect(); return { l: r.left, t: r.top }; }); return { x: box.x + (x - cr.l), y: box.y + (y - cr.t) }; };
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
  const fitGraph = async () => { await frame.locator('button[title="Fit Graph"]').dispatchEvent("click"); await sleep(2200); };
  const clearFocus = async () => { const c = frame.getByRole("button", { name: /^Clear focus$/i }); if (await c.count()) await c.first().dispatchEvent("click"); await sleep(1200); };
  // ===== React Flow probe under the D2 setting: what already works, what does not =====
  const rf = () => frame.evaluate(() => { const ns = [...document.querySelectorAll(".react-flow__node")]; const kinds = {}; for (const n of ns) { const k = (n.className.match(/react-flow__node-(\w+)/) || [])[1] ?? "?"; kinds[k] = (kinds[k] ?? 0) + 1; } return { nodes: ns.length, kinds, edges: document.querySelectorAll(".react-flow__edge").length, lod: document.querySelector(".canvasFlow")?.dataset.semanticLod ?? null, hasWebgl: Boolean(document.querySelector('[data-renderer="webgl"]')), titles: ns.map((n) => (n.innerText || "").split("\n")[0]).filter(Boolean).slice(0, 12) }; });
  console.log("RF0", JSON.stringify(await rf()));
  await frame.locator('button[title="Fit Graph"]').dispatchEvent("click").catch(() => {}); await sleep(2500);
  console.log("RF_FIT", JSON.stringify(await rf()));
  const groups = await frame.evaluate(() => [...document.querySelectorAll(".react-flow__node")].filter((n) => /group|file|folder/i.test(n.className)).map((n) => ({ cls: n.className.slice(0, 80), id: n.getAttribute("data-id"), text: (n.innerText || "").slice(0, 40), box: (() => { const r = n.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })() })).slice(0, 8));
  console.log("RF_GROUPS", JSON.stringify(groups));
  await page.screenshot({ path: path.join(OUT, "shots", "rf-fit.png") });
  const clickNode = async (textRe, where = "body") => { const b = await frame.evaluate((src) => { const n = [...document.querySelectorAll(".react-flow__node")].find((x) => new RegExp(src).test((x.innerText || "").split("\n")[0])); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, textRe.source); if (!b) return null; const pane = await frame.evaluate(() => { const r = document.querySelector(".canvasFlow").getBoundingClientRect(); return { x: r.x, y: r.y }; }); const fr = await frame.locator(".canvasFlow").first().boundingBox(); const px = fr.x + (b.x - pane.x) + b.w * 0.5, py = fr.y + (b.y - pane.y) + (where === "body" ? b.h * 0.85 : b.h * 0.12); await page.mouse.click(px, py, { delay: 40 }); await sleep(1800); return b; };
  // ===== React Flow under D2: navigation, tools and export (DOM based; expected vs measured) =====
  const txt = () => frame.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
  const press = async (name, exact = false) => { const l = frame.getByRole("button", { name: exact ? name : new RegExp(name, "i") }); if (!(await l.count())) return false; await l.first().dispatchEvent("click"); return true; };
  const cardsNow = () => frame.evaluate(() => [...document.querySelectorAll(".react-flow__node-code")].map((n) => (n.innerText || "").split("\n")[0]));
  const nodeCount = () => frame.evaluate(() => document.querySelectorAll(".react-flow__node").length);
  const fitRF = async () => { await frame.locator('button[title="Fit Graph"]').dispatchEvent("click").catch(() => {}); await sleep(2000); };
  const clickEl3 = async (selJs, argRe, where = "mid") => { const b = await frame.evaluate(([sel, src, w]) => { const n = [...document.querySelectorAll(sel)].find((x) => new RegExp(src).test((x.innerText || "").split("\n")[0])); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x + r.width / 2, y: w === "top" ? r.y + Math.min(14, r.height / 2) : r.y + r.height * 0.6 }; }, [selJs, argRe, where]); if (!b) return null; const pane = await frame.evaluate(() => { const r = document.querySelector(".canvasFlow").getBoundingClientRect(); return { x: r.x, y: r.y }; }); const fr = await frame.locator(".canvasFlow").first().boundingBox(); await page.mouse.click(fr.x + (b.x - pane.x), fr.y + (b.y - pane.y), { delay: 25 }); await sleep(1800); return b; };
  const insp = () => frame.evaluate(() => (/SELECTED NODES?[\s\S]{0,120}/.exec(document.body.innerText) ?? [""])[0].replace(/\s+/g, " "));
  // Architecture Health
  await clickEl3(".react-flow__node-code", "^totalWeight\\(\\)", "top"); await sleep(1200);
  const before = { cards: await cardsNow(), bar: await frame.evaluate(() => !!document.querySelector(".cgFocusClear")) };
  await press("Architecture Health", true); await sleep(3500); const ah = await txt();
  note("N5 Architecture Health opens (overview or selected unit) on React Flow", /ANALYSIS UNIT/.test(ah) && /(CURRENT GRAPH OVERVIEW|SELECTED UNIT)/.test(ah), (/METRIC[\s\S]{0,60}/.exec(ah) ?? [""])[0]);
  for (let z = 0; z < 10; z++) { const box = await frame.locator(".canvasFlow").first().boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.wheel(0, -DY); await sleep(400); } await sleep(1500);
  const badgeTexts = await frame.evaluate(() => [...document.querySelectorAll(".react-flow__edgelabel-renderer > *")].map((e) => (e.textContent || "").trim().replace(/\s+/g, " ")).filter((x) => /×\s*\d+/.test(x)));
  note("N6 AH badges on React Flow read 'dependency ×N' (no calls / references word)", badgeTexts.length > 0 && badgeTexts.every((x) => x.startsWith("dependency ×") && !x.includes("calls") && !x.includes("references")), JSON.stringify([...new Set(badgeTexts)].slice(0, 8)));
  await press("Exit Architecture Health"); await sleep(3000); await fitRF();
  const after = { cards: await cardsNow(), bar: await frame.evaluate(() => !!document.querySelector(".cgFocusClear")) };
  note("N7 after Exit the shown cards and the Focus are as before", JSON.stringify(after) === JSON.stringify(before), JSON.stringify({ before, after }));
  await fitRF();
  await clickEl3(".react-flow__node-fileGroup", "^shipping\\.ts$"); await fitRF();
  note("N0 Show on React Flow: the shipping group's cards are drawn", (await cardsNow()).some((t) => /estimateShipping|totalWeight/.test(t)), JSON.stringify(await cardsNow()));
  // Inspector selection and source jump
  await clickEl3(".react-flow__node-code", "^totalWeight\\(\\)", "top"); await sleep(1200);
  const i1 = await insp();
  note("N1 Inspector shows the clicked Symbol (name, file, range 9:1 -> 11:2)", /totalWeight/.test(i1) && /shipping\.ts/.test(i1) && /9:1/.test(i1), i1.slice(0, 120));
  await press("Open source", false); await sleep(2500);
  const tab = await page.locator(".tabs-container .tab.active").first().getAttribute("aria-label").catch(() => null);
  const st = (await page.locator(".statusbar-item").allTextContents().catch(() => [])).map((t) => t.trim()).find((t) => /^Ln \d+, Col \d+/.test(t));
  note("N2 Open source opens shipping.ts with the range selected (Ln 11, Col 2)", /shipping\.ts/.test(String(tab)) && /^Ln 11, Col 2/.test(String(st)), JSON.stringify({ tab, st }));
  { const back = page.locator('.tabs-container .tab[aria-label^="Cogic"]').first(); if (await back.count()) { await back.click({ delay: 30 }); await sleep(1500); } }
  // search: the camera goes to the first match; selection and Focus are not changed
  const search = frame.locator('input[placeholder^="Search nodes"]');
  const cardCentre = (re) => frame.evaluate((src) => { const n = [...document.querySelectorAll(".react-flow__node")].find((x) => new RegExp(src).test((x.innerText || "").split("\n")[0])); if (!n) return null; const r = n.getBoundingClientRect(), p = document.querySelector(".canvasFlow").getBoundingClientRect(); return { dx: Math.round(r.x + r.width / 2 - p.x - p.width / 2), dy: Math.round(r.y + r.height / 2 - p.y - p.height / 2), w: p.width, h: p.height }; }, re.source);
  await fitRF(); await search.fill(""); await search.fill("estimateShipping"); await sleep(900); await search.press("Enter"); await sleep(2300);
  const sc = await cardCentre(/^estimateShipping\(\)/);
  note("N3 search + Enter moves the camera to the match (within 6 % of the pane centre)", Boolean(sc) && Math.abs(sc.dx) < sc.w * 0.06 && Math.abs(sc.dy) < sc.h * 0.06, JSON.stringify(sc));
  // filters
  await fitRF(); const allCards = (await cardsNow()).length;
  const chip = async (n) => { await frame.getByRole("button", { name: new RegExp("^" + n) }).first().dispatchEvent("click"); await sleep(1800); };
  await chip("Class"); const clsCards = await cardsNow(); await chip("All"); const again = (await cardsNow()).length;
  note("N4 filter Class keeps only class cards and All restores the cards", clsCards.every((t) => /^class /.test(t)) && again === allCards, JSON.stringify({ all: allCards, class: clsCards, again }));
  // Graph Debugger
  await press("Graph Debugger", true); await sleep(2500); let gd = await txt();
  note("N8 Graph Debugger opens on React Flow", /START \/ END/.test(gd) && /Pick Start/.test(gd), "");
  await fitRF(); await press("Pick Start", true); await sleep(500); await clickEl3(".react-flow__node-code", "^estimateShipping\\(\\)", "top"); await sleep(1500);
  await press("Pick End", true); await sleep(500); await clickEl3(".react-flow__node-code", "^totalWeight\\(\\)", "top"); await sleep(2500); gd = await txt();
  note("N9 Pick Start / Pick End set both endpoints", gd.includes("START estimateShipping") && gd.includes("END totalWeight"), (gd.match(/START \/ END.{0,200}/) ?? [""])[0]);
  await press("Exit Graph Debugger"); await sleep(2000);
  // Export SVG (DOM exporter on React Flow): the picture holds the drawn cards
  const outSvg = path.join(OUT, "rf-export.svg");
  await app.evaluate(({ dialog }, target) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: target }); }, outSvg);
  await press("Download", true); await sleep(1500); await frame.getByText("Graph Snapshot", { exact: false }).first().dispatchEvent("click").catch(() => {}); await sleep(400);
  const svgFmt = frame.getByText("SVG", { exact: true }); if (await svgFmt.count()) await svgFmt.first().dispatchEvent("click"); await sleep(400);
  await press("Save", false); for (let k = 0; k < 60 && !fs.existsSync(outSvg); k++) await sleep(500); await sleep(1500); await press("Close Export|Cancel"); await sleep(1000);
  const svg = fs.existsSync(outSvg) ? fs.readFileSync(outSvg, "utf8") : "";
  const live = await cardsNow();
  note("N10 Export (SVG) on React Flow is written and contains the drawn cards", svg.length > 2000 && /<svg/.test(svg) && live.every((t) => svg.includes(t.replace(/&/g, "&amp;"))), JSON.stringify({ bytes: svg.length, live }));
  // Depth first (a Root change would follow the root file afterwards), then Root Select
  const depthCounts = {};
  const symbolsInExport = async () => { await press("Download", true); await sleep(1500); const m = /([0-9]+) symbols?/.exec(await txt()); await press("Close Export|Cancel"); await sleep(800); return m ? Number(m[1]) : null; };
  for (const d of ["0", "1", "2", "3"]) { await frame.locator('select[aria-label="Graph depth"]').selectOption(d); await sleep(1000); const g = frame.getByRole("button", { name: "Generate" }); if (await g.count()) await g.first().dispatchEvent("click"); await sleep(7000); depthCounts[d] = await symbolsInExport(); }
  const dv = Object.values(depthCounts);
  note("N14 depth 0..3 regenerates and the symbol count in the Export dialog never shrinks as the depth grows", dv.every((n) => n !== null) && dv.every((n, i) => i === 0 || n >= dv[i - 1]) && dv[3] > dv[0], JSON.stringify(depthCounts));
  // Root Select and Depth
  await fitRF(); const nBefore = await nodeCount();
  await fitRF(); if (!(await clickEl3(".react-flow__node-fileGroup", "^cart\.ts$"))) await clickEl3(".react-flow__node-folderGroup", "^cart$"); await sleep(800);
  const rootBtn = frame.getByRole("button", { name: /Use selected (file|folder) as root/i });
  note("N11 Root Select is offered for a selected file group", (await rootBtn.count()) > 0, "");
  if (await rootBtn.count()) { await rootBtn.first().dispatchEvent("click"); await sleep(7000); }
  const nRoot = await nodeCount();
  note("N12 after Root Select the graph is regenerated for the root file (node count changes)", nRoot !== nBefore, JSON.stringify({ before: nBefore, after: nRoot }));
  const clr = frame.getByRole("button", { name: /Clear root/i }); if (await clr.count()) await clr.first().dispatchEvent("click"); await sleep(1500);
  note("N13 Clear root removes the root banner", (await frame.locator(".rootBanner").count()) === 0, "");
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
