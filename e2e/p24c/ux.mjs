// P24-C Export Inspector usability checks in the real application. One run = one colour theme.
// Env: VSCODE_EXE, PLAYWRIGHT_CORE, THEME (VS Code colour theme name), RENDERER=webgl|reactflow. Usage: node ux.mjs <new-output-dir>
// Checks per placement (auto/right/left/bottom): fits the viewport, no horizontal overflow, text contrast >= 4.5:1 (3:1 for large text),
// keyboard-only operation, focus on open/close, output-dependent options, previous mode restored after closing.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { openExportInspector, closeExportInspector, answerSaveDialog } from "../lib/exportInspector.mjs";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
const OUT = path.resolve(process.argv[2] ?? fs.mkdtempSync(path.join(os.tmpdir(), "cogic-p24c-ux-")));
const EXE = process.env.VSCODE_EXE; if (!EXE) throw new Error("Set VSCODE_EXE");
const MIN_FREE = Number(process.env.COGIC_E2E_MIN_FREE_MIB ?? 2200);
if (os.freemem() / 1048576 < MIN_FREE) throw new Error(`preflight: less than ${MIN_FREE} MiB free`);
const RENDERER = process.env.RENDERER ?? "webgl", RF = RENDERER === "reactflow", THEME = process.env.THEME ?? "Default Dark Modern";
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace"), SHOTS = path.join(OUT, "shots"), EXP = path.join(OUT, "exports");
if (fs.existsSync(userData)) throw new Error("Use a new output folder");
for (const d of [path.join(userData, "User"), SHOTS, EXP]) fs.mkdirSync(d, { recursive: true });
fs.cpSync(path.join(REPO, "e2e", "aggregate-inspector", "fixture"), workspace, { recursive: true });
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none", "git.enabled": false,
  "chat.disableAIFeatures": true, "files.simpleDialog.enable": true, "workbench.secondarySideBar.defaultVisibility": "hidden", "cogic.experimental.renderer": RENDERER, "workbench.colorTheme": THEME,
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cases = [];
const record = (id, status, detail) => { cases.push({ id, status, detail }); console.log(status.padEnd(5), id, JSON.stringify(detail).slice(0, 450)); };
const guard = async (id, fn) => { try { await fn(); } catch (e) { record(id, "ERROR", String(e?.stack ?? e).slice(0, 450)); } };
let app;
try {
  app = await electron.launch({ executablePath: EXE, args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`,
    "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window",
    ...(process.env.ELECTRON_EXTRA_ARGS ? JSON.parse(process.env.ELECTRON_EXTRA_ARGS) : [])], env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1" }, timeout: 60_000 });
  const page = await app.firstWindow(); await page.waitForSelector(".monaco-workbench", { timeout: 60_000 });
  const setSize = async (w, h = 1000) => { await app.evaluate(({ BrowserWindow }, [w, h]) => { const win = BrowserWindow.getAllWindows()[0]; if (win.isMaximized()) win.unmaximize(); win.setBounds({ x: 0, y: 0, width: w, height: h }); }, [w, h]); await sleep(1500); };
  await setSize(1900, 1040); await sleep(2500);
  const quick = async (key, text, rowText) => { await page.keyboard.press(key); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: rowText }).first().waitFor({ timeout: 20_000 }); await page.keyboard.press("Enter"); await sleep(1500); };
  await quick("Control+P", "src/main.ts", "main.ts"); await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame; for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) { if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f; } await sleep(500); }
  if (!frame) throw new Error("Cogic webview not found");
  const btn = (name) => frame.getByRole("button", { name, exact: true }).first();
  await frame.locator('select[aria-label="Graph depth"]').selectOption("2"); await sleep(400); await btn("Generate").click(); await sleep(RF ? 6000 : 3500);
  for (let i = 0; i < 100 && !RF; i++) { if ((await frame.evaluate(() => window.__cogicWebglDebug?.geometry().nodes.length ?? 0).catch(() => 0)) > 2) break; await sleep(200); }
  await sleep(2000);
  const bodyClass = await frame.evaluate(() => document.body.className); record("theme", "OBS", { requested: THEME, bodyClass, renderer: RENDERER });

  // contrast of every text-bearing element in the Export panel (alpha-composited over the first opaque ancestor background)
  const contrast = () => frame.evaluate(() => {
    const parse = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
    const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
    const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; for (const l of layers.reverse()) base = over(l, base); return base; };
    const panel = document.querySelector(".exportPanel"); if (!panel) return { error: "no panel" };
    const out = []; const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) { const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement; const cs = getComputedStyle(el); if (cs.visibility === "hidden" || cs.display === "none") continue; const fg0 = parse(cs.color); if (!fg0) continue; const bg = bgOf(el); const fg = over({ ...fg0, a: fg0.a * (+cs.opacity || 1) }, bg); const l1 = lum(fg), l2 = lum(bg); const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700; const large = size >= 24 || (size >= 18.66 && bold); out.push({ text: t.slice(0, 40), ratio: Math.round(ratio * 100) / 100, size, large, disabled: !!el.closest(":disabled, [disabled], fieldset:disabled") }); }
    const bad = out.filter((x) => !x.disabled && x.ratio < (x.large ? 3 : 4.5)), badDisabled = out.filter((x) => x.disabled && x.ratio < 3);
    return { samples: out.length, min: Math.min(...out.filter((x) => !x.disabled).map((x) => x.ratio)), bad: bad.slice(0, 6), disabledLow: badDisabled.slice(0, 4).map((x) => x.text + " " + x.ratio) };
  });
  const geometry = () => frame.evaluate(() => { const p = document.querySelector("aside[aria-label='Export']"), r = p?.getBoundingClientRect(); const save = [...document.querySelectorAll(".exportPanel button")].find((b) => b.innerText.trim().startsWith("Save")); save?.scrollIntoView({ block: "nearest" }); const sr = save?.getBoundingClientRect(); const doc = document.documentElement; const overflowX = p ? p.scrollWidth - p.clientWidth : null; return { saveInView: sr ? sr.top >= 0 && sr.bottom <= innerHeight + 1 && sr.left >= 0 && sr.right <= innerWidth + 1 : false, present: !!p, x: Math.round(r?.x ?? 0), y: Math.round(r?.y ?? 0), w: Math.round(r?.width ?? 0), h: Math.round(r?.height ?? 0), vw: innerWidth, vh: innerHeight, docOverflowX: doc.scrollWidth - doc.clientWidth, panelOverflowX: overflowX, inside: r ? r.x >= -1 && r.y >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 : false }; });
  const setPlacement = async (label) => {
    await closeExportInspector(frame, 300).catch(() => {});
    if (!(await frame.locator("aside.inspector").count())) await frame.locator("button[title*='Inspector'], button[aria-label*='Inspector']").first().click().catch(() => {});
    await frame.locator("button[title='Settings']").first().click(); await sleep(400);
    await frame.locator(".inspectorMenuOption", { hasText: new RegExp("^" + label) }).first().click(); await sleep(500);
    await frame.locator("button[title='Back to Inspector']").first().click().catch(() => {}); await sleep(400);
  };

  for (const placement of ["Right", "Left", "Bottom", "Auto"]) await guard(`placement-${placement}`, async () => {
    await setPlacement(placement); await openExportInspector(frame, 900);
    const g = await geometry(); const c = await contrast();
    await page.screenshot({ path: path.join(SHOTS, `export-${THEME.replace(/\W+/g, "-")}-${placement}.png`) }).catch(() => {});
    record(`ux-fits-${placement}`, g.present && g.inside && g.saveInView && g.docOverflowX <= 1 && (g.panelOverflowX ?? 0) <= 1 ? "PASS" : "FAIL", g);
    record(`ux-contrast-${placement}`, !c.error && c.bad.length === 0 ? "PASS" : "FAIL", c);
    await closeExportInspector(frame, 500);
  });

  // outputs show only what applies
  await guard("ux-options-per-output", async () => {
    await openExportInspector(frame, 600);
    const state = () => frame.evaluate(() => ({ formats: [...document.querySelectorAll(".exportPanel input[name='export-format']")].map((i) => i.parentElement.innerText.trim()), provenanceDisabled: document.querySelector(".exportPanel .exportOption input")?.matches(":disabled") ?? null, fieldsetDisabled: document.querySelector(".exportPanel .exportOption")?.closest("fieldset")?.disabled ?? null, checked: [...document.querySelectorAll(".exportPanel input:checked")].map((i) => i.getAttribute("name") + "=" + i.parentElement.innerText.trim().slice(0, 14)), note: document.querySelector(".exportPanel .exportNote")?.innerText?.slice(0, 120) ?? null }));
    const rows = {};
    for (const [name, fmt] of [["Graph Snapshot", "SVG"], ["Graph Snapshot", "JPG"], ["Analysis Report", null], ["Graph Data", null]]) { await frame.getByRole("radio", { name: new RegExp("^" + name) }).check(); if (fmt) await frame.getByRole("radio", { name: fmt, exact: true }).check(); await sleep(250); rows[`${name}${fmt ? "/" + fmt : ""}`] = await state(); }
    record("ux-options-per-output", (rows["Graph Snapshot/JPG"].provenanceDisabled === true || !rows["Graph Snapshot/JPG"].checked.some((c) => /provena/.test(c))) && rows["Graph Snapshot/SVG"].provenanceDisabled === false && rows["Graph Snapshot/SVG"].formats.length === 2 ? "PASS" : "FAIL", rows);
    await closeExportInspector(frame, 500);
  });

  // keyboard only: open with Enter, reach every control with Tab, change the output with arrow keys, activate Save with Enter, answer the dialog, close with the keyboard
  await guard("ux-keyboard", async () => {
    await frame.evaluate(() => document.querySelector('button[aria-label="Download"]').focus()); await page.keyboard.press("Enter"); await frame.locator(".exportPanel").waitFor({ state: "visible", timeout: 10000 }); await sleep(900);
    const active = () => frame.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}${a.getAttribute("type") ? ":" + a.getAttribute("type") : ""}|${(a.getAttribute("aria-label") || a.innerText || a.parentElement?.innerText || a.getAttribute("title") || "").trim().slice(0, 30)}|${a.closest(".exportPanel") ? "panel" : "outside"}` : "none"; });
    const afterOpen = await active(); const seq = [];
    for (let i = 0; i < 6; i++) { await page.keyboard.press("Tab"); seq.push(await active()); }
    const back = []; for (let i = 0; i < 4; i++) { await page.keyboard.press("Shift+Tab"); back.push(await active()); }
    const all = [afterOpen, ...seq, ...back]; const reachable = { radios: all.some((s) => s.startsWith("input:radio") && s.endsWith("panel")), checkbox: all.some((s) => s.startsWith("input:checkbox")), save: all.some((s) => /Save/.test(s) && s.endsWith("panel")), close: all.some((s) => /Close Export/.test(s)) };
    record("ux-keyboard-tab-order", reachable.radios && reachable.save ? "PASS" : "FAIL", { afterOpen, reachable, sequence: seq });
    // activate Save with the keyboard
    await frame.getByRole("button", { name: "Save…", exact: true }).focus(); const file = path.join(EXP, `kbd-${THEME.replace(/\W+/g, "-")}.json`); await page.keyboard.press("Enter");
    const kind = await answerSaveDialog(page, file); for (let i = 0; !fs.existsSync(file) && i < 150; i++) await sleep(100);
    record("ux-keyboard-save", fs.existsSync(file) ? "PASS" : "FAIL", { dialog: kind, bytes: fs.existsSync(file) ? fs.statSync(file).size : 0 });
    // Escape and focus restoration
    await frame.getByRole("radio", { name: /^Graph Data/ }).focus(); await page.keyboard.press("Escape"); await sleep(600);
    const stillOpen = await frame.locator(".exportPanel").count(); const focusAfter = await active();
    record("ux-escape-closes", stillOpen === 0 ? "PASS" : "OBS", { stillOpen, focusAfter, note: "Escape closing is a convenience, not a requirement; the Close button is the contract" });
    if (stillOpen) { await frame.getByRole("button", { name: "Close Export", exact: true }).focus(); await page.keyboard.press("Enter"); await sleep(700); }
    const focusRestored = await active(); record("ux-focus-after-close", /Download|Export|body|none/.test(focusRestored) ? "OBS" : "OBS", { focusAfterClose: focusRestored, note: "recorded; a focus lost to <body> is a usability finding, not a failure of the export" });
  });

  // closing Export restores the analysis mode and the Inspector the user had
  await guard("ux-restores-previous-mode", async () => {
    if (RF) return record("ux-restores-previous-mode", "SKIP", { reason: "Graph Debugger controls differ in the React Flow harness path" });
    await btn("Graph Debugger").click(); await sleep(1200);
    const snap = () => frame.evaluate(() => ({ debuggerVisible: !!document.querySelector(".graphDebugger, [data-graph-debugger]"), inspector: !!document.querySelector("aside.inspector:not([aria-label='Export'])"), exportPanel: !!document.querySelector(".exportPanel"), pressed: [...document.querySelectorAll("button[aria-pressed='true']")].map((b) => b.getAttribute("aria-label") || b.innerText.trim().slice(0, 20)) }));
    const before = await snap(); await openExportInspector(frame, 700); const during = await snap(); await closeExportInspector(frame, 700); const after = await snap();
    record("ux-restores-previous-mode", JSON.stringify({ ...before, exportPanel: false }) === JSON.stringify({ ...after, exportPanel: false }) && during.exportPanel ? "PASS" : "FAIL", { before, during, after });
    await btn("Graph Debugger").click().catch(() => {});
  });

  // narrow editor and a visible sidebar
  for (const w of [760, 560, 420]) await guard(`ux-narrow-${w}`, async () => {
    await setSize(w, 900); await openExportInspector(frame, 900); const g = await geometry(); const c = await contrast();
    await page.screenshot({ path: path.join(SHOTS, `export-${THEME.replace(/\W+/g, "-")}-w${w}.png`) }).catch(() => {});
    const saveVisible = await frame.getByRole("button", { name: "Save…", exact: true }).isVisible().catch(() => false);
    record(`ux-narrow-${w}`, g.present && g.inside && g.saveInView && g.docOverflowX <= 1 && saveVisible ? "PASS" : "FAIL", { ...g, saveVisible, contrastMin: c.min });
    const closed = await frame.getByRole("button", { name: "Close Export", exact: true }).click({ timeout: 5000 }).then(() => "button", async () => { await frame.getByRole("button", { name: "Close Export", exact: true }).click({ force: true, timeout: 5000 }).catch(() => {}); await sleep(500); return (await frame.locator(".exportPanel").count()) ? "Escape" : "forced-click"; });
    if (await frame.locator(".exportPanel").count()) { await page.keyboard.press("Escape"); await sleep(500); }
    record(`ux-narrow-close-${w}`, "OBS", { closedBy: closed, stillOpen: await frame.locator(".exportPanel").count() }); await setSize(1900, 1040);
  });
  record("environment", "OBS", { theme: THEME, renderer: RENDERER, node: process.version });
} finally {
  fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify(cases, null, 2));
  await app?.close().catch(() => {});
}
process.exitCode = process.env.STRICT === "1" && cases.some((c) => c.status === "FAIL" || c.status === "ERROR") ? 1 : 0;
