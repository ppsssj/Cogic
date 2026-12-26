// Focus release paths (B7): every way to release a focus, and that Focus Detail follows the focus state each time. WebGL renderer, Playwright-Electron.
// Cards are clicked through the app's own geometry hook (the card's rect read from the page), no fixed screen coordinates.
// Usage: node focus-detail.mjs <policy> <outDir> [depth] [workspaceDir]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { _electron: electron } = require("playwright-core");
const REPO = "C:/dev/Cogic";
const VSCODE = "C:/Users/tt/AppData/Local/Programs/Microsoft VS Code/Code.exe";
const [policy, outArg, depthArg, wsArg] = process.argv.slice(2);
const OUT = path.resolve(outArg);
if (fs.existsSync(OUT)) fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "shots"), { recursive: true });
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace");
fs.mkdirSync(path.join(userData, "User"), { recursive: true });
fs.cpSync(wsArg ? path.resolve(wsArg) : path.join(REPO, "docs", "demo-workspace"), workspace, { recursive: true });
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
  "window.commandCenter": false, "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
  "cogic.experimental.renderer": "webgl", "cogic.experimental.semanticZoomPolicy": policy, ...(process.env.ADAPTIVE_PARAMS ? { "cogic.experimental.adaptiveParams": JSON.parse(process.env.ADAPTIVE_PARAMS) } : {}),
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let stage0 = null;
const results = { policy, depth: depthArg ?? "3", stages: [] };
let app;
try {
  app = await electron.launch({
    executablePath: VSCODE,
    args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-telemetry"],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1" }, timeout: 60000,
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
  const canvas = frame.locator('[data-renderer="webgl"] canvas').first();
  await canvas.waitFor({ timeout: 60000 });
  await sleep(6000);
  await canvas.click({ position: { x: 8, y: 8 }, delay: 60 });
  await sleep(500);
  await quick("Control+Shift+P", ">View: Toggle Maximize Editor Group", "Toggle Maximize Editor Group");
  await sleep(2500);
  await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2200);

  // ---- in-page measurement (screen px of the canvas) ----
  await frame.evaluate(() => {
    window.__measure = () => {
      const g = window.__cogicWebglDebug.geometry();
      const el = document.querySelector(".canvasFlow"); const p = el.getBoundingClientRect();
      const vis = (n) => n.alpha !== 0 && n.rect.x < p.right && n.rect.x + n.rect.w > p.left && n.rect.y < p.bottom && n.rect.y + n.rect.h > p.top;
      const codes = g.nodes.filter((n) => n.kind === "code" && n.alpha !== 0);
      const groups = g.nodes.filter((n) => n.kind === "file" && n.alpha !== 0);
      const folders = g.nodes.filter((n) => n.kind === "folder" && n.alpha !== 0);
      let overlaps = 0, minGap = Infinity;
      for (let i = 0; i < codes.length; i++) for (let j = i + 1; j < codes.length; j++) {
        const a = codes[i].rect, b = codes[j].rect;
        const gx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)), gy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
        const gap = Math.max(gx, gy);
        if (gap < -1.5) overlaps++; else minGap = Math.min(minGap, gap);
      }
      let groupOverlaps = 0;
      for (const set of [groups, folders]) for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) {
        const a = set[i].rect, b = set[j].rect;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        // nested groups (a folder inside a folder) overlap by design: count only pairs where neither contains the other
        const contains = (o, q) => q.x >= o.x - 1.5 && q.y >= o.y - 1.5 && q.x + q.w <= o.x + o.w + 1.5 && q.y + q.h <= o.y + o.h + 1.5;
        if (ox > 1.5 && oy > 1.5 && !contains(a, b) && !contains(b, a)) groupOverlaps++;
      }
      let outside = 0;
      for (const c of codes) {
        const cx = c.rect.x + c.rect.w / 2, cy = c.rect.y + c.rect.h / 2;
        const grp = groups.filter((q) => cx > q.rect.x && cx < q.rect.x + q.rect.w && cy > q.rect.y && cy < q.rect.y + q.rect.h).sort((a, b) => a.rect.w * a.rect.h - b.rect.w * b.rect.h)[0];
        if (!grp) continue;
        const o = Math.max(grp.rect.x - c.rect.x, c.rect.x + c.rect.w - (grp.rect.x + grp.rect.w), grp.rect.y - c.rect.y, c.rect.y + c.rect.h - (grp.rect.y + grp.rect.h));
        if (o > 1.5) outside++;
      }
      // a file group inside its folder
      for (const q of groups) {
        const cx = q.rect.x + q.rect.w / 2, cy = q.rect.y + q.rect.h / 2;
        const f = folders.filter((o) => cx > o.rect.x && cx < o.rect.x + o.rect.w && cy > o.rect.y && cy < o.rect.y + o.rect.h).sort((a, b) => a.rect.w * a.rect.h - b.rect.w * b.rect.h)[0];
        if (!f) continue;
        const o = Math.max(f.rect.x - q.rect.x, q.rect.x + q.rect.w - (f.rect.x + f.rect.w), f.rect.y - q.rect.y, q.rect.y + q.rect.h - (f.rect.y + f.rect.h));
        if (o > 1.5) outside++;
      }
      const byId = new Map(g.nodes.map((n) => [n.id, n]));
      const border = (pt, r) => { const dx = Math.max(r.x - pt.x, 0, pt.x - (r.x + r.w)), dy = Math.max(r.y - pt.y, 0, pt.y - (r.y + r.h)); if (dx || dy) return Math.hypot(dx, dy); return Math.min(pt.x - r.x, r.x + r.w - pt.x, pt.y - r.y, r.y + r.h - pt.y); };
      let maxGap = 0;
      for (const e of g.edges) { if (!e.points.length) continue; for (const [id, pt] of [[e.source, e.points[0]], [e.target, e.points[e.points.length - 1]]]) { const n = byId.get(id); if (!n || n.kind !== "code" || (n.children && n.children.length) || !vis(n)) continue; maxGap = Math.max(maxGap, border(pt, n.rect)); } }
      const z = g.viewport.zoom;
      return {
        t: Math.round(performance.now()), lod: el.dataset.semanticLod, zoom: +z.toFixed(4), vp: [Math.round(g.viewport.x * 10) / 10, Math.round(g.viewport.y * 10) / 10],
        cards: codes.length, overlaps, groupOverlaps, outsideGroup: outside, minGapWorld: Number.isFinite(minGap) ? +(minGap / z).toFixed(1) : null, maxEdgeGapPx: +maxGap.toFixed(1),
        rects: Object.fromEntries(codes.map((n) => [n.id, [n.rect.x, n.rect.y, n.rect.w, n.rect.h, n.title]])),
        groupRects: Object.fromEntries([...groups, ...folders].map((n) => [n.id, [n.rect.x, n.rect.y, n.rect.w, n.rect.h]])),
        canvas: [p.left, p.top, p.width, p.height],
      };
    };
    window.__burst = (ms) => new Promise((resolve) => {
      const out = []; const t0 = performance.now();
      const tick = () => { const m = window.__measure(); delete m.rects; delete m.groupRects; out.push(m); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
    });
  });
  const measure = () => frame.evaluate(() => window.__measure());
  let shotN = 0;
  const shot = async (label) => { const box = await canvas.boundingBox(); await page.screenshot({ path: path.join(OUT, "shots", `${String(shotN++).padStart(3, "0")}-${label}.png`), clip: { x: box.x, y: box.y, width: box.width, height: box.height } }); };
  const wheel = async (dy) => { const box = await canvas.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.wheel(0, dy); await sleep(1000); };


  for (let i = 0; i < 40; i++) { const m = await measure(); if (m.lod === "symbol" && m.zoom >= 0.6) break; await wheel(-40); }
  await sleep(1200);
  const world = (m, r) => [(r[0] - m.canvas[0] - m.vp[0]) / m.zoom, (r[1] - m.canvas[1] - m.vp[1]) / m.zoom, r[2] / m.zoom, r[3] / m.zoom];
  const sameLayout = (a, b, tol = 0.6) => { let worst = 0; for (const key of ["rects", "groupRects"]) for (const id of Object.keys(a[key])) { const p = world(a, a[key][id]), q = b[key][id] && world(b, b[key][id]); if (!q) return { ok: false, worst: Infinity }; worst = Math.max(worst, ...p.map((v, i) => Math.abs(v - q[i]))); } return { ok: worst <= tol, worst: +worst.toFixed(2) }; };
  const base = await measure();
  const fns = ["processOrder", "validateOrder", "checkout"];
  const titleOf = (m) => Object.fromEntries(Object.entries(m.rects).map(([id, r]) => [r[4], r]));
  const expandedSet = (m) => Object.entries(titleOf(m)).filter(([t, r]) => fns.some((f) => t.startsWith(f)) && r[3] / m.zoom > 100).map(([t]) => t.replace("()", "")).sort();
  const chips = async () => (await frame.locator(".cgFocusChip").allTextContents()).map((t) => t.replace("()", "")).sort();
  const inspectorList = async () => (await frame.locator(".multiNodes li").allTextContents().catch(() => [])).map((t) => fns.find((f) => t.startsWith(f)) ?? t).sort();
  const results = [];
  const record = (name, expectDetail, got, extra) => { const pass = JSON.stringify(expectDetail.slice().sort()) === JSON.stringify(got.detail) && JSON.stringify(expectDetail.slice().sort()) === JSON.stringify(got.chips) && got.overlaps === 0 && got.outside === 0 && got.edge <= 4; const r = { name, pass, expectedDetail: expectDetail.slice().sort(), ...got, ...extra }; results.push(r); console.log(JSON.stringify(r)); };
  const click = async (title, ctrl) => { const m = await measure(); const e = Object.entries(m.rects).find(([, r]) => r[4].startsWith(title)); const box = await canvas.boundingBox(); const x = box.x + (e[1][0] - m.canvas[0]) + 20, y = box.y + (e[1][1] - m.canvas[1]) + 20; if (ctrl) await page.keyboard.down("Control"); await page.mouse.click(x, y, { delay: 50 }); if (ctrl) await page.keyboard.up("Control"); await sleep(1500); };
  const settleZoom = async () => { for (let i = 0; i < 10; i++) { const m = await measure(); if (m.zoom <= 0.64) return m; await wheel(160); } return measure(); };
  const burst = (fn) => { const b = frame.evaluate(() => window.__burst(1000)); return fn().then(async () => { const frames = await b; await sleep(300); return { overlaps: Math.max(0, ...frames.map((f) => f.overlaps), ...frames.map((f) => f.groupOverlaps)), outside: Math.max(0, ...frames.map((f) => f.outsideGroup)), edge: Math.max(0, ...frames.map((f) => f.maxEdgeGapPx)) }; }); };
  const snapshot = async (during) => { const m = await measure(); return { detail: expandedSet(m), chips: await chips(), inspector: await inspectorList(), overlaps: Math.max(m.overlaps, m.groupOverlaps, during?.overlaps ?? 0), outside: Math.max(m.outsideGroup, during?.outside ?? 0), edge: Math.max(m.maxEdgeGapPx, during?.edge ?? 0), m }; };
  const showInspector = async () => { const show = frame.locator('button[aria-label="Show Inspector"], .inspectorCollapsedBtn').first(); if (await show.count()) { await show.click({ delay: 50 }); await sleep(1800); } };
  const reset = async () => { const clear = frame.locator(".cgFocusClear"); if (await clear.count()) { await clear.first().click({ delay: 50 }); await sleep(1500); } await page.keyboard.press("Escape"); await sleep(800); await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2200); for (let i = 0; i < 40; i++) { const m = await measure(); if (m.lod === "symbol" && m.zoom >= 0.6) break; await wheel(-40); } await sleep(600); };
  const focusThree = async () => { await click("processOrder", false); await click("validateOrder", true); await click("checkout", true); await settleZoom(); await showInspector(); };
  const strip = (s) => { const { m, ...rest } = s; return rest; };

  await showInspector();
  await reset(); await focusThree();
  let s = await snapshot();
  record("setup: three functions focused with Ctrl+click", fns, strip(s));
  await shot("three-focused");

  // 1. Inspector X on one node: only that card returns, the others stay Detail
  let d = await burst(async () => { await frame.locator(".multiNodes li").filter({ hasText: "validateOrder" }).locator("button").first().click({ delay: 50 }); });
  s = await snapshot(d); record("Inspector X on validateOrder", ["processOrder", "checkout"], strip(s)); await shot("inspector-x-one");
  // 1b. ... and the rest, one by one, to the canonical layout
  d = await burst(async () => { await frame.locator(".multiNodes li").filter({ hasText: "processOrder" }).locator("button").first().click({ delay: 50 }); });
  s = await snapshot(d); record("Inspector X on processOrder", ["checkout"], strip(s));
  // one selected node left: the Inspector shows it alone (no list), so the last one is released by Ctrl+re-click
  d = await burst(async () => { await click("checkout", true); });
  await settleZoom(); s = await snapshot(d); const back1 = sameLayout(base, s.m); record("then Ctrl+re-click on the last one: canonical layout", [], strip(s), { canonicalLayout: back1 }); await shot("inspector-x-all");
  if (!back1.ok) results.at(-1).pass = false;

  // 2. Ctrl + re-click
  await reset(); await focusThree();
  d = await burst(async () => { await click("validateOrder", true); });
  s = await snapshot(d); record("Ctrl+re-click validateOrder", ["processOrder", "checkout"], strip(s));

  // 3. the Focus bar's own chip X
  await reset(); await focusThree();
  d = await burst(async () => { await frame.locator('button[aria-label^="Remove processOrder"]').first().click({ delay: 50 }); });
  s = await snapshot(d); record("Focus bar chip X on processOrder", ["checkout", "validateOrder"], strip(s));

  // 4. Clear (Focus bar)
  d = await burst(async () => { await frame.locator(".cgFocusClear").first().click({ delay: 50 }); });
  s = await snapshot(d); const back4 = sameLayout(base, s.m); record("Focus bar Clear", [], strip(s), { canonicalLayout: back4 }); if (!back4.ok) results.at(-1).pass = false;

  // 5. empty canvas click
  await reset(); await focusThree();
  d = await burst(async () => { const box = await canvas.boundingBox(); await page.mouse.click(box.x + 8, box.y + 8, { delay: 50 }); });
  s = await snapshot(d); const back5 = sameLayout(base, (await settleZoom(), await measure())); record("empty canvas click", [], strip(s), { canonicalLayout: back5 }); if (!back5.ok) results.at(-1).pass = false;

  // 6. Escape
  await reset(); await focusThree();
  d = await burst(async () => { await frame.locator("body").press("Escape"); });
  s = await snapshot(d); record("Escape", [], strip(s));

  // 7. Inspector Clear (the selected-nodes list)
  await reset(); await focusThree();
  const clearSel = frame.locator(".panel--selected .smallBtn").first(); // the selected-nodes panel's Clear
  d = await burst(async () => { await clearSel.click({ delay: 50 }); });
  s = await snapshot(d); record("Inspector Clear (selected nodes)", [], strip(s));

  // 8. a focus the user added on its own (the Inspector's node focus toggle) is not released by leaving the selection; the selection-owned one is
  const setupExplicit = async () => {
    await reset();
    await click("processOrder", false); await settleZoom(); await showInspector();
    const tog = frame.locator('button[aria-label="Toggle node focus"]').first();
    await tog.waitFor({ timeout: 15000 });
    // off (releases what the click added and takes it out of the selection's ownership), then on: now it is the user's own focus
    if ((await tog.getAttribute("aria-pressed")) === "true") { await tog.click({ delay: 50 }); await sleep(1300); }
    await tog.click({ delay: 50 }); await sleep(1500);
    await click("validateOrder", true); await settleZoom();
  };
  await setupExplicit();
  s = await snapshot(); record("setup: processOrder focused on its own, validateOrder by Ctrl+click", ["processOrder", "validateOrder"], strip(s));
  d = await burst(async () => { await frame.locator(".multiNodes li").filter({ hasText: "validateOrder" }).locator("button").first().click({ delay: 50 }); });
  s = await snapshot(d); record("Inspector X on the selection-owned one releases it, the self-added focus stays", ["processOrder"], strip(s));
  await setupExplicit();
  d = await burst(async () => { await frame.locator(".multiNodes li").filter({ hasText: "processOrder" }).locator("button").first().click({ delay: 50 }); });
  s = await snapshot(d); record("Inspector X on the self-added focus keeps it (existing meaning)", ["processOrder", "validateOrder"], strip(s));

  // 9. nothing else moved: zoom of the camera and the level
  const fin = await measure();
  console.log("final", JSON.stringify({ lod: fin.lod, zoom: fin.zoom }));
  const failed = results.filter((r) => !r.pass);
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ policy, results, failed: failed.length }, null, 1));
  console.log(failed.length ? `FAILED ${failed.length}: ${failed.map((r) => r.name).join("; ")}` : "ALL PASS");
} catch (e) {
  console.error("FAILED", e?.message ?? e);
  process.exitCode = 1;
} finally {
  await app?.close().catch(() => {});
}
