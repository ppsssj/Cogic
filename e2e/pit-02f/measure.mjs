// PIT-02F: what one Fit Graph costs on a medium and a 650-node graph. Sampled every animation frame inside the webview:
// time until the screen stops changing, each painted level/node-set on the way (intermediate screens), the longest frame
// gap, CanvasPane renders, and the memory of VS Code's processes.
// Usage: VSCODE_EXE=... PLAYWRIGHT_CORE=... SIZE=medium|650 RENDERER=webgl|reactflow node measure.mjs <new-output-dir>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.resolve(process.argv[2]), RENDERER = process.env.RENDERER ?? "reactflow";
const SIZE = process.env.SIZE ?? "medium";
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace");
if (fs.existsSync(userData)) throw new Error("Use a new output folder");
fs.mkdirSync(path.join(userData, "User"), { recursive: true });
const { makeFixture, SHAPE } = await import("../dataflow-motion/make-fixture.mjs");
const shape = SIZE === "650" ? SHAPE : SIZE === "medium" ? { folders: 4, leaves: 4, functions: 4 } : "aggregate-inspector fixture";
if (SIZE === "small") fs.cpSync(path.join(REPO, "e2e", "aggregate-inspector", "fixture"), workspace, { recursive: true });
else makeFixture(workspace, shape);
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
  "window.commandCenter": false, "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
  "cogic.experimental.renderer": RENDERER, ...JSON.parse(process.env.COGIC_E2E_SETTINGS ?? "{}"),
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const steps = [];
let minFree = Infinity, peakCode = 0, meter;
let app, page;
try {
  app = await electron.launch({ executablePath: process.env.VSCODE_EXE, args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`,
    `--extensions-dir=${path.join(OUT, "extensions")}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window"],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1", COGIC_PIPELINE_PROFILE: path.join(OUT, "pipeline.jsonl") }, timeout: 60000 });
  page = await app.firstWindow(); await page.waitForSelector(".monaco-workbench", { timeout: 60000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 0, y: 0, width: 1900, height: 1040 }); });
  meter = setInterval(async () => {
    minFree = Math.min(minFree, os.freemem() / 1048576);
    const kb = await app.evaluate(({ app: a }) => a.getAppMetrics().reduce((sum, p) => sum + p.memory.workingSetSize, 0)).catch(() => 0);
    peakCode = Math.max(peakCode, kb / 1024);
  }, 500);
  await sleep(3000);
  const quick = async (key, text, row) => { await page.keyboard.press(key); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: row }).first().waitFor({ timeout: 20000 }); await sleep(400); await page.keyboard.press("Enter"); await sleep(1200); };
  await quick("Control+P", "src/main.ts", "main.ts");
  await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame;
  for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f; await sleep(500); }
  await frame.locator(".projectPicker", { hasText: "main.ts" }).waitFor({ timeout: 60000 });
  await frame.locator('select[aria-label="Graph depth"]').selectOption("2");
  await sleep(SIZE === "650" ? 20000 : 9000);

  /** Runs `act` while the webview records every frame; returns what was painted until it stayed still for 2 s. */
  const measure = async (scenario, step, click) => {
    await frame.evaluate((click) => {
      const read = () => {
        const gl = window.__cogicWebglDebug?.geometry?.();
        const nodes = gl ? gl.nodes.length : document.querySelectorAll(".react-flow__node").length;
        const zoom = gl ? gl.viewport.zoom : new DOMMatrix(getComputedStyle(document.querySelector(".react-flow__viewport")).transform).a;
        return { lod: document.querySelector("[data-semantic-lod]")?.getAttribute("data-semantic-lod") ?? null, nodes, zoom: +zoom.toFixed(3) };
      };
      const renders = () => window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasRenders ?? null;
      const counts = () => Object.fromEntries(["layoutCalls", "framingRequests", "framingDecisions"].map((k) => [k, window.__CODEGRAPH_WEBVIEW_DEBUG__?.[k] ?? 0]));
      const before = counts();
      const run = (window.__fit = { done: false, states: [], maxGap: 0, frames: 0, renders: renders(), sampleMs: 0 });
      const start = performance.now();
      let last = start, changed = start, key = "";
      const tick = () => {
        const now = performance.now();
        const s = read();
        run.sampleMs = Math.max(run.sampleMs, performance.now() - now);
        if (run.frames) run.maxGap = Math.max(run.maxGap, now - last);
        last = now; run.frames += 1;
        const k = JSON.stringify(s);
        if (k !== key) { key = k; changed = now; run.states.push({ t: Math.round(now - start), ...s }); }
        if ((now - changed < 2000 && now - start < 40000)) return requestAnimationFrame(tick);
        run.done = true; run.timedOut = now - start >= 40000; run.settleMs = Math.round(changed - start);
        run.renders = renders() === null ? null : renders() - run.renders;
        const after = counts();
        run.counts = Object.fromEntries(Object.keys(after).map((k) => [k, after[k] - before[k]]));
      };
      tick();
      if (click) document.querySelector('button[title="Fit Graph"]').click();
    }, click);
    await frame.waitForFunction(() => window.__fit.done, null, { timeout: 60000, polling: 500 });
    const r = await frame.evaluate(() => window.__fit);
    // A "screen" is a level and node set; the camera alone moving is not an extra screen.
    const screens = r.states.filter((s, i) => !i || s.lod !== r.states[i - 1].lod || s.nodes !== r.states[i - 1].nodes).map((s) => `${s.lod}:${s.nodes}@${s.t}`);
    const rec = { scenario, step, settleMs: r.settleMs, screens, renders: r.renders, counts: r.counts, maxFrameGapMs: Math.round(r.maxGap), samplerMaxMs: +r.sampleMs.toFixed(1), timedOut: r.timedOut, final: r.states.at(-1), states: r.states };
    steps.push(rec);
    console.log(scenario, step, `settle=${rec.settleMs}ms screens=${screens.join(">")} renders=${rec.renders} layouts=${rec.counts.layoutCalls} decisions=${rec.counts.framingDecisions}/${rec.counts.framingRequests} gap=${rec.maxFrameGapMs} zoom=${rec.final.zoom}`);
  };
  const wheel = async (dy, n) => {
    const webgl = frame.locator('[data-renderer="webgl"] canvas').first();
    const box = await ((await webgl.count()) ? webgl : frame.locator(".react-flow__pane")).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < n; i++) { await page.mouse.wheel(0, dy); await sleep(150); }
    await sleep(3000);
  };
  await measure("settled", "idle", false);
  for (let i = 1; i <= 3; i++) await measure("repeat", `fit-${i}`, true);
  for (let i = 1; i <= 1; i++) { await wheel(240, 6); await measure("from-zoomed-out", `fit-${i}`, true); }
  for (let i = 1; i <= 1; i++) { await wheel(-240, 6); await measure("from-zoomed-in", `fit-${i}`, true); }
  await page.screenshot({ path: path.join(OUT, "final.png") });
} catch (e) { steps.push({ step: "error", message: String(e?.message ?? e).slice(0, 600) }); console.log("error", String(e?.message ?? e).slice(0, 600)); await page?.screenshot({ path: path.join(OUT, "end.png") }).catch(() => {}); }
finally { clearInterval(meter); await app?.close().catch(() => {}); }
const memory = { peakCodeWorkingSetMiB: Math.round(peakCode), minFreeMiB: Math.round(minFree) };
console.log("memory", JSON.stringify(memory));
fs.writeFileSync(path.join(OUT, "measure.json"), JSON.stringify({ size: SIZE, shape, renderer: RENDERER, memory, steps }, null, 1));
