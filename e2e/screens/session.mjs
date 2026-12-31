// Opens the real Cogic extension in a real VS Code Extension Development Host through Playwright and returns small helpers that work for BOTH renderers
// ("webgl" = default, "reactflow" = compatibility renderer). The window is driven through the page (Playwright events inside the app), never through the PC's
// real mouse or keyboard. Everything is written under outDir. Launch, settings, quick-open flow, window size and Fit Graph follow e2e/b7-adaptive/layers.mjs.
//
// Environment: VSCODE_EXE (default: the per-user VS Code install on Windows), PLAYWRIGHT_CORE (path of the playwright-core package; default: `playwright-core`
// resolved from the current folder, then the sandbox at C:/dev/cogic-vscode-sandbox/tools).
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadPlaywright() {
  const tries = [process.env.PLAYWRIGHT_CORE, "playwright-core", "C:/dev/cogic-vscode-sandbox/tools/node_modules/playwright-core"].filter(Boolean);
  for (const t of tries) {
    try { return createRequire(path.join(process.cwd(), "x.js"))(t)._electron; } catch { /* try the next place */ }
  }
  throw new Error("playwright-core not found: set PLAYWRIGHT_CORE to its folder");
}

export function vscodeExe() {
  if (process.env.VSCODE_EXE) return process.env.VSCODE_EXE;
  const local = process.env.LOCALAPPDATA;
  const guess = local ? path.join(local, "Programs", "Microsoft VS Code", "Code.exe") : null;
  if (guess && fs.existsSync(guess)) return guess;
  throw new Error("VS Code not found: set VSCODE_EXE");
}

/** Resource rules of the project: >= 3000 MB free, CPU <= 70 %, no other VS Code running (one Electron host at a time). */
export async function resourceGuard() {
  const freeMb = os.freemem() / 1048576;
  const t0 = os.cpus().map((c) => ({ ...c.times })), w = Date.now();
  await sleep(1000);
  const t1 = os.cpus().map((c) => c.times);
  let busy = 0, total = 0;
  t1.forEach((t, i) => { const d = { u: t.user - t0[i].user + t.sys - t0[i].sys + t.irq - t0[i].irq, i: t.idle - t0[i].idle }; busy += d.u; total += d.u + d.i; });
  const cpu = total ? (100 * busy) / total : 0;
  let others = 0;
  try {
    const { execSync } = await import("node:child_process");
    const out = process.platform === "win32" ? execSync('tasklist /FI "IMAGENAME eq Code.exe" /NH', { encoding: "utf8" }) : execSync("pgrep -fc 'Visual Studio Code|code' || true", { encoding: "utf8" });
    others = process.platform === "win32" ? (out.match(/Code\.exe/g) ?? []).length : Number(out.trim()) || 0;
  } catch { /* cannot tell: do not block */ }
  const problems = [];
  if (freeMb < 3000) problems.push(`free memory ${Math.round(freeMb)} MB < 3000`);
  if (cpu > 70) problems.push(`CPU ${Math.round(cpu)} % > 70`);
  if (others > 0) problems.push(`${others} VS Code process(es) already running`);
  return { ok: problems.length === 0, freeMb: Math.round(freeMb), cpu: Math.round(cpu), others, problems, waited: Date.now() - w };
}

