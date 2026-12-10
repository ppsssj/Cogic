// P24-B9 real-application export checks (VS Code + Cogic webview). Writes result.json and real output files to <out>/exports.
// Env: VSCODE_EXE, PLAYWRIGHT_CORE; optional RENDERER (webgl|reactflow), COGIC_E2E_MIN_FREE_MIB, STRICT=1. Usage: node run.mjs <new-output-dir>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { exportWith, openExportInspector, closeExportInspector, answerSaveDialog, cancelSaveDialog } from "../lib/exportInspector.mjs";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
const FIXTURE = path.join(REPO, "e2e", "aggregate-inspector", "fixture");
const OUT = path.resolve(process.argv[2] ?? fs.mkdtempSync(path.join(os.tmpdir(), "cogic-p24b-")));
const EXE = process.env.VSCODE_EXE; if (!EXE) throw new Error("Set VSCODE_EXE");
const MIN_FREE = Number(process.env.COGIC_E2E_MIN_FREE_MIB ?? 2200);
if (os.freemem() / 1048576 < MIN_FREE) throw new Error(`preflight: less than ${MIN_FREE} MiB free`);
const RENDERER = process.env.RENDERER ?? "webgl", RF = RENDERER === "reactflow";
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace"), EXP = path.join(OUT, "exports");
if (fs.existsSync(userData) || fs.existsSync(workspace)) throw new Error("Use a new output folder");
fs.mkdirSync(path.join(userData, "User"), { recursive: true }); fs.mkdirSync(EXP, { recursive: true });
fs.cpSync(FIXTURE, workspace, { recursive: true });
// A hostile file name (valid on Linux) so the real output path is exercised with markup in names.
const HOSTILE_NAME = "evil<img src=x onerror=window.__pwned=1>&'q.ts";
let hostile = false;
try {
  fs.writeFileSync(path.join(workspace, "src", HOSTILE_NAME), "export function hostileFn(a: number): number { return a + 1; }\n");
  // main.ts imports and calls it, so the hostile file name reaches the graph, the picture, the report and the JSON.
  const mainPath = path.join(workspace, "src", "main.ts");
  fs.writeFileSync(mainPath, `import { hostileFn } from "./${HOSTILE_NAME.replace(/\.ts$/, "")}";\n` + fs.readFileSync(mainPath, "utf8") + "\nhostileFn(1);\n");
  hostile = true;
} catch { /* not allowed on this OS */ }
// A real Git repository with a credential-bearing remote: provenance must work and the credentials must never reach a file.
let git = "none";
try {
  const g = (...a) => execFileSync("git", a, { cwd: workspace, stdio: "pipe" });
  g("init", "-q"); g("config", "user.email", "t@example.invalid"); g("config", "user.name", "t"); g("add", "-A"); g("commit", "-q", "-m", "init");
  g("remote", "add", "origin", "https://someuser:SECRETTOKEN123@github.com/example/sample.git"); git = "repo+remote";
} catch { git = "unavailable"; }
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false,
  "window.restoreWindows": "none", "git.enabled": git === "repo+remote", "git.autofetch": false, "chat.disableAIFeatures": true, "files.simpleDialog.enable": true,
  "workbench.secondarySideBar.defaultVisibility": "hidden", "cogic.experimental.renderer": RENDERER,
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cases = [];
const record = (id, status, detail) => { cases.push({ id, status, detail }); console.log(status.padEnd(5), id, JSON.stringify(detail).slice(0, 400)); };
const guard = async (id, fn) => { try { await fn(); } catch (e) { record(id, "ERROR", String(e).slice(0, 400)); } };
const LEAK = new RegExp(`(?<![A-Za-z0-9])[A-Za-z]:[\\\\/]|\\/home\\/|\\/Users\\/|\\/tmp\\/|runner|SECRETTOKEN|someuser|${OUT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
let app;
try {
  app = await electron.launch({ executablePath: EXE, args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`,
    "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window",
    ...(process.env.ELECTRON_EXTRA_ARGS ? JSON.parse(process.env.ELECTRON_EXTRA_ARGS) : [])], env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1" }, timeout: 60_000 });
  const page = await app.firstWindow(); await page.waitForSelector(".monaco-workbench", { timeout: 60_000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 0, y: 0, width: 1900, height: 1040 }); });
  await sleep(3000);
  const quick = async (key, text, rowText) => { await page.keyboard.press(key); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: rowText }).first().waitFor({ timeout: 20_000 }); await sleep(400); await page.keyboard.press("Enter"); await sleep(1200); };
  await quick("Control+P", "src/main.ts", "main.ts"); await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame; for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) { if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f; } await sleep(500); }
  if (!frame) throw new Error("Cogic webview not found");
  const btn = (name) => frame.getByRole("button", { name, exact: true }).first();
  const view = async (v) => { const l = frame.locator(`.viewOption[data-view="${v}"]`); if (RF && await l.isDisabled().catch(() => true)) return; await l.click(); };
  await frame.locator('select[aria-label="Graph depth"]').selectOption("2"); await sleep(500); // depth 2: enough symbols for Focus and Static paths
  await btn("Generate").click(); await sleep(RF ? 6000 : 3500);
  for (let i = 0; i < 100 && !RF; i++) { if ((await frame.evaluate(() => window.__cogicWebglDebug?.geometry().nodes.length ?? 0).catch(() => 0)) > 2) break; await sleep(200); }
  await sleep(2500);
  // canvas state that an export must not change
  const stateOf = () => frame.evaluate(() => {
    const d = window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.() ?? {};
    const g = window.__cogicWebglDebug?.geometry?.();
    const rf = document.querySelector(".react-flow__viewport")?.style.transform ?? null;
    return { level: d.semanticZoom?.applied ?? null, viewport: g ? [g.viewport.x, g.viewport.y, g.viewport.zoom].map((n) => Math.round(n * 1000) / 1000) : rf, nodes: g ? g.nodes.length : document.querySelectorAll(".react-flow__node").length, selected: d.selectedNodeId ?? null, graphDebugger: d.graphDebugger ? { n: d.graphDebugger.nodeIds?.length, e: d.graphDebugger.edgeIds?.length } : null };
  });
  const EXTS = { "SVG snapshot": "svg", "JPG snapshot": "jpg", "Analysis report": "html", "JSON export": "json" };
  const doExport = async (tag, label) => {
    const file = path.join(EXP, `${tag}.${EXTS[label]}`);
    const before = await stateOf();
    const t0 = Date.now(); await exportWith(frame, label);
    const dialogKind = await answerSaveDialog(page, file);
    for (let i = 0; !fs.existsSync(file) && i < 100; i++) await sleep(100);
    const ms = Date.now() - t0; await sleep(700);
    const after = await stateOf();

    const errText = fs.existsSync(file) ? null : await frame.locator(".exportError, .exportStatus").allInnerTexts().catch(() => null);
    const ok = fs.existsSync(file), buf = ok ? fs.readFileSync(file) : Buffer.alloc(0);
    const text = EXTS[label] === "jpg" ? "" : buf.toString("utf8");
    const unchanged = JSON.stringify(before) === JSON.stringify(after);
    const leak = LEAK.test(text);
    const jpgOk = EXTS[label] !== "jpg" || (buf.length > 1000 && buf[0] === 0xff && buf[1] === 0xd8);
    record(`${tag}: ${label}`, ok && unchanged && !leak && jpgOk ? "PASS" : "FAIL", { dialogKind, ...(errText ? { errText } : {}), bytes: buf.length, ms, unchanged, leak, before, after, ...(leak ? { leakSample: text.match(LEAK)?.[0] } : {}) });
    return { file, text, ok };
  };
  const SHOTS = path.join(OUT, "shots"); fs.mkdirSync(SHOTS, { recursive: true });
  const shot = async (name) => { await page.screenshot({ path: path.join(SHOTS, name + ".png") }).catch(() => {}); };
  const all = async (tag) => { await shot("export-inspector-" + tag); const r = {}; for (const l of Object.keys(EXTS)) r[l] = await doExport(tag, l); return r; };
  await openExportInspector(frame);

  // ---- Graph Explorer at each Semantic Zoom level
  for (const level of ["folder", "file", "symbol"]) await guard(`explorer-${level}`, async () => { await view(level); await sleep(1800); await btn("Fit Graph").click(); await sleep(1500); await all(`explorer-${level}`); });
  // ---- Focus / Multi-Focus on the canvas (WebGL debug geometry gives node positions)
  if (!RF) await guard("focus", async () => {
    await closeExportInspector(frame); await view("symbol"); await sleep(1500); await btn("Fit Graph").click(); await sleep(1500);
    const g = await frame.evaluate(() => window.__cogicWebglDebug.geometry()); const code = g.nodes.filter((n) => n.kind === "code");
    const off = await page.locator("iframe").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; }).sort((a, b) => b.w - a.w)[0]);
    const click = async (n, mod) => { if (mod) await page.keyboard.down("Shift"); await page.mouse.click(off.x + n.rect.x + n.rect.w / 2, off.y + n.rect.y + Math.min(n.rect.h / 2, 30)); if (mod) await page.keyboard.up("Shift"); await sleep(600); };
    await click(code[0]); await openExportInspector(frame); await all("focus-single");
    await closeExportInspector(frame); await click(code[1], true); await openExportInspector(frame); await all("focus-multi");
  });
  // ---- Static Graph Debugger
  if (!RF) await guard("static", async () => {
    await closeExportInspector(frame); await btn("Graph Debugger").click(); await sleep(1200); await btn("Fit Graph").click().catch(() => {}); await sleep(1500);
    const g = await frame.evaluate(() => window.__cogicWebglDebug.geometry()); const code = g.nodes.filter((n) => n.kind === "code");
    const off = await page.locator("iframe").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; }).sort((a, b) => b.w - a.w)[0]);
    const click = async (n) => { await page.mouse.click(off.x + n.rect.x + n.rect.w / 2, off.y + n.rect.y + Math.min(n.rect.h / 2, 30)); await sleep(500); };
    await btn("Pick Start").click(); await sleep(300); await click(code[0]); await btn("Pick End").click(); await sleep(300); await click(code[code.length - 1]); await sleep(1500);
    await openExportInspector(frame); await all("static");
    await closeExportInspector(frame); await btn("Graph Debugger").click(); await sleep(800);
  });
  // ---- Architecture Health
  await guard("architecture", async () => { await closeExportInspector(frame); await btn("Architecture Health").click(); await sleep(2500); await openExportInspector(frame); await all("architecture"); await closeExportInspector(frame); await btn("Architecture Health").click(); await sleep(800); });
  // ---- narrow editor: the Inspector overlay must stay usable
  await guard("narrow-layout", async () => {
    await openExportInspector(frame);
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 760, height: 900 }); }); await sleep(1800);
    await shot("export-inspector-narrow");
    const m = await frame.evaluate(() => { const p = document.querySelector(".exportPanel"), r = p?.getBoundingClientRect(); return { present: !!p, w: Math.round(r?.width ?? 0), scrollW: document.documentElement.scrollWidth, vw: innerWidth, clipped: [...document.querySelectorAll(".exportPanel button, .exportPanel label")].filter((e) => e.scrollWidth > e.clientWidth + 1).length }; });
    record("narrow-layout", m.present && m.scrollW <= m.vw + 1 && m.clipped === 0 && m.w <= m.vw + 1 ? "PASS" : "FAIL", m);
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1900, height: 1040 }); }); await sleep(1500);
  });
  // ---- save dialog cancelled / panel closed: nothing is written, no error is shown, the panel is usable again
  await guard("cancel-dialog", async () => {
    await openExportInspector(frame);
    const f = path.join(EXP, "cancelled.svg");
    await exportWith(frame, "SVG snapshot"); const cancelled = await cancelSaveDialog(page); await sleep(3000);
    const err = await frame.locator(".exportError").count();
    const busy = await frame.getByRole("button", { name: "Working…" }).count();
    record("cancel-dialog", !fs.existsSync(f) && err === 0 && busy === 0 ? "PASS" : "FAIL", { dialogShownAndCancelled: cancelled, error: err, busy, fileExists: fs.existsSync(f), filesInExports: fs.readdirSync(EXP).filter((n) => n.startsWith("cancelled")).length });
    const r = await doExport("after-cancel", "SVG snapshot"); void r;
  });
  record("environment", "OBS", { renderer: RENDERER, git, hostileFile: hostile });
} finally {
  fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify(cases, null, 2));
  await app?.close().catch(() => {});
}
process.exitCode = process.env.STRICT === "1" && cases.some((c) => c.status === "FAIL" || c.status === "ERROR") ? 1 : 0;
