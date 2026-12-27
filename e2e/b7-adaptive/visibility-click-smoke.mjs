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
  await record("fit");
  const base = await snap();
  note("starts at the File layer, nothing shown", base.lod === "file" && base.cards === 0, base.lod + " cards " + base.cards);
  // 1. a click on a hidden group: select + show + Focus + camera to the group, the layer is held, only that group opens
  const big = base.files.filter((x) => x.collapsed && x.rect.w > 80).sort((a, b) => b.rect.w - a.rect.w)[0];
  await frame.evaluate(() => { window.__cogicMotionScale = 1; });
  const z0 = base.vp[2];
  const f1 = await clickBody("file", (l) => l.find((x) => x.id === big.id));
  await sleep(900);
  const a = await snap(); await record("group-click-show");
  note("hidden group click: that group's symbols are shown", a.cards > 0, "cards " + a.cards);
  note("  only that group opened (others still hidden)", a.files.filter((x) => x.collapsed).length === base.files.length - 1, "collapsed " + a.files.filter((x) => x.collapsed).length + "/" + base.files.length);
  note("  the camera went to the group and zoomed in", a.vp[2] > z0 && a.vp[2] <= 1.2001, z0 + " -> " + a.vp[2]);
  note("  the Auto layer is held (File layer kept, no other group opened)", a.lod === "file", a.lod);
  note("  Focus is active (Focus bar) and root select is offered", /Focus/i.test((await focusText()) ?? "") && (await banner()).some((t) => /file as root/.test(t)), String(await focusText()));
  // 2. a user wheel input afterwards works normally
  const zBefore = await zoomNow(); await wheel(-DY); await wheel(-DY); const zAfter = await zoomNow();
  note("a user wheel after the move zooms normally", zAfter > zBefore, zBefore + " -> " + zAfter);
  // 3. Back to the File layer (Fit Graph; the manual state is reset), show a group, then hide it by its header: camera unchanged, only its Focus released
  await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2200);
  const afterFit = await snap();
  note("Fit Graph is back at the File layer with every group hidden", afterFit.lod === "file" && afterFit.cards === 0, afterFit.lod + " cards " + afterFit.cards);
  const second = afterFit.files.filter((x) => x.collapsed && x.rect.w > 80)[1];
  await clickBody("file", (l) => l.find((x) => x.id === second.id)); await sleep(900);
  const shown2 = await snap();
  note("another hidden group, shown by a click", shown2.cards > 0 && /Focus/i.test((await focusText()) ?? ""), "cards " + shown2.cards + " " + (await focusText()));
  const vpShown = JSON.stringify(shown2.vp);
  await clickHeader("file", (l) => l.find((x) => x.id === second.id && !x.collapsed));
  await sleep(600);
  const hid = await snap();
  note("open group header click: its symbols are hidden, the camera is unchanged", hid.cards === 0 && JSON.stringify(hid.vp) === vpShown, "cards " + hid.cards);
  note("  and its Focus is released (no Focus bar, no root offer)", !/Focus/i.test((await focusText()) ?? "") && (await banner()).length === 0, String(await focusText()));
  await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2200);
  // 4. Ctrl+click on a group header: Multi-Focus only, no Show/Hide tied to it
  const s4 = await snap();
  const gA = s4.files.filter((x) => x.collapsed && x.header && x.rect.w > 60)[0], gB = s4.files.filter((x) => x.collapsed && x.header && x.rect.w > 60)[1];
  const pa = await toPage(gA.header.x + gA.header.w / 2, gA.header.y + gA.header.h / 2);
  const pb = await toPage(gB.header.x + gB.header.w / 2, gB.header.y + gB.header.h / 2);
  await page.keyboard.down("Control"); await page.mouse.click(pa.x, pa.y, { delay: 60 }); await sleep(700); await page.mouse.click(pb.x, pb.y, { delay: 60 }); await page.keyboard.up("Control"); await sleep(1200);
  const c = await snap();
  note("Ctrl+click on two group headers: no group was shown or hidden, camera unchanged", c.cards === s4.cards && JSON.stringify(c.vp) === JSON.stringify(s4.vp), "cards " + c.cards);
  note("  both are in the Focus (Multi-Focus)", /2 node/i.test((await focusText()) ?? ""), String(await focusText()));
  await page.mouse.click(...(await (async () => { const b = await canvas.boundingBox(); return [b.x + 6, b.y + b.height - 6]; })())); await sleep(1000);
  // 5. a symbol click does not toggle its group
  await clickBody("file", (l) => l.find((x) => x.collapsed && x.rect.w > 80));
  await sleep(900);
  const s5 = await snap();
  const card = await frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); const p = document.querySelector(".canvasFlow").getBoundingClientRect(); const c = g.nodes.find((n) => n.kind === "code" && n.alpha !== 0 && n.rect.x > p.left + 30 && n.rect.x + n.rect.w < p.right - 60 && n.rect.y > p.top + 30 && n.rect.y + n.rect.h < p.bottom - 30 && !(n.children && n.children.length)); return c ? { x: c.rect.x + c.rect.w / 2, y: c.rect.y + c.rect.h / 2 } : null; });
  if (card) { const pc = await toPage(card.x, card.y); await page.mouse.click(pc.x, pc.y, { delay: 60 }); await sleep(900); const s6 = await snap(); note("a symbol click does not hide or show its group", s6.cards === s5.cards, s5.cards + " -> " + s6.cards); }
  else note("a symbol is in view to click", false);
  fs.writeFileSync(path.join(OUT, "smoke6.json"), JSON.stringify({ params: paramsArg ?? null, checks }, null, 1));
  fs.writeFileSync(path.join(OUT, "steps.json"), JSON.stringify({ policy, params: paramsArg ?? null, steps }, null, 1));
  console.log("done", steps.length);
} catch (e) {
  console.error("FAILED", e?.message ?? e);
  process.exitCode = 1;
} finally {
  await app?.close().catch(() => {});
}