export async function openCogic({ extensionPath, workspaceSrc, outDir, renderer = "webgl", policy = "adaptive", params = { fixedGeometry: "d2" }, depth = "2", rootFile = "App.tsx" }) {
  const electron = loadPlaywright();
  const OUT = path.resolve(outDir);
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, "shots"), { recursive: true });
  const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace");
  fs.mkdirSync(path.join(userData, "User"), { recursive: true });
  fs.cpSync(path.resolve(workspaceSrc), workspace, { recursive: true });
  const settingsFile = path.join(userData, "User", "settings.json");
  const settings = {
    "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
    "window.commandCenter": false, "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
    "cogic.experimental.renderer": renderer, "cogic.experimental.semanticZoomPolicy": policy,
  };
  if (params) settings["cogic.experimental.adaptiveParams"] = params;
  fs.writeFileSync(settingsFile, JSON.stringify(settings));
  const app = await electron.launch({
    executablePath: vscodeExe(),
    args: [workspace, `--extensionDevelopmentPath=${path.resolve(extensionPath)}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`, "--disable-workspace-trust",
      "--disable-extension=vscode.typescript-language-features", "--disable-features=CalculateNativeWinOcclusion", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--skip-welcome", "--skip-release-notes", "--disable-telemetry"],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1" }, timeout: 60000,
  });
  (globalThis.__cogicOpenApps ??= new Set()).add(app);   // so that a failure while opening cannot leave the Host running (run.mjs closes what is left)
  app.on("close", () => globalThis.__cogicOpenApps.delete(app));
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
  await quick("Control+P", rootFile, rootFile);
  await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame;
  for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count()) frame = f; if (!frame) await sleep(1000); }
  if (!frame) throw new Error("no Cogic webview");
  await frame.locator('select[aria-label="Graph depth"]').selectOption(depth);
  await sleep(1500);
  const gen = frame.getByRole("button", { name: "Generate" });
  if (await gen.count()) await gen.first().click({ delay: 60 });
  const rf = renderer === "reactflow";
  const canvas = rf ? frame.locator(".canvasFlow .react-flow__pane").first() : frame.locator('[data-renderer="webgl"] canvas').first();
  await canvas.waitFor({ timeout: 60000 });
  await sleep(6000);
  await canvas.click({ position: { x: 8, y: 8 }, delay: 60 });
  await sleep(500);
  await quick("Control+Shift+P", ">View: Toggle Maximize Editor Group", "Toggle Maximize Editor Group");
  await sleep(2500);
  const fit = async () => { await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2200); };
  await fit();
  const wheel = async (dy, { at = [0.42, 0.40], mod = null } = {}) => {
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width * at[0], box.y + box.height * at[1]);
    if (mod) await page.keyboard.down(mod);
    await page.mouse.wheel(0, dy);
    if (mod) await page.keyboard.up(mod);
    await sleep(1100);
  };
  // zoom and layer of the canvas, whichever renderer draws it
  const state = () => frame.evaluate((isRf) => {
    const el = document.querySelector(".canvasFlow");
    if (isRf) {
      const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(document.querySelector(".react-flow__viewport")).transform);
      return { zoom: m ? +Number(m[1].split(",")[0]).toFixed(4) : null, lod: el?.dataset.semanticLod ?? null };
    }
    return { zoom: +window.__cogicWebglDebug.geometry().viewport.zoom.toFixed(4), lod: el?.dataset.semanticLod ?? null };
  }, rf);
  // the JSX props labels drawn now: [{ lines: string[] }] (WebGL: its read-only debug list; React Flow: the DOM labels)
  const propsLabels = () => frame.evaluate((isRf) => {
    if (isRf) return [...document.querySelectorAll('[data-testid="jsx-props-label"]')].map((el) => ({ lines: el.textContent.split(String.fromCharCode(10)) }));
    return window.__cogicWebglDebug.labels().filter((l) => Array.isArray(l.propsLines)).map((l) => ({ lines: l.propsLines, edgeId: l.edgeId }));
  }, rf);
  const shot = async (name) => { const f = path.join(OUT, "shots", name + ".png"); await page.screenshot({ path: f, timeout: 120000 }); return f; };
  const setView = async (name) => { await frame.locator(`.viewOptions [data-view="${name.toLowerCase()}"]`).click({ delay: 60 }); await sleep(2500); };
  return { app, page, frame, canvas, rf, renderer, quick, fit, wheel, state, propsLabels, shot, setView, OUT, settingsFile, sleep, close: () => app.close().catch(() => {}) };
}
