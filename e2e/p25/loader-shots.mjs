// P25 addendum: the unified CogicLoader in the real VS Code window (source tree). Usage: node loader-shots.mjs <new-output-dir>
// Env: VSCODE_EXE, PLAYWRIGHT_CORE. THEME=<colour theme>, REDUCE=1 forces prefers-reduced-motion.
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
import { exportWith, closeExportInspector } from "../lib/exportInspector.mjs";
const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.resolve(process.argv[2]); const ws = path.join(OUT, "workspace"), ud = path.join(OUT, "ud");
fs.mkdirSync(path.join(ud, "User"), { recursive: true }); fs.cpSync(path.join(REPO, "e2e", "aggregate-inspector", "fixture"), ws, { recursive: true });
fs.writeFileSync(path.join(ud, "User", "settings.json"), JSON.stringify({ "files.simpleDialog.enable": true, "git.enabled": false, "workbench.startupEditor": "none", "chat.disableAIFeatures": true, ...(process.env.THEME ? { "workbench.colorTheme": process.env.THEME } : {}) }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const res = {};
const app = await electron.launch({ executablePath: process.env.VSCODE_EXE, args: [ws, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${ud}`, `--extensions-dir=${path.join(OUT, "ext")}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--new-window"], env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1" }, timeout: 60000 });
try {
  const page = await app.firstWindow(); await page.waitForSelector(".monaco-workbench", { timeout: 60000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setBounds({ x: 0, y: 0, width: 1600, height: 900 }); }); await sleep(3000);
  if (process.env.REDUCE) await page.emulateMedia({ reducedMotion: "reduce" });
  const quick = async (key, text, row) => { await page.keyboard.press(key); const i = page.locator(".quick-input-widget input.input"); await i.waitFor({ state: "visible" }); await i.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: row }).first().waitFor({ timeout: 20000 }); await sleep(300); await page.keyboard.press("Enter"); await sleep(1200); };
  await quick("Control+P", "main.ts", "main.ts"); await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame; for (let i = 0; i < 80 && !frame; i++) { for (const f of page.frames()) if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f; await sleep(500); }
  const tag = (process.env.THEME ? process.env.THEME.replace(/\W+/g, "-") : "dark") + (process.env.REDUCE ? "-reduced" : "");
  res.brandStatic = await frame.evaluate(() => { const b = document.querySelector(".brand"); const s = getComputedStyle(b).backgroundImage; return { image: s.slice(-40), analyzingAttr: b.getAttribute("data-analyzing") }; });
  // canvas loading: poll for the loading overlay while Generate runs
  await frame.locator('select[aria-label="Graph depth"]').selectOption("3");
  await frame.getByRole("button", { name: "Generate", exact: true }).first().click();
  for (let i = 0; i < 400; i++) { if (await frame.locator(".canvasLoading .cogicLoader").count()) { res.canvasLoader = await frame.evaluate(() => { const e = document.querySelector(".canvasLoading .cogicLoader"); const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, ariaHidden: e.getAttribute("aria-hidden"), spinClass: !!document.querySelector(".canvasLoading .spin"), text: document.querySelector(".canvasLoadingTitle")?.textContent }; }); await frame.locator(".canvasLoading").first().screenshot({ path: path.join(OUT, `canvas-loader-${tag}.png`) }).catch(() => {}); break; } await sleep(15); }
  await sleep(6000);
  // export busy button: the save dialog is open while the export is "busy"
  await exportWith(frame, "Analysis report"); await sleep(1500);
  const dl = frame.locator('button[aria-label="Download"]');
  res.exportLoader = await frame.evaluate(() => { const b = document.querySelector('button[aria-label="Download"]'); const e = b.querySelector(".cogicLoader"); const r = e?.getBoundingClientRect(); return { present: !!e, w: r?.width, ariaDisabled: b.getAttribute("aria-disabled"), title: b.title, ariaLabel: b.getAttribute("aria-label"), spin: !!b.querySelector(".spin") }; });
  await dl.screenshot({ path: path.join(OUT, `export-button-loader-${tag}.png`) }).catch(() => {});
  await page.screenshot({ path: path.join(OUT, `window-export-busy-${tag}.png`) });
  await page.keyboard.press("Escape"); await sleep(1500); await closeExportInspector(frame).catch(() => {});
  res.reducedMotionImage = await frame.evaluate(() => { const d = document.createElement("span"); d.className = "cogicLoader cogicLoader--md"; document.body.appendChild(d); const s = getComputedStyle(d).backgroundImage; d.remove(); return s.slice(-30); });
  res.bodyClass = await frame.evaluate(() => document.body.className);
} finally { fs.writeFileSync(path.join(OUT, `result-${process.env.THEME ? "t" : "d"}${process.env.REDUCE ? "r" : ""}.json`), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); await app.close().catch(() => {}); }
