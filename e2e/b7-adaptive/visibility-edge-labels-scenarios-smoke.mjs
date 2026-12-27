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
  const labelStats = () => frame.evaluate(() => {
    const L = window.__cogicWebglDebug.labels(); const g = window.__cogicWebglDebug.geometry(); const z = g.viewport.zoom;
    const p = document.querySelector(".canvasFlow").getBoundingClientRect();
    const rects = L.filter((l) => !l.covered && l.alpha > 0).map((l, i) => ({ i, edge: l.edgeId, badge: l.badge, x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h }));
    const inView = (r) => { const sx = r.x * z + g.viewport.x + p.left, sy = r.y * z + g.viewport.y + p.top; return sx < p.right && sx + r.w * z > p.left && sy < p.bottom && sy + r.h * z > p.top; };
    const vis = rects.filter(inView);
    const ov = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
    let pairs = 0; const ex = [];
    for (let a = 0; a < vis.length; a++) for (let b = a + 1; b < vis.length; b++) if (ov(vis[a], vis[b])) { pairs++; if (ex.length < 6) ex.push([vis[a].edge?.slice(-40), vis[b].edge?.slice(-40)]); }
    // against nodes (cards, group headers) in world units
    const nodes = g.nodes.filter((n) => n.alpha !== 0).map((n) => ({ id: n.id, kind: n.kind, x: (n.rect.x - p.left - g.viewport.x) / z, y: (n.rect.y - p.top - g.viewport.y) / z, w: n.rect.w / z, h: n.rect.h / z, header: n.header ? { x: (n.header.x - p.left - g.viewport.x) / z, y: (n.header.y - p.top - g.viewport.y) / z, w: n.header.w / z, h: n.header.h / z } : null }));
    let onCard = 0, onHeader = 0;
    for (const r of vis) { for (const n of nodes) { if (n.kind === "code" && ov(r, n)) onCard++; if (n.kind !== "code" && n.header && ov(r, n.header)) onHeader++; } }
    return { labels: L.length, visible: vis.length, badges: vis.filter((r) => r.badge).length, overlappingPairs: pairs, examples: ex, onCard, onHeader, zoom: +z.toFixed(3), covered: L.filter((l) => l.covered).length, unclear: window.__cogicWebglStats?.labelPlacement?.unclear ?? null };
  });
  await record("fit");
  for (let k = 0; k < 60 && (await lodNow()) !== "symbol"; k++) { const b = await canvas.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.wheel(0, -DY); await sleep(200); }
  await sleep(2500);
  const clickCard = async (title, ctrl) => { const c = await frame.evaluate((t) => { const g = window.__cogicWebglDebug.geometry(); const n = g.nodes.find((x) => x.kind === "code" && x.alpha !== 0 && x.title === t); return n ? { x: n.rect.x + n.rect.w / 2, y: n.rect.y + Math.min(n.rect.h / 2, 24) } : null; }, title); if (!c) return false; const pt = await toPage(c.x, c.y); if (ctrl) await page.keyboard.down("Control"); await page.mouse.click(pt.x, pt.y, { delay: 40 }); if (ctrl) await page.keyboard.up("Control"); await sleep(2500); return true; };
  const extra = () => frame.evaluate(() => {
    const st = window.__cogicWebglStats?.labelPlacement; const g = window.__cogicWebglDebug.geometry(); const z = g.viewport.zoom; const p = document.querySelector(".canvasFlow").getBoundingClientRect();
    const dist = (pt, a, b) => { const dx = b.x - a.x, dy = b.y - a.y; const l2 = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2)); return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy)); };
    const rows = window.__cogicWebglDebug.labels().filter((l) => !l.covered && l.edgeId).map((l) => { const e = g.edges.find((x) => x.id === l.edgeId); const c = { x: l.x * z + g.viewport.x + p.left, y: l.y * z + g.viewport.y + p.top }; let d = Infinity; if (e) for (let k = 1; k < e.points.length; k++) d = Math.min(d, dist(c, e.points[k - 1], e.points[k])); return { edge: l.edgeId.split("@@")[1] ?? "", w: Math.round(l.w), h: Math.round(l.h), distToRoutePx: +(d).toFixed(1) }; });
    return { unclear: st?.unclear ?? null, count: st?.count ?? null, leaderDebug: st?.leaderDebug ?? null, leaders: st?.leaders ?? null, wrapped: st?.wrapped ?? null, rows, route: (() => { const e = g.edges.find((x) => x.id.includes("couponCode <- couponCode")); return e ? e.points.map((q) => [Math.round((q.x - p.left - g.viewport.x) / z), Math.round((q.y - p.top - g.viewport.y) / z)]) : null; })() };
  });
  const scenarios = (process.env.SCENARIOS ?? "checkout()").split("|");
  for (const sc of scenarios) {
    const titles = sc.split(";");
    let first = true; let okAll = true;
    for (const t of titles) { const ok = await clickCard(t, !first); okAll = okAll && ok; first = false; await sleep(800); }
    await sleep(1500);
    const st = await labelStats(); await shot("scenario-" + titles.join("_").replace(/[^a-z_]/gi, ""));
    console.log("LABELS", JSON.stringify(titles), okAll, JSON.stringify(st), JSON.stringify(await extra()));
    // back to a clean state
    const clr = frame.getByRole("button", { name: "Clear", exact: true }); if (await clr.count()) { await clr.first().click({ delay: 40 }); await sleep(1200); }
  }
  fs.writeFileSync(path.join(OUT, "smoke11.json"), JSON.stringify({ params: paramsArg ?? null, checks }, null, 1));
  fs.writeFileSync(path.join(OUT, "steps.json"), JSON.stringify({ policy, params: paramsArg ?? null, steps }, null, 1));
  console.log("done", steps.length);
} catch (e) {
  console.error("FAILED", e?.message ?? e);
  process.exitCode = 1;
} finally {
  await app?.close().catch(() => {});
}
