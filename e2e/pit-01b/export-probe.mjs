// PIT-01B export probe (writes files through the real save dialog): the real product (VS Code + extension host + webview) on a small fixture. Usage: node product.mjs <new-output-dir>
// Env: VSCODE_EXE, PLAYWRIGHT_CORE, RENDERER=webgl|reactflow
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.resolve(process.argv[2]);
const RENDERER = process.env.RENDERER ?? "webgl", RF = RENDERER === "reactflow";
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace");
if (fs.existsSync(userData)) throw new Error("Use a new output folder");
fs.mkdirSync(path.join(userData, "User"), { recursive: true });
fs.cpSync(path.join(REPO, "e2e", "prn-01a", "fixture"), workspace, { recursive: true });
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "files.simpleDialog.enable": true, "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
  "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden", "cogic.experimental.renderer": RENDERER,
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [], pageErrors = [], cspMessages = [];
const record = (id, pass, detail) => { checks.push({ id, status: pass ? "PASS" : "FAIL", detail }); console.log(pass ? "PASS" : "FAIL", id, JSON.stringify(detail).slice(0, 300)); };
let app;
try {
  app = await electron.launch({ executablePath: process.env.VSCODE_EXE, args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`,
    `--extensions-dir=${path.join(OUT, "extensions")}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window"],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1" }, timeout: 60000 });
  const page = await app.firstWindow(); await page.waitForSelector(".monaco-workbench", { timeout: 60000 });
  page.on("console", (m) => { const x = m.text(); if (/Content[- ]Security[- ]Policy|Refused to /i.test(x)) cspMessages.push(x.slice(0, 200)); });
  page.on("pageerror", (e) => pageErrors.push(String(e).slice(0, 200)));
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 0, y: 0, width: 1700, height: 1000 }); });
  await sleep(3000);
  const quick = async (key, text, row) => { await page.keyboard.press(key); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: row }).first().waitFor({ timeout: 20000 }); await page.keyboard.press("Enter"); await sleep(1500); };
  const findFrame = async () => { for (let i = 0; i < 60; i++) { for (const f of page.frames()) { if (f.url().startsWith("vscode-webview://") && !f.isDetached() && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) return f; } await sleep(500); } return null; };
  const nodeCount = (frame) => frame.evaluate(() => window.__cogicWebglDebug?.geometry().nodes.length ?? document.querySelectorAll(".react-flow__node").length);
  const generate = async (frame) => { await frame.locator('select[aria-label="Graph depth"]').selectOption("2"); await sleep(400); await frame.getByRole("button", { name: "Generate", exact: true }).first().click(); for (let i = 0; i < 100 && (await nodeCount(frame)) < 3; i++) await sleep(200); await sleep(2000); };
  await quick("Control+P", "navigator.ts", "navigator.ts");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame = await findFrame(); record("panel-opens", !!frame, {});
  await generate(frame);
  const info = await frame.evaluate(() => ({ webgl: !!document.querySelector('.cgWebgl[data-renderer="webgl"] canvas'), rf: !!document.querySelector(".react-flow.cgCompat"), snapshot: window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.()?.renderer ?? null }));
  const count = await nodeCount(frame);
  record("generate-graph", count >= 3, { nodes: count });
  record("renderer-is-" + RENDERER, RF ? info.rf && !info.webgl : info.webgl && !info.rf, info);
  // Export probe: each output in turn; record what the product shows and whether a file is written.
  const { exportWith, answerSaveDialog, openExportInspector } = await import("../lib/exportInspector.mjs");
  const logs_ = []; page.on("console", (m) => { if (m.type() === "error" || /export/i.test(m.text())) logs_.push(m.text().slice(0, 300)); });
  await openExportInspector(frame);
  for (const [label, ext] of [["SVG snapshot", "svg"], ["JPG snapshot", "jpg"], ["Analysis report", "html"], ["JSON export", "json"], ["SVG snapshot", "2.svg"]]) {
    const file = path.join(OUT, "probe." + ext); const t = Date.now();
    await exportWith(frame, label);
    const kind = await answerSaveDialog(page, file, 40000);
    for (let i = 0; !fs.existsSync(file) && i < 100; i++) await sleep(100);
    const text = await frame.locator(".exportPanel").innerText().catch(() => "");
    record("export-" + ext, fs.existsSync(file), { kind, ms: Date.now() - t, bytes: fs.existsSync(file) ? fs.statSync(file).size : 0, panel: fs.existsSync(file) ? undefined : text.slice(-250), console: logs_.splice(0).slice(0, 4) });
  }
  await sleep(2000);
} catch (e) { record("harness", false, String(e?.stack ?? e).slice(0, 600)); }
finally { await app?.close().catch(() => {}); }
const logs = fs.readdirSync(path.join(userData, "logs"), { recursive: true }).filter((f) => /exthost\.log$/.test(String(f)));
const lines = logs.flatMap((f) => fs.readFileSync(path.join(userData, "logs", String(f)), "utf8").split(/\r?\n/));
const bad = lines.filter((l) => /disposed|\[error\].*cogic/i.test(l)).map((l) => l.slice(0, 240));
record("exthost-log-no-disposed-or-cogic-error", logs.length > 0 && bad.length === 0, { logs: logs.length, lines: lines.length, bad: bad.slice(0, 5) });
record("no-webview-page-or-csp-errors", !pageErrors.length && !cspMessages.length, { pageErrors: pageErrors.slice(0, 3), csp: cspMessages.slice(0, 3) });
fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify({ renderer: RENDERER, checks }, null, 1));
process.exit(checks.every((c) => c.status === "PASS") ? 0 : 1);
