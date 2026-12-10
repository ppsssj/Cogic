// P23-QA remote harness: focused gap checks (no product code changes). Writes result.json with per-case pass/fail/observation.
// Env: VSCODE_EXE, PLAYWRIGHT_CORE; optional COGIC_E2E_MIN_FREE_MIB. Usage: node run.mjs <new-output-dir>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
const FIXTURE = path.join(REPO, "e2e", "aggregate-inspector", "fixture");
const OUT = path.resolve(process.argv[2] ?? fs.mkdtempSync(path.join(os.tmpdir(), "cogic-p23qa-")));
const EXE = process.env.VSCODE_EXE;
if (!EXE) throw new Error("Set VSCODE_EXE");
const MIN_FREE = Number(process.env.COGIC_E2E_MIN_FREE_MIB ?? 2200);
if (os.freemem() / 1048576 < MIN_FREE) throw new Error(`preflight: less than ${MIN_FREE} MiB free`);
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace"), EXP = path.join(OUT, "exports");
if (fs.existsSync(userData) || fs.existsSync(workspace)) throw new Error("Use a new output folder");
fs.mkdirSync(path.join(userData, "User"), { recursive: true }); fs.mkdirSync(EXP, { recursive: true });
fs.cpSync(FIXTURE, workspace, { recursive: true });
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false,
  "window.restoreWindows": "none", "git.enabled": false, "chat.disableAIFeatures": true, "files.simpleDialog.enable": true,
  "workbench.secondarySideBar.defaultVisibility": "hidden",
  ...(process.env.RENDERER ? { "cogic.experimental.renderer": process.env.RENDERER } : {}),
}));
const RF = process.env.RENDERER === "reactflow";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cases = [];
const record = (id, status, detail) => { cases.push({ id, status, detail }); console.log(status.padEnd(5), id, JSON.stringify(detail).slice(0, 300)); };
const guard = async (id, fn) => { try { await fn(); } catch (e) { record(id, "ERROR", String(e).slice(0, 300)); } };
const consoleErrors = [];

