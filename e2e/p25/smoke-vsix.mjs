// P25 release-candidate smoke on the INSTALLED VSIX: Generate, Graph Debugger entry (Static), Architecture Health, Export Inspector,
// Analysis Report saved through the real save dialog. Usage: node smoke-vsix.mjs <new-output-dir> <extensions-dir-with-the-vsix-installed>
// Env: VSCODE_EXE, PLAYWRIGHT_CORE, COGIC_E2E_MIN_FREE_MIB. Install first: code --install-extension <vsix> --extensions-dir=<dir> --user-data-dir=<dir2>.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { exportWith, closeExportInspector, answerSaveDialog } from "../lib/exportInspector.mjs";
const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.resolve(process.argv[2]); const EXT = path.resolve(process.argv[3]);
const EXE = process.env.VSCODE_EXE; if (!EXE) throw new Error("Set VSCODE_EXE");
if (os.freemem() / 1048576 < Number(process.env.COGIC_E2E_MIN_FREE_MIB ?? 900)) throw new Error("preflight: not enough free memory");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ws = path.join(OUT, "workspace"), ud = path.join(OUT, "user-data");
if (fs.existsSync(ud)) throw new Error("Use a new output folder");
fs.mkdirSync(path.join(ud, "User"), { recursive: true });
fs.cpSync(path.join(REPO, "e2e", "aggregate-inspector", "fixture"), ws, { recursive: true });
fs.writeFileSync(path.join(ud, "User", "settings.json"), JSON.stringify({ "files.simpleDialog.enable": true, "git.enabled": false, "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "chat.disableAIFeatures": true }));
const cases = []; const rec = (id, ok, detail) => { cases.push({ id, status: ok ? "PASS" : "FAIL", detail }); console.log(ok ? "PASS" : "FAIL", id, JSON.stringify(detail ?? {})); };
const csp = [];
const app = await electron.launch({ executablePath: EXE, args: [ws, `--user-data-dir=${ud}`, `--extensions-dir=${EXT}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window"], env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1" }, timeout: 60000 });
try {
  const page = await app.firstWindow(); await page.waitForSelector(".monaco-workbench", { timeout: 60000 });
  page.on("console", (m) => { const x = m.text(); if (/Content[- ]Security[- ]Policy|Refused to (load|execute|connect|apply|create)/i.test(x)) csp.push(x.slice(0, 200)); });
  await sleep(3000);
  const quick = async (key, text, row) => { await page.keyboard.press(key); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: row }).first().waitFor({ timeout: 20000 }); await sleep(300); await page.keyboard.press("Enter"); await sleep(1200); };
  await quick("Control+P", "main.ts", "main.ts");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame; for (let i = 0; i < 80 && !frame; i++) { for (const f of page.frames()) if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f; await sleep(500); }
  rec("S-activation-webview", Boolean(frame));
  const btn = (name) => frame.getByRole("button", { name, exact: true }).first();
  await frame.locator('select[aria-label="Graph depth"]').selectOption("2"); await sleep(400);
  await btn("Generate").click(); await sleep(6000);
  const nodes = await frame.locator("canvas").count();
  rec("S-generate", nodes > 0, { canvases: nodes });
  await frame.locator('button[aria-label="Graph Debugger"]').click(); await sleep(1500);
  const gd = await frame.locator('button[aria-label="Graph Debugger"]').getAttribute("aria-pressed");
  const tabs = (await frame.locator(".inspector").innerText().catch(() => "")).replace(/\s+/g, " ");
  rec("S-graph-debugger-entry", gd === "true" && /Static/.test(tabs) && /Runtime/.test(tabs) && /Compare/.test(tabs), { pressed: gd, hasTabs: /Static/.test(tabs) });
  await frame.locator('button[aria-label="Graph Debugger"]').click(); await sleep(800);
  await frame.locator('button[aria-label="Architecture Health"]').click(); await sleep(2000);
  const arch = await frame.locator(".architectureControls").count();
  rec("S-architecture-health", arch > 0, { controls: arch });
  await frame.locator('button[aria-label="Architecture Health"]').click(); await sleep(800);
  const file = path.join(OUT, "report.html");
  await exportWith(frame, "Analysis report");
  const how = await answerSaveDialog(page, file, 60000); await sleep(1500);
  const html = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  rec("S-export-report", html.length > 1000 && /Content-Security-Policy/.test(html) && /<svg/.test(html), { bytes: html.length, dialog: how });
  const BS = String.fromCharCode(92), wsFwd = ws.split(BS).join("/");
  rec("S-report-privacy", !/[A-Za-z]:[\/](Users|tmp)|\/home\/|AppData/.test(html) && !html.includes(wsFwd) && !html.includes(ws) && !html.includes("C:" + BS) && !html.includes("c:" + BS), {});
  await closeExportInspector(frame);
  rec("S-csp-no-violations", csp.length === 0, { count: csp.length, first: csp[0] });
} finally { await app.close().catch(() => {}); fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify({ cases }, null, 1)); }
process.exitCode = cases.some((c) => c.status === "FAIL") ? 1 : 0;
