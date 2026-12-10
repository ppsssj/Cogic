// P23-QA-F6 targeted verification: narrow editor/sidebar layout, Diagnostics chip, Graph Debugger mode switch, same START/END,
// Enter-after-search. Usage: node f6.mjs <new-output-dir>. Env: VSCODE_EXE, PLAYWRIGHT_CORE. STRICT=1 fails on FAIL/ERROR.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
const OUT = path.resolve(process.argv[2]);
const EXE = process.env.VSCODE_EXE; if (!EXE) throw new Error("Set VSCODE_EXE");
if (os.freemem() / 1048576 < Number(process.env.COGIC_E2E_MIN_FREE_MIB ?? 2200)) throw new Error("preflight: low memory");
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace"), SHOTS = path.join(OUT, "shots");
if (fs.existsSync(userData)) throw new Error("Use a new output folder");
fs.mkdirSync(path.join(userData, "User"), { recursive: true }); fs.mkdirSync(SHOTS, { recursive: true });
fs.cpSync(path.join(REPO, "e2e", "aggregate-inspector", "fixture"), workspace, { recursive: true });
fs.appendFileSync(path.join(workspace, "src", "main.ts"), '\nexport const p23qaBad: number = "not a number";\n');
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({ "workbench.startupEditor": "none", "cogic.experimental.renderer": process.env.RENDERER ?? "webgl", "telemetry.telemetryLevel": "off", "update.mode": "none", "window.restoreWindows": "none", "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden" }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cases = [];
const record = (id, status, detail) => { cases.push({ id, status, detail }); console.log(status.padEnd(5), id, JSON.stringify(detail).slice(0, 700)); };
const guard = async (id, fn) => { try { await fn(); } catch (e) { record(id, "ERROR", String(e).slice(0, 300)); } };
let app;
try {
  app = await electron.launch({ executablePath: EXE, args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window", ...(process.env.ELECTRON_EXTRA_ARGS ? JSON.parse(process.env.ELECTRON_EXTRA_ARGS) : [])], env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1" }, timeout: 60_000 });
  const page = await app.firstWindow();
  await page.waitForSelector(".monaco-workbench", { timeout: 60_000 });
  const setSize = async (w, h) => { await app.evaluate(({ BrowserWindow }, [w, h]) => { const x = BrowserWindow.getAllWindows()[0]; if (x.isMaximized()) x.unmaximize(); x.setBounds({ x: 0, y: 0, width: w, height: h }); }, [w, h]); await sleep(1500); };
  await setSize(1900, 1040); await sleep(2500);
  const quick = async (key, text, rowText) => { await page.keyboard.press(key); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: rowText }).first().waitFor({ timeout: 20_000 }); await sleep(400); await page.keyboard.press("Enter"); await sleep(1500); };
  const findFrames = async () => { const out = []; for (const f of page.frames()) { if (!f.url().startsWith("vscode-webview://")) continue; if (await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) out.push(f); } return out; };
  const shot = async (n) => page.screenshot({ path: path.join(SHOTS, n + ".png") }).catch(() => {});
  await quick("Control+P", "src/main.ts", "main.ts"); await page.keyboard.press("Control+B"); await sleep(600);
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame; for (let i = 0; i < 60 && !frame; i++) { frame = (await findFrames())[0]; await sleep(500); }
  if (!frame) throw new Error("Cogic webview not found");
  const btn = (f, name) => f.getByRole("button", { name, exact: true }).first();
  const waitNodes = async (f) => { for (let i = 0; i < 100; i++) { await sleep(200); if ((await f.evaluate(() => window.__cogicWebglDebug?.geometry().nodes.length ?? 0).catch(() => 0)) > 2) return; } };
  const offset = async () => page.locator("iframe").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; }).sort((a, b) => b.w - a.w)[0]);
  await btn(frame, "Generate").click(); await waitNodes(frame); await sleep(2500);
  const geo = () => frame.evaluate(() => window.__cogicWebglDebug.geometry());
  const rectOf = (f, sel) => f.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) }; }, sel);
  const clickNode = async (n) => { const o = await offset(); await page.mouse.click(o.x + n.rect.x + n.rect.w / 2, o.y + n.rect.y + Math.min(n.rect.h / 2, 30)); await sleep(500); };
  const codeNodes = async () => (await geo()).nodes.filter((n) => n.kind === "code");

  // ---- QA-006 Diagnostics chip vs group titles
  await guard("QA-006 diagnostics-chip", async () => {
    const chip = await rectOf(frame, ".cgDiagSummary");
    if (!chip) { record("QA-006 diagnostics-chip", "OBS", { note: "no diagnostics chip in this environment (no TypeScript diagnostics produced)" }); return; }
    await btn(frame, "Fit Graph").click(); await sleep(1800);
    const g = await geo(); const c2 = await rectOf(frame, ".cgDiagSummary");
    const hit = []; for (const n of g.nodes) { const h = n.header ?? (n.kind !== "code" ? { x: n.rect.x, y: n.rect.y, w: n.rect.w, h: 30 } : null); if (!h) continue; if (h.x < c2.r && h.x + h.w > c2.x && h.y < c2.b && h.y + h.h > c2.y) hit.push(n.title); }
    const others = await frame.evaluate(() => [...document.querySelectorAll(".canvasOverlay")].map((e) => { const r = e.getBoundingClientRect(); return { c: e.className.toString().slice(0, 40), x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), b: Math.round(r.bottom) }; }));
    const ov = others.filter((o) => !o.c.includes("cgDiagSummary") && o.x < c2.r && o.r > c2.x && o.y < c2.b && o.b > c2.y);
    record("QA-006 diagnostics-chip", hit.length === 0 && ov.length === 0 ? "PASS" : "FAIL", { chip: c2, overlapsGroupHeaders: hit, overlapsOverlays: ov }); await shot("qa006");
  });

  // ---- QA-010 Enter after search keeps zoom and moves to the result
  await guard("QA-010 enter-after-search", async () => {
    await btn(frame, "Fit Graph").click(); await sleep(1800);
    const z0 = (await geo()).viewport.zoom;
    const input = frame.locator('input[aria-label="Search nodes, files, symbols"]'); await input.fill("main"); await sleep(700);
    const g1 = await geo(); const hit = g1.nodes.filter((n) => /searchHit/.test(n.states ?? "") && n.kind === "code"); const stateSample = g1.nodes.slice(0, 4).map((n) => n.kind + ":" + n.states);
    const c = await frame.evaluate(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const dist = (n) => Math.hypot(n.rect.x + n.rect.w / 2 - (c.x + c.w / 2), n.rect.y + n.rect.h / 2 - (c.y + c.h / 2));
    const before = hit.length ? Math.round(Math.min(...hit.map(dist))) : null;
    await input.press("Enter"); await sleep(1200);
    const g2 = await geo(); const hit2 = g2.nodes.filter((n) => /searchHit/.test(n.states ?? "") && n.kind === "code");
    const after = hit2.length ? Math.round(Math.min(...hit2.map(dist))) : null;
    const ok = hit.length > 0 && after !== null && after < 40 && Math.abs(g2.viewport.zoom - z0) < 1e-6;
    record("QA-010 enter-after-search", ok ? "PASS" : "FAIL", { stateSample, hits: hit.length, distBefore: before, distAfter: after, zoomBefore: z0, zoomAfter: g2.viewport.zoom });
    await input.fill(""); await sleep(500);
  });

  // ---- QA-008 / QA-011 Graph Debugger
  const gd = frame.locator(".graphDebuggerControls");
  const ep = async (which) => frame.locator(`.graphDebuggerEndpoint[data-endpoint="${which}"] .graphDebuggerEndpointName`).innerText().catch(() => null);
  const tab = (name) => frame.locator(".graphDebuggerModeTabs button", { hasText: new RegExp("^" + name + "$") });
  await guard("QA-008 mode-switch-pick-reset", async () => {
    await btn(frame, "Graph Debugger").click(); await sleep(1200); await btn(frame, "Fit Graph").click().catch(() => {}); await sleep(1500);
    const nodes = await codeNodes(); const first = nodes[0];
    await btn(frame, "Pick Start").click(); await sleep(300); await clickNode(first); const start0 = await ep("start");
    await btn(frame, "Pick End").click(); await sleep(300);
    const hintBefore = await frame.locator(".graphDebuggerHint", { hasText: "Click a valid graph symbol" }).count();
    const seq = []; for (const m of ["Compare", "Runtime", "Static"]) { await tab(m).click(); await sleep(700); seq.push({ m, hint: await frame.locator(".graphDebuggerHint", { hasText: "Click a valid graph symbol" }).count(), start: await ep("start") }); }
    const pressed = await frame.getByRole("button", { name: /Cancel End pick/ }).count();
    const ok = hintBefore === 1 && seq.every((s) => s.hint === 0 && s.start === start0) && pressed === 0 && Boolean(start0);
    record("QA-008 mode-switch-pick-reset", ok ? "PASS" : "FAIL", { start0, hintBefore, seq, cancelButtonLeft: pressed });
  });
  await guard("QA-011 same-start-end", async () => {
    const nodes = await codeNodes(); const n = nodes.find((x) => /w1/.test(x.title)) ?? nodes[0];
    await btn(frame, "Reset").click().catch(() => {}); await sleep(500);
    await btn(frame, "Pick Start").click(); await sleep(300); await clickNode(n);
    await btn(frame, "Pick End").click(); await sleep(300); await clickNode(n);
    const s = await ep("start"), e = await ep("end");
    const run = frame.getByRole("button", { name: /Explore/ }).first(); if (await run.isEnabled().catch(() => false)) await run.click(); await sleep(1000);
    const noteStatic = await frame.locator(".graphDebuggerStatus", { hasText: "START and END are the same symbol" }).count();
    await tab("Runtime").click(); await sleep(700);
    const noteRuntime = await frame.locator(".graphDebuggerStatus", { hasText: "START and END are the same symbol" }).count();
    const observe = await frame.getByRole("button", { name: "Observe Start–End" }).count();
    const stillSame = (await ep("start")) === s && (await ep("end")) === e;
    await tab("Static").click(); await sleep(500);
    record("QA-011 same-start-end", s && s === e && noteStatic === 1 && noteRuntime === 0 && observe === 1 && stillSame ? "PASS" : "FAIL", { s, e, noteStatic, noteRuntime, observeButtonPresent: observe, endpointsKept: stillSame }); await shot("qa011");
  });
  await btn(frame, "Graph Debugger").click().catch(() => {});

  // ---- QA-V3 Inspector "I" shortcut contract
  await guard("QA-V3 inspector-I-shortcut", async () => {
    await setSize(1900, 1040); await sleep(1500);
    const f = (await findFrames()).sort((a, b) => 0)[0]; const o = await offset();
    const title = () => f.locator('button[title="Hide Inspector (I)"], button[title="Show Inspector (I)"]').first().getAttribute("title");
    const t0 = await title();
    // focus the webview on a neutral spot (canvas corner), then press I
    await page.mouse.click(o.x + 8, o.y + 200); await sleep(300);
    await page.keyboard.press("i"); await sleep(500); const t1 = await title();
    await page.keyboard.press("i"); await sleep(500); const t2 = await title();
    // typing in the search box must not toggle
    const input = f.locator('input[aria-label="Search nodes, files, symbols"]'); await input.click(); await page.keyboard.type("ii"); await sleep(400); const t3 = await title(); const typed = await input.inputValue(); await input.fill(""); 
    // Ctrl+I must not toggle
    await page.mouse.click(o.x + 8, o.y + 200); await sleep(200); await page.keyboard.press("Control+i"); await sleep(500); const t4 = await title();
    await page.keyboard.press("Escape"); await sleep(300);
    record("QA-V3 inspector-I-shortcut", t0 !== t1 && t2 === t0 && t3 === t0 && typed === "ii" && t4 === t0 ? "PASS" : "FAIL", { t0, afterI: t1, afterII: t2, whileTyping: t3, typed, afterCtrlI: t4 });
  });

  // ---- QA-004 / QA-009 narrow editor and sidebar
  const measure = async (f, label) => {
    const m = await f.evaluate(() => {
      const R = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) }; };
      const ins = document.querySelector(".inspector"), ir = ins?.getBoundingClientRect();
      const bad = ins ? [...ins.querySelectorAll("button, input, select, h1, h2, h3, strong")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left < ir.right && r.right > ir.left && (r.right > ir.right + 1 || r.left < ir.left - 1); }) : [];
      const wide = (() => { const b = ins?.querySelector(".inspectorBody"); return b ? [...b.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().width > b.clientWidth + 1).slice(0, 6).map((e) => e.tagName + "." + String(e.className).slice(0, 50) + " w" + Math.round(e.getBoundingClientRect().width)) : []; })();
      const over = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(e).position !== "absolute"; }).slice(0, 5).map((e) => e.tagName + "." + String(e.className).slice(0, 30) + " r" + Math.round(e.getBoundingClientRect().right)); const bodyPad = getComputedStyle(document.body).padding;
      const culprits = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); if (r.width < innerWidth + 8 || getComputedStyle(e).position === "absolute") return false; return ![...e.children].some((c) => c.getBoundingClientRect().width >= r.width - 4); }).slice(0, 4).map((e) => e.tagName + "." + String(e.className).slice(0, 30) + " w" + Math.round(e.getBoundingClientRect().width) + " minW " + getComputedStyle(e).minWidth + " W " + getComputedStyle(e).width);
      const bottomCarousel = Boolean(ins?.classList.contains("inspector--bottom"));
      const padWide = (() => { const b = ins?.querySelector(".inspectorBody"); return b ? [...b.querySelectorAll(".inspectorPad > *")].filter((e) => e.getBoundingClientRect().width > b.clientWidth + 1).map((e) => String(e.className).slice(0, 40) + " w" + Math.round(e.getBoundingClientRect().width)) : []; })();
      const hscroll = ins && !bottomCarousel ? [...ins.querySelectorAll("*")].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.right > ir.left && r.left < ir.right && /(auto|scroll)/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1; }).slice(0, 3).map((e) => e.tagName + "." + String(e.className).slice(0, 40) + " " + e.scrollWidth + ">" + e.clientWidth) : []; const clipped = bad.length; const clippedSample = bad.slice(0, 3).map((e) => e.tagName + "." + String(e.className).slice(0, 40) + " " + Math.round(e.getBoundingClientRect().right) + ">" + Math.round(ir.right));
      return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, topbar: R(".topbar"), filters: R(".filtersBar"), canvas: R(".canvasFlow"), inspector: R(".inspector"), clipped, clippedSample, hscroll, wide, padWide, bottomCarousel, over, bodyPad, culprits };
    });
    const chrome = (m.topbar?.h ?? 0) + (m.filters?.h ?? 0);
    const insideX = !m.inspector || (m.inspector.x >= -1 && m.inspector.r <= m.vw + 1);
    const ok = m.scrollW <= m.vw + 1 && insideX && m.clipped === 0 && m.hscroll.length === 0 && m.padWide.length === 0 && (m.canvas?.w ?? 0) >= 200 && (m.canvas?.h ?? 0) >= 150;
    return { label, ok, chrome, ...m };
  };
  const place = async (f, descr) => { if (!(await f.locator('.inspector button[title="Settings"]').count())) { await f.locator('button[title="Show Inspector (I)"]').first().click().catch(() => {}); await sleep(700); } await f.locator('.inspector button[title="Settings"]').first().click(); await sleep(400); await f.locator(".inspectorSettingsCard", { hasText: "Inspector Position" }).locator(".inspectorMenuOption", { hasText: descr }).first().click(); await sleep(900); const back = f.locator('.inspector button[title="Back to Inspector"]').first(); if (await back.count()) await back.click(); await sleep(800); };
  await guard("QA-004/009 narrow-editor", async () => {
    await setSize(700, 900); await sleep(1500);
    const f = (await findFrames())[0]; const out = [];
    for (const [n, d] of [["auto", null], ["left", "Keep inspector on the left"], ["right", "Keep inspector on the side"], ["bottom", "Keep inspector under the canvas"]]) { if (d) await place(f, d); const m = await measure(f, "editor-" + n); out.push(m); await shot("narrow-editor-" + n); }
    record("QA-004/009 narrow-editor", out.every((o) => o.ok) ? "PASS" : "FAIL", out.map((o) => ({ l: o.label, ok: o.ok, vw: o.vw, scrollW: o.scrollW, chromeH: o.chrome, canvas: o.canvas && [o.canvas.w, o.canvas.h], inspector: o.inspector && [o.inspector.x, o.inspector.w, o.inspector.h], clipped: o.clipped, sample: o.clippedSample, hscroll: o.hscroll, wide: o.wide, padWide: o.padWide, carousel: o.bottomCarousel, over: o.over, bodyPad: o.bodyPad, culprits: o.culprits })));
  });
  await guard("QA-004/009 narrow-sidebar", async () => {
    await setSize(1300, 900); await quick("Control+P", "src/main.ts", "main.ts"); await page.keyboard.press("Control+B"); await sleep(800);
    await page.keyboard.press("Control+Shift+P"); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill(">Cogic: Focus Sidebar View"); await sleep(900); await page.keyboard.press("Enter"); await sleep(2500);
    let sf; for (let i = 0; i < 30; i++) { const fs2 = await findFrames(); for (const f of fs2) { const w = await f.evaluate(() => innerWidth); if (w < 500) sf = f; } if (sf) break; await sleep(500); }
    if (!sf) { record("QA-004/009 narrow-sidebar", "ERROR", "sidebar webview not found"); return; }
    await btn(sf, "Generate").click().catch(() => {}); await sleep(4000);
    if (process.env.PROBE) { const r = await sf.evaluate(() => { const root = document.querySelector(".appRoot"); const res = []; const w0 = root.getBoundingClientRect().width; for (const sel of [".topbar > *", ".filtersBar > *", ".main > *", ".inspector > *", ".inspector", ".canvas", ".topbar", ".filtersBar"]) { document.querySelectorAll(sel).forEach((e, k) => { const d = e.style.display; e.style.display = "none"; const w = root.getBoundingClientRect().width; e.style.display = d; if (w < w0 - 1) res.push(sel + "#" + k + " " + String(e.className).slice(0, 30) + " -> " + Math.round(w)); }); } return { w0, res }; }); console.log("PROBE", JSON.stringify(r)); }
    const out = [];
    for (const [n, d] of [["auto", null], ["left", "Keep inspector on the left"], ["right", "Keep inspector on the side"], ["bottom", "Keep inspector under the canvas"]]) { if (d) await place(sf, d); const m = await measure(sf, "sidebar-" + n); out.push(m); await shot("narrow-sidebar-" + n); }
    record("QA-004/009 narrow-sidebar", out.every((o) => o.ok) ? "PASS" : "FAIL", out.map((o) => ({ l: o.label, ok: o.ok, vw: o.vw, scrollW: o.scrollW, chromeH: o.chrome, canvas: o.canvas && [o.canvas.w, o.canvas.h], inspector: o.inspector && [o.inspector.x, o.inspector.w, o.inspector.h], clipped: o.clipped, sample: o.clippedSample, hscroll: o.hscroll, wide: o.wide, padWide: o.padWide, carousel: o.bottomCarousel, over: o.over, bodyPad: o.bodyPad, culprits: o.culprits })));
  });
} finally {
  fs.writeFileSync(path.join(OUT, "f6-result.json"), JSON.stringify(cases, null, 2));
  await app?.close().catch(() => {});
}
const fails = cases.filter((c) => c.status === "FAIL" || c.status === "ERROR");
console.log(`f6 cases ${cases.length}, FAIL/ERROR ${fails.length}`);
process.exitCode = process.env.STRICT === "1" && fails.length ? 1 : 0;