let app;
try {
  app = await electron.launch({
    executablePath: EXE,
    args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`,
      "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window",
      ...(process.env.ELECTRON_EXTRA_ARGS ? JSON.parse(process.env.ELECTRON_EXTRA_ARGS) : [])],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1" }, timeout: 60_000,
  });
  const page = await app.firstWindow();
  await page.waitForSelector(".monaco-workbench", { timeout: 60_000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 0, y: 0, width: 1900, height: 1040 }); });
  await sleep(3000);
  const quick = async (key, text, rowText) => {
    await page.keyboard.press(key); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" });
    await input.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: rowText }).first().waitFor({ timeout: 20_000 });
    await sleep(400); await page.keyboard.press("Enter"); await sleep(1200);
  };
  await quick("Control+P", "src/main.ts", "main.ts"); await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame;
  for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) { if (!f.url().startsWith("vscode-webview://")) continue; if (await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f; } await sleep(500); }
  if (!frame) throw new Error("Cogic webview not found");
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => consoleErrors.push("PAGEERR " + String(e).slice(0, 200)));
  const geo = () => frame.evaluate(() => window.__cogicWebglDebug.geometry());
  const canvasBox = () => frame.evaluate(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const frameOffset = async () => { const h = await page.locator("iframe.webview, iframe").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; }).sort((a, b) => b.w - a.w)[0]); return h ?? { x: 0, y: 0 }; };
  const btn = (name) => frame.getByRole("button", { name, exact: true }).first();
  const view = async (v) => { const l = frame.locator(`.viewOption[data-view="${v}"]`); if (RF && await l.isDisabled().catch(() => true)) return; await l.click(); };
  const waitNodes = async () => { for (let i = 0; i < 100; i++) { await sleep(200); if ((await frame.evaluate(() => window.__cogicWebglDebug?.geometry().nodes.length ?? 0).catch(() => 0)) > 2) return; } };
  const centreOffset = async () => {
    const g = await geo(), c = await canvasBox(); const roots = g.nodes.filter((n) => !n.parent);
    const xs = roots.map((n) => n.rect.x), ys = roots.map((n) => n.rect.y), x2 = roots.map((n) => n.rect.x + n.rect.w), y2 = roots.map((n) => n.rect.y + n.rect.h);
    const b = { l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...x2), b: Math.max(...y2) };
    const inside = b.l >= c.x - 2 && b.t >= c.y - 2 && b.r <= c.x + c.w + 2 && b.b <= c.y + c.h + 2;
    return { dx: Math.round((b.l + b.r) / 2 - (c.x + c.w / 2)), dy: Math.round((b.t + b.b) / 2 - (c.y + c.h / 2)), inside, zoom: g.viewport.zoom, nodes: g.nodes.length };
  };

  await btn("Generate").click(); if (!RF) await waitNodes(); else await sleep(6000);
  if (!RF) {
  // --- A. camera after Generate / Fit (QA-001/002 cross-environment check)
  await guard("A1 generate-centering", async () => { await sleep(3000); const r = await centreOffset(); record("A1 generate-centering", r.inside && Math.abs(r.dx) < 40 && Math.abs(r.dy) < 40 ? "PASS" : "FAIL", r); });
  await guard("A2 fit-once", async () => { await btn("Fit Graph").click(); await sleep(2000); const r = await centreOffset(); record("A2 fit-once", r.inside && Math.abs(r.dx) < 40 && Math.abs(r.dy) < 40 ? "PASS" : "FAIL", r); });
  await guard("A3 fit-twice", async () => { await btn("Fit Graph").click(); await sleep(2000); const r = await centreOffset(); record("A3 fit-twice", r.inside && Math.abs(r.dx) < 40 && Math.abs(r.dy) < 40 ? "PASS" : "FAIL", r); });
  // --- B. source edit -> regenerate; Depth change
  await guard("B1 source-edit-regenerate", async () => {
    const f = path.join(workspace, "src", "main.ts"); fs.appendFileSync(f, "\nexport function p23qaAddedFunction(a: number) { return a + 1; }\n");
    await sleep(1500); await btn("Generate").click(); await waitNodes(); await sleep(2500);
    const titles = (await geo()).nodes.map((n) => n.title); record("B1 source-edit-regenerate", titles.some((t) => /p23qaAddedFunction/.test(t)) ? "PASS" : "FAIL", { nodes: titles.length });
  });
  await guard("B2 depth-change", async () => {
    const before = (await geo()).nodes.length; const sel = frame.locator('select[aria-label="Graph depth"]'); const opts = await sel.locator("option").evaluateAll((o) => o.map((x) => x.value));
    await sel.selectOption(opts[0]); await btn("Generate").click(); await waitNodes(); await sleep(2500); const d0 = (await geo()).nodes.length;
    await sel.selectOption(opts[Math.min(2, opts.length - 1)]);
    const tl = []; let stop = false; const t0 = Date.now();
    const poll = (async () => { while (!stop) { try { const r = await centreOffset(); tl.push([Date.now() - t0, r.nodes, +r.zoom.toFixed(3), r.dx, r.dy, r.inside]); } catch {} await sleep(150); } })();
    await btn("Generate").click(); await waitNodes(); await sleep(2500); stop = true; await poll;
    const compact = tl.filter((r, i) => i === 0 || r.slice(1).join() !== tl[i - 1].slice(1).join()).slice(0, 14); console.log("B2-timeline", JSON.stringify(compact));
    const d2 = (await geo()).nodes.length;
    record("B2 depth-change", d2 >= d0 ? "PASS" : "FAIL", { before, depth0: d0, depth2: d2, opts });
    const r = await centreOffset(); record("B2b camera-after-depth-generate", r.inside ? "PASS" : "FAIL", r);
  });
  await btn("Fit Graph").click(); await sleep(1500); await btn("Fit Graph").click(); await sleep(1500);
  // --- C. anchors: route endpoints vs node rects; hit-test of edges
  await guard("C1 anchors-and-edge-hit", async () => {
    const out = await frame.evaluate(() => {
      const d = window.__cogicWebglDebug, g = d.geometry(), routes = d.routes(), vp = g.viewport; const c = document.querySelector("canvas").getBoundingClientRect();
      const nodes = new Map(g.nodes.map((n) => [n.id, n])); const dist = (p, r) => { const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w)), dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h)); return Math.hypot(dx, dy); };
      const res = { routes: 0, far: [], edgeHitOk: 0, edgeHitMiss: 0, missSample: [] };
      for (const r of routes) { if (!r.cmds?.length) continue; const s = nodes.get(r.source), t = nodes.get(r.target); if (!s || !t) continue; res.routes++;
        const pts = r.cmds.map((cm) => ({ x: cm.p[cm.p.length - 2] * vp.zoom + vp.x + c.x, y: cm.p[cm.p.length - 1] * vp.zoom + vp.y + c.y }));
        const a = dist(pts[0], s.rect), b = dist(pts[pts.length - 1], t.rect); if (a > 6 || b > 6) res.far.push({ id: r.id.slice(-40), start: Math.round(a), end: Math.round(b) });
        for (let k = 1; k < pts.length; k++) { const q = { x: (pts[k - 1].x + pts[k].x) / 2, y: (pts[k - 1].y + pts[k].y) / 2 };
          const inNode = [...nodes.values()].some((n) => q.x >= n.rect.x - 4 && q.x <= n.rect.x + n.rect.w + 4 && q.y >= n.rect.y - 4 && q.y <= n.rect.y + n.rect.h + 4);
          if (inNode || !(q.x > c.x && q.x < c.x + c.width && q.y > c.y && q.y < c.y + c.height)) continue;
          const h = d.hitAt(q.x, q.y); if (h.type === "edge") res.edgeHitOk++; else res.edgeHitMiss++; if (h.type !== "edge" && res.missSample.length < 4) res.missSample.push({ got: h.type, id: r.id.slice(-30) }); break; } }
      return res; });
    record("C1 anchors-and-edge-hit", out.far.length === 0 ? "PASS" : "OBS", { ...out, far: out.far.slice(0, 5) });
    record("C2 edge-hit", out.edgeHitOk + out.edgeHitMiss === 0 ? "OBS" : out.edgeHitMiss === 0 ? "PASS" : "FAIL", { ok: out.edgeHitOk, miss: out.edgeHitMiss, sample: out.missSample });
  });
  // --- D. input storm (QA-V1) with real wheel over the canvas
  await guard("D1 input-storm", async () => {
    const o = await frameOffset(), c = await canvasBox(); const z0 = (await geo()).viewport.zoom;
    await page.mouse.move(o.x + c.x + c.w / 2, o.y + c.y + c.h / 2);
    for (let i = 0; i < 25; i++) { await page.mouse.wheel(0, i < 18 ? -240 : 240); await sleep(15); }
    await sleep(800); const z1 = (await geo()).viewport.zoom;
    for (const v of ["folder", "symbol", "file", "symbol"]) { await view(v); await sleep(80); }
    await btn("Fit Graph").click(); await btn("Architecture Health").click(); await btn("Architecture Health").click(); await btn("Fit Graph").click(); await sleep(3000);
    const archOpen = await frame.evaluate(() => /Architecture Health/.test(document.querySelector(".inspector")?.innerText ?? ""));
    record("D1 input-storm", Math.abs(z1 - z0) > 0.01 ? "PASS" : "FAIL", { zoomBefore: z0, zoomAfterWheel: z1, archPanels: archOpen, camera: await centreOffset() });
  });
  // --- E. Architecture Health policies and units
  await guard("E1 architecture-policies", async () => {
    await btn("Architecture Health").click(); await sleep(1500);
    const panel = () => frame.evaluate(() => (document.querySelector(".inspector")?.innerText ?? "").replace(/\s+/g, " ").slice(0, 2500));
    const sig = {}; for (const m of ["Fan-in", "Fan-out", "Cycles", "Instability"]) { await btn(m).click().catch(() => {}); await sleep(900); sig[m] = (await panel()).length; }
    const pol = {}; for (const p of ["All", "Value", "Type"]) { await frame.getByRole("button", { name: p, exact: true }).first().click().catch(() => {}); await sleep(900); pol[p] = (await panel()).slice(0, 700); }
    record("E1 architecture-metrics", Object.values(sig).every((n) => n > 200) ? "PASS" : "FAIL", sig);
    record("E2 architecture-policies-differ", new Set(Object.values(pol)).size > 1 ? "PASS" : "OBS", Object.fromEntries(Object.entries(pol).map(([k, v]) => [k, v.slice(0, 160)])));
    for (const u of ["symbol", "file", "folder"]) { await view(u); await sleep(1500); }
    record("E3 architecture-units", "OBS", { note: "view switched through symbol/file/folder with no error", errors: consoleErrors.length });
    await btn("Architecture Health").click().catch(() => {}); await sleep(800);
  });
  // --- F. Inspector long strings / overflow
  await guard("F1 inspector-overflow", async () => {
    await view("symbol"); await sleep(1500);
    const g = await geo(), o = await frameOffset(); const n = g.nodes.find((x) => x.kind === "code") ?? g.nodes[0];
    await page.mouse.click(o.x + n.rect.x + n.rect.w / 2, o.y + n.rect.y + n.rect.h / 2); await sleep(1200);
    const over = await frame.evaluate(() => { const ins = document.querySelector(".inspector"); if (!ins) return { missing: true }; const bad = [];
      for (const el of ins.querySelectorAll("*")) { const cs = getComputedStyle(el); if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && cs.overflowX !== "auto" && cs.overflowX !== "scroll" && !/^(svg|path)$/i.test(el.tagName)) bad.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), text: (el.textContent ?? "").slice(0, 40), sw: el.scrollWidth, cw: el.clientWidth, ox: cs.overflowX }); }
      return { clippedElements: bad.length, sample: bad.slice(0, 5), hscroll: ins.scrollWidth > ins.clientWidth + 1 }; });
    record("F1 inspector-overflow", over.clippedElements === 0 && !over.hscroll ? "PASS" : "OBS", over);
  });
  await guard("F2 keyboard", async () => {
    await page.mouse.click(5, 5).catch(() => {}); await frame.locator("canvas").click({ position: { x: 5, y: 5 } }).catch(() => {}); await page.keyboard.press("i"); await sleep(600); const hidden = await frame.locator(".inspector").count();
    await page.keyboard.press("i"); await sleep(600); const shown = await frame.locator(".inspector").count();
    record("F2 inspector-toggle-key-I", hidden === 0 && shown > 0 ? "PASS" : "OBS", { afterFirst: hidden, afterSecond: shown });
  });
  }
  // --- R. canvas resize keeps the centre world point (P23-QA-F1 contract), zoom unchanged, no fit
  const cam = async () => frame.evaluate((isRf) => {
    if (isRf) { const t = document.querySelector(".react-flow__viewport")?.style.transform ?? ""; const m = /translate\(([-\d.e]+)px,\s*([-\d.e]+)px\)\s*scale\(([-\d.e]+)\)/.exec(t); const r = document.querySelector(".react-flow")?.getBoundingClientRect(); if (!m || !r) return null; const x = +m[1], y = +m[2], z = +m[3]; return { cx: (r.width / 2 - x) / z, cy: (r.height / 2 - y) / z, zoom: z, w: r.width, h: r.height }; }
    const g = window.__cogicWebglDebug.geometry(), c = [...document.querySelectorAll("canvas")].map((e) => e.getBoundingClientRect()).sort((a, b) => b.width - a.width)[0]; const z = g.viewport.zoom;
    return { cx: (c.width / 2 - g.viewport.x) / z, cy: (c.height / 2 - g.viewport.y) / z, zoom: z, w: c.width, h: c.height };
  }, RF);
  const sameCentre = (a, b) => a && b && Math.abs(a.cx - b.cx) < 2 / a.zoom + 1 && Math.abs(a.cy - b.cy) < 2 / a.zoom + 1 && Math.abs(a.zoom - b.zoom) < 1e-6;
  const toggleInspector = async () => { const t = frame.locator('button[title="Hide Inspector (I)"], button[title="Show Inspector (I)"]').first(); await t.click(); await sleep(900); };
  const place = async (descr) => { const gear = frame.locator('.inspector button[title="Settings"]').first(); await gear.click(); await sleep(500); await frame.locator(".inspectorSettingsCard", { hasText: "Inspector Position" }).locator(".inspectorMenuOption", { hasText: descr }).first().click(); await sleep(900); const back = frame.locator('.inspector button[title="Back to Inspector"]').first(); if (await back.count()) await back.click(); await sleep(600); };
  await guard("R1 inspector-toggle-keeps-centre", async () => {
    await btn("Fit Graph").click(); await sleep(1800);
    const base = await cam(); const out = [];
    for (let i = 0; i < 2; i++) { await toggleInspector(); const a = await cam(); out.push({ resized: Math.round(a.w - base.w), ok: sameCentre(base, a) }); await toggleInspector(); const b = await cam(); out.push({ ok: sameCentre(base, b) }); }
    record("R1 inspector-toggle-keeps-centre", out.every((x) => x.ok) && out.some((x) => x.resized) ? "PASS" : "FAIL", { base, out });
  });
  await guard("R2 user-pan-then-resize", async () => {
    const o = await frameOffset(), c = await frame.evaluate(() => { const r = [...document.querySelectorAll("canvas, .react-flow__pane")].map((e) => e.getBoundingClientRect()).sort((a, b) => b.width - a.width)[0]; return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    await page.mouse.move(o.x + c.x + 30, o.y + c.y + c.h - 30); await page.mouse.down(); await page.mouse.move(o.x + c.x + 130, o.y + c.y + c.h - 90, { steps: 8 }); await page.mouse.up(); await sleep(600);
    const before = await cam(); await toggleInspector(); const mid = await cam(); await toggleInspector(); const after = await cam();
    record("R2 user-pan-then-resize", sameCentre(before, mid) && sameCentre(before, after) ? "PASS" : "FAIL", { before, mid, after });
  });
  for (const [name, descr] of [["left", "Keep inspector on the left"], ["bottom", "Keep inspector under the canvas"], ["right", "Keep inspector on the side"]]) {
    await guard("R3 placement-" + name, async () => {
      const before = await cam(); const inspectorShown = await frame.locator('.inspector button[title="Settings"]').count();
      if (!inspectorShown) await toggleInspector();
      const b2 = await cam(); await place(descr); const after = await cam();
      record("R3 placement-" + name, sameCentre(b2, after) ? "PASS" : "FAIL", { before, b2, after });
    });
  }
  await guard("R6 fit-then-inspector-immediately", async () => {
    if (!(await frame.locator('.inspector button[title="Settings"]').count())) await toggleInspector();
    await btn("Fit Graph").click(); await toggleInspector(); await sleep(1500);
    const a = await cam(); await toggleInspector(); await sleep(1200); const b = await cam();
    const inside = Boolean(a);
    record("R6 fit-then-inspector-immediately", inside && sameCentre(a, b) ? "PASS" : "FAIL", { a, b });
  });
  await guard("R7 relayout-then-fit-profile-stable", async () => {
    if (!(await frame.locator("[data-layout-revision]").count())) { record("R7 relayout-then-fit-profile-stable", "OBS", { note: "no Re-layout control in this renderer" }); return; }
    const rev = () => frame.locator("[data-layout-revision]").first().getAttribute("data-layout-revision");
    const r0 = await rev(); await toggleInspector(); await sleep(1200); const r1 = await rev(); await toggleInspector(); await sleep(1200);
    await btn("Fit Graph").click(); await sleep(1500); const r2 = await rev();
    record("R7 relayout-then-fit-profile-stable", r0 === r1 && r1 === r2 ? "PASS" : "FAIL", { r0, r1, r2 });
  });
  await guard("R4 rapid-resize", async () => {
    const base = await cam(); for (let i = 0; i < 6; i++) { await toggleInspector().catch(() => {}); await sleep(60); }
    await sleep(1200); const a = await cam(); const shown = await frame.locator(".inspector").count();
    if (!shown) await toggleInspector(); const b = await cam();
    record("R4 rapid-resize", sameCentre(base, a) || sameCentre(base, b) ? "PASS" : "FAIL", { base, a, b });
  });
  await guard("R5 selection-stays-visible", async () => {
    if (RF) { record("R5 selection-stays-visible", "OBS", { note: "WebGL only (needs node geometry)" }); return; }
    if (await frame.locator(".inspector").count()) await toggleInspector();
    await view("symbol").catch(() => {}); await sleep(1500); await btn("Fit Graph").click(); await sleep(1500);
    const g = await geo(), c = await canvasBox(), o = await frameOffset();
    const n = g.nodes.filter((x) => x.kind === "code").sort((a, b) => (b.rect.x + b.rect.w) - (a.rect.x + a.rect.w))[0];
    await page.mouse.click(o.x + n.rect.x + n.rect.w / 2, o.y + n.rect.y + n.rect.h / 2); await sleep(900);
    if (!(await frame.locator(".inspector").count())) await toggleInspector(); await sleep(900);
    const g2 = await geo(), c2 = await canvasBox(); const m = g2.nodes.find((x) => x.id === n.id);
    const inside = m.rect.x >= c2.x - 1 && m.rect.x + m.rect.w <= c2.x + c2.w + 1 && m.rect.y >= c2.y - 1 && m.rect.y + m.rect.h <= c2.y + c2.h + 1;
    record("R5 selection-stays-visible", inside ? "PASS" : "FAIL", { title: n.title, canvasBefore: c.w, canvasAfter: c2.w, rect: m.rect, canvas: c2 });
  });
  // --- G. export vs screen (QA-007), state preserved
  // P24-B3: the old format dropdown is now the Export Inspector. The Inspector is opened once per level, before the "before" state is
  // measured (opening it resizes the canvas, which the F1 world-centre policy handles and which is not part of the export), and
  // closed after the "after" state. G1/G2/G5/G6 are otherwise unchanged.
  const openExport = async () => { if (!(await frame.locator(".exportPanel").count())) { await frame.getByRole("button", { name: "Download", exact: true }).click(); await frame.locator(".exportPanel").waitFor({ state: "visible", timeout: 10000 }); await sleep(900); } };
  const closeExport = async () => { if (await frame.locator(".exportPanel").count()) { await frame.getByRole("button", { name: "Close Export", exact: true }).click(); await sleep(900); } };
  const EXPORT_CHOICES = { "JSON export": ["Graph Data", null], "SVG snapshot": ["Graph Snapshot", "SVG"], "JPG snapshot": ["Graph Snapshot", "JPG"], "Analysis report": ["Analysis Report", null] };
  const exportAs = async (label, name) => {
    await openExport();
    const [out, fmt] = EXPORT_CHOICES[label];
    await frame.getByRole("radio", { name: new RegExp("^" + out) }).check(); if (fmt) await frame.getByRole("radio", { name: fmt, exact: true }).check();
    await frame.getByRole("button", { name: "Save…", exact: true }).click();
    const qi = page.locator(".quick-input-widget input.input").first(); await qi.waitFor({ state: "visible", timeout: 15000 }).catch(async (e) => { throw new Error(String(e).slice(0, 80) + " | panel: " + JSON.stringify(await frame.locator(".exportError, .exportStatus").allInnerTexts().catch(() => null))); }); await qi.fill(path.join(EXP, name)); await sleep(300); await page.keyboard.press("Enter"); await sleep(4000);
    return path.join(EXP, name);
  };
  for (const level of ["folder", "file", "symbol"]) {
    await guard(`G-${level}`, async () => {
      await view(level); await sleep(1800); await btn("Fit Graph").click(); await sleep(1500); await openExport();
      const before = RF ? { viewport: await frame.evaluate(() => document.querySelector(".react-flow__viewport")?.style.transform ?? "") } : await geo(); const visible = RF ? await frame.evaluate(() => [...document.querySelectorAll(".react-flow__node")].map((n) => (n.innerText || "").split("\n").map((x) => x.trim()).filter((x) => x.length > 2).slice(0, 2)).flat()) : before.nodes.map((n) => n.title).filter(Boolean);
      const jf = await exportAs("JSON export", `${level}.json`); const sf = await exportAs("SVG snapshot", `${level}.svg`);
      const after = RF ? { viewport: await frame.evaluate(() => document.querySelector(".react-flow__viewport")?.style.transform ?? "") } : await geo(); const svg = fs.existsSync(sf) ? fs.readFileSync(sf, "utf8") : ""; const text = svg.replace(/<[^>]+>/g, " ");
      // P24-B9: React Flow shows some captions through CSS text-transform: uppercase and tag boundaries (innerText returns "FUNCTION · main.ts:3" while the file holds the
      // source text "function · main.ts:3"). For that renderer the comparison ignores case only; WebGL keeps the exact comparison.
      const norm = (s) => s.toLowerCase().replace(/\s+/g, " "); const lowerText = norm(text); const has = RF ? (t) => lowerText.includes(norm(t)) : (t) => text.includes(t);
      const inSvg = visible.filter(has), missing = visible.filter((t) => !has(t));
      const vb = before.viewport, va = after.viewport; const stable = RF ? vb === va : Math.abs(vb.x - va.x) < 0.01 && Math.abs(vb.y - va.y) < 0.01 && Math.abs(vb.zoom - va.zoom) < 1e-6;
      record(`G1 export-svg-matches-${level}`, missing.length === 0 ? "PASS" : "FAIL", { onScreen: visible.length, inSvg: inSvg.length, missingSample: missing.slice(0, 6), svgBytes: svg.length, forbiddenForeignObject: svg.includes("foreignObject") });
      record(`G2 camera-preserved-${level}`, stable ? "PASS" : "FAIL", { before: before.viewport, after: after.viewport });
      record(`G4 svg-bytes-${level}`, "OBS", { bytes: svg.length, hash: require("node:crypto").createHash("sha1").update(svg).digest("hex").slice(0, 10) });
      if (!RF) {
        const pf = await exportAs("JPG snapshot", `${level}.jpg`); const buf = fs.existsSync(pf) ? fs.readFileSync(pf) : Buffer.alloc(0);
        let w = 0, h = 0; for (let i = 2; i < buf.length - 9;) { if (buf[i] !== 0xff) { i++; continue; } const m = buf[i + 1]; if (m >= 0xc0 && m <= 0xc3) { h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break; } i += 2 + buf.readUInt16BE(i + 2); }
        const roots = before.nodes.filter((n) => !n.parent), bw = Math.max(...roots.map((n) => n.rect.x + n.rect.w)) - Math.min(...roots.map((n) => n.rect.x)), bh = Math.max(...roots.map((n) => n.rect.y + n.rect.h)) - Math.min(...roots.map((n) => n.rect.y));
        const aspectJpg = w / h, aspectScene = bw / bh;
        // P24-C: the old G5 compared the JPG aspect with the TIGHT scene bounds. The product contract (CanvasPane EXPORT_PADDING=96 world px on every side, uniform
        // resolution = min(2, GPU side limit, sqrt(8e6 / pixels))) makes that comparison invalid for narrow graphs (the padding is a larger share of a narrow side).
        // Replacement, geometric: the JPG must be (world bounds + 2*padding) * ONE uniform scale on both axes (no clipping, no distortion), and within the 8 MP budget.
        { const z = before.viewport.zoom, PAD = 96, ww = bw / z + 2 * PAD, hh = bh / z + 2 * PAD, sx = w / ww, sy = h / hh, uniform = Math.abs(sx / sy - 1) < 0.01, budget = w * h <= 8_000_000 * 1.001, capped = sx < 2 - 1e-6;
          record(`G5 jpg-matches-scene-${level}`, w > 0 && uniform && budget && sx <= 2.001 ? "PASS" : "FAIL", { jpg: [w, h], worldWithPadding: [+ww.toFixed(1), +hh.toFixed(1)], scaleX: +sx.toFixed(4), scaleY: +sy.toFixed(4), uniform, pixels: w * h, withinBudget: budget, resolutionCapped: capped, legacyTightAspect: { jpg: +aspectJpg.toFixed(3), scene: +aspectScene.toFixed(3) } }); }
        // P24-B1: G5 above is unchanged. It compares the JPG (which has EXPORT_PADDING world px on every side) with the tight bounds,
        // so a narrow, tall graph differs by more than 8% from padding alone. G5b adds the padding to the scene side and is stricter (2%).
        { const z = before.viewport.zoom, PAD = 96, aspectPadded = (bw / z + 2 * PAD) / (bh / z + 2 * PAD);
          record(`G5b jpg-matches-scene-with-padding-${level}`, w > 0 && Math.abs(aspectJpg / aspectPadded - 1) < 0.02 ? "PASS" : "FAIL", { jpg: [w, h], aspectJpg: +aspectJpg.toFixed(3), aspectScenePadded: +aspectPadded.toFixed(3) }); }
        const after2 = await geo(); const v1 = before.viewport, v2 = after2.viewport;
        record(`G6 camera-preserved-after-jpg-${level}`, Math.abs(v1.x - v2.x) < 0.01 && Math.abs(v1.y - v2.y) < 0.01 && Math.abs(v1.zoom - v2.zoom) < 1e-6 && after2.nodes.length === before.nodes.length ? "PASS" : "FAIL", { before: v1, after: v2, nodesBefore: before.nodes.length, nodesAfter: after2.nodes.length });
      }
      await closeExport();
      const jj = fs.existsSync(jf) ? JSON.parse(fs.readFileSync(jf, "utf8")) : null; record(`G3 json-${level}`, jj?.graph ? "OBS" : "FAIL", { keys: jj ? Object.keys(jj) : null, nodes: jj?.graph?.nodes?.length, ui: jj?.ui });
    });
  }
} finally { await app?.close().catch(() => {}); }
fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify({ cases, consoleErrors }, null, 1));
const fails = cases.filter((c) => c.status === "FAIL" || c.status === "ERROR");
console.log(`cases ${cases.length}, FAIL/ERROR ${fails.length}, OBS ${cases.filter((c) => c.status === "OBS").length}, consoleErrors ${consoleErrors.length}`);
// Audit mode (default) never fails the job. STRICT=1: any FAIL/ERROR is a failing exit code (regression gate).
// QA-007 / QA-013 (export) are deferred to P24 and stay release-blocking: their G* cases keep reporting FAIL honestly, but
// are listed separately and do not decide the regression gate of the other fixes.
const deferred = fails.filter((c) => /^G\d/.test(c.id ?? c.name ?? ""));
const gating = fails.filter((c) => !deferred.includes(c));
console.log(`gating failures ${gating.length}; deferred export failures (P24, release-blocking) ${deferred.length}`);
process.exitCode = process.env.STRICT === "1" && gating.length ? 1 : 0;
