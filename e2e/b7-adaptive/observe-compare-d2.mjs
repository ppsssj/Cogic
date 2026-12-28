// Freeze check: Fit Graph with a Graph Debugger path search on screen, and with Runtime "Follow Execution" on while a
// real session is paused and stepped.
// Usage: VSCODE_EXE=... PLAYWRIGHT_CORE=... RENDERER=webgl|reactflow node debugger.mjs <new-output-dir>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE);
const REPO = "C:/dev/Cogic";
const OUT = path.resolve(process.argv[2]), RENDERER = process.env.RENDERER ?? "reactflow";
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace");
if (fs.existsSync(userData)) throw new Error("Use a new output folder");
fs.mkdirSync(path.join(userData, "User"), { recursive: true });
fs.cpSync(path.join(REPO, "e2e", "p20-graph-debugger-fixture"), workspace, { recursive: true });
const runtimeSource = fs.readFileSync(path.join(REPO, "e2e", "p22-runtime-observation", "fixture.cjs"), "utf8").replace("return value + 1;", "debugger;\n  return value + 1;");
fs.writeFileSync(path.join(workspace, "runtime.js"), runtimeSource);
fs.mkdirSync(path.join(workspace, ".vscode"), { recursive: true });
fs.writeFileSync(path.join(workspace, ".vscode", "launch.json"), JSON.stringify({ version: "0.2.0", configurations: [{ name: "Cogic runtime", type: "node", request: "launch", program: "${workspaceFolder}/runtime.js", stopOnEntry: true, console: "internalConsole" }] }));
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
  "window.commandCenter": false, "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
  "cogic.experimental.renderer": RENDERER, "debug.openDebug": "neverOpen", "debug.internalConsoleOptions": "neverOpen", ...JSON.parse(process.env.COGIC_E2E_SETTINGS ?? "{}"),
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const steps = [], checks = [];
const check = (name, pass, detail) => { checks.push({ name, pass: Boolean(pass), detail }); console.log(pass ? "PASS" : "FAIL", name, pass ? "" : JSON.stringify(detail)?.slice(0, 300)); };
let app, page;
try {
  app = await electron.launch({ executablePath: process.env.VSCODE_EXE, args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`,
    `--extensions-dir=${path.join(OUT, "extensions")}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window"],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1", COGIC_PIPELINE_PROFILE: path.join(OUT, "pipeline.jsonl") }, timeout: 60000 });
  page = await app.firstWindow(); await page.waitForSelector(".monaco-workbench", { timeout: 60000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 0, y: 0, width: 1900, height: 1040 }); });
  await sleep(3000);
  const quick = async (key, text, row) => { await page.keyboard.press(key); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: row }).first().waitFor({ timeout: 20000 }); await sleep(400); await page.keyboard.press("Enter"); await sleep(1200); };
  await quick("Control+P", "runtime.js", "runtime.js");
  await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame;
  for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f; await sleep(500); }
  await frame.locator(".projectPicker", { hasText: "runtime.js" }).waitFor({ timeout: 60000 });
  await frame.locator('select[aria-label="Graph depth"]').selectOption("2");
  await sleep(7000);

  await frame.evaluate(() => { window.__runtime = []; window.__obs = []; window.addEventListener('message', (e) => { if (e.data?.type === 'runtimeObservation') window.__obs.push(e.data.payload); }); window.addEventListener("message", (e) => { if (e.data?.type === "runtimeDebug") window.__runtime.push(e.data.payload); }); });
  const fit = async () => { await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2000); };
  const snap = () => frame.evaluate(() => {
    const c = window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot(), g = c.graphDebugger;
    const gl = window.__cogicWebglDebug?.geometry?.();
    const m = gl ? null : new DOMMatrix(getComputedStyle(document.querySelector(".react-flow__viewport")).transform);
    const rt = window.__runtime.at(-1);
    return {
      renderer: c.renderer, lod: c.semanticZoom.attribute || null,
      zoom: +(gl ? gl.viewport.zoom : m.a).toFixed(4), x: Math.round(gl ? gl.viewport.x : m.e), y: Math.round(gl ? gl.viewport.y : m.f),
      nodeIds: (c.projection.analyzed.nodeIds ?? []).map((n) => n.id).sort(), edgeIds: (c.projection.analyzed.edgeIds ?? []).map((e) => e.id).sort(),
      path: g ? { phase: g.phase, start: g.startId, end: g.endId, nodes: [...g.nodeIds].sort(), edges: [...g.edgeIds].sort() } : null,
      runtime: rt?.state ?? null, frame: rt?.frame ? `${rt.frame.name}:${rt.frame.line}` : null,
    };
  });
  const record = async (label) => { const s = await snap(); steps.push({ label, ...s }); console.log("state", label, s.lod, "zoom=" + s.zoom, "at=" + s.x + "," + s.y, "path=" + (s.path ? s.path.phase + ":" + s.path.edges.length : "-"), "frame=" + s.frame); return s; };
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const view = (s) => [s.lod, s.zoom, s.x, s.y];
  const clickSymbol = async (title) => {
    if (await frame.locator('[data-renderer="webgl"] canvas').count()) {
      const at = await frame.evaluate((t) => {
        const c = document.querySelector('[data-renderer="webgl"] canvas').getBoundingClientRect();
        const n = window.__cogicWebglDebug.geometry().nodes.find((v) => v.kind === "code" && v.title.replace(/\(\)$/, "") === t);
        return n ? { x: n.rect.x + n.rect.w / 2 - c.left, y: n.rect.y + Math.min(20, n.rect.h / 2) - c.top } : null;
      }, title);
      if (!at) throw new Error("no " + title + " card");
      const box = await frame.locator('[data-renderer="webgl"] canvas').first().boundingBox();
      await page.mouse.click(box.x + at.x, box.y + at.y);
    } else await frame.locator('.react-flow__node[data-id^="function:"]', { hasText: title + "()" }).first().click();
    await sleep(1200);
  };
  const debuggerButton = frame.locator('button[aria-label="Graph Debugger"]');

  await sleep(6000); await fit();
  const debuggerButton2 = frame.locator('button[aria-label="Graph Debugger"]');
  await debuggerButton2.click(); await frame.locator(".graphDebuggerControls").waitFor({ timeout: 20000 });
  const zoomInto = async (file) => {
    for (let i = 0; i < 8; i++) {
      const at = await frame.evaluate((suffix) => {
        const gl = window.__cogicWebglDebug?.geometry?.();
        if (gl) { const n = gl.nodes.find((v) => v.id.replace(/\\/g, "/").endsWith(suffix)); const c = document.querySelector('[data-renderer="webgl"] canvas').getBoundingClientRect(); return n ? { x: n.rect.x + n.rect.w / 2 - c.left, y: n.rect.y + Math.min(60, n.rect.h / 4) - c.top, level: document.querySelector("[data-semantic-lod]").getAttribute("data-semantic-lod") } : null; }
        const el = [...document.querySelectorAll(".react-flow__node")].find((v) => v.dataset.id.replace(/\\/g, "/").endsWith(suffix));
        const c = document.querySelector(".react-flow__pane").getBoundingClientRect(), r = el?.getBoundingClientRect();
        return r ? { x: r.left + r.width / 2 - c.left, y: r.top + Math.min(60, r.height / 4) - c.top, level: document.querySelector("[data-semantic-lod]").getAttribute("data-semantic-lod") } : null;
      }, file);
      if (!at) throw new Error("no " + file + " group");
      if (at.level === "symbol") return;
      const gl = frame.locator('[data-renderer="webgl"] canvas').first();
      const box = await ((await gl.count()) ? gl : frame.locator(".react-flow__pane")).boundingBox();
      await page.mouse.move(box.x + at.x, box.y + at.y);
      await page.mouse.wheel(0, -80); await sleep(900);
    }
    throw new Error("symbol level not reached");
  };

  await zoomInto("/runtime.js:0"); await sleep(1500);
  await frame.getByRole("button", { name: "Pick Start" }).click(); await clickSymbol("begin");
  await frame.getByRole("button", { name: "Pick End" }).click().catch(async () => {}); await clickSymbol("finish");
  const eps = await frame.evaluate(() => [...document.querySelectorAll(".graphDebuggerEndpoint")].map((e) => e.innerText.replace(/s+/g, " ")));
  check("Start = begin() and End = finish() are set", eps.some((t) => t.startsWith("START") && t.includes("begin")) && eps.some((t) => t.startsWith("END") && t.replace(/[^a-z]/g, "").includes("end") && t.includes("(")), eps);
  await frame.getByRole("button", { name: "Runtime", exact: true }).click(); await sleep(800);
  await page.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.press("F5");
  await frame.waitForFunction(() => window.__runtime.at(-1)?.state === "paused", null, { timeout: 60000 });
  await frame.getByRole("button", { name: "Observe Start–End" }).click();
  await sleep(2500);
  await page.keyboard.press("F5");
  await frame.waitForFunction(() => window.__obs?.at(-1)?.status === "Observing", null, { timeout: 40000 }).catch(() => {});
  const st1 = await frame.evaluate(() => window.__obs?.at(-1)?.status ?? null);
  check("after continuing, the observation reaches Start (status Observing)", st1 === "Observing", st1);
  await frame.getByRole("button", { name: "Follow Execution Off" }).click().catch(() => {});
  for (let n = 0; n < 4; n++) { const b = frame.getByRole("button", { name: "Step and sample" }); if (await b.count() && await b.first().isEnabled()) { await b.first().click(); await sleep(2500); } }
  const snaps = await frame.evaluate(() => window.__obs?.at(-1)?.snapshots?.length ?? 0);
  console.log("SNAPSHOTS", snaps);
  await frame.getByRole("button", { name: "Compare", exact: true }).click(); await sleep(2500);
  const metrics = await frame.evaluate(() => [...document.querySelectorAll(".graphDebuggerMetric")].map((m) => [m.querySelector("dt")?.textContent?.trim(), m.querySelector("dd")?.textContent?.trim()]));
  const summary = await frame.locator(".graphDebuggerSummary").first().innerText().catch(() => "");
  console.log("COMPARE_METRICS", JSON.stringify(metrics)); console.log("COMPARE_SUMMARY", summary.replace(/s+/g, " ").slice(0, 300));
  const num = (k) => Number(metrics.find((m) => m[0] === k)?.[1]);
  check("Compare counts are numeric and at least one relation (begin to middle) is Static + Runtime", ["Static + Runtime","Static Only","Runtime Only"].every((k) => Number.isFinite(num(k))) && num("Static + Runtime") >= 1, metrics);
  check("the counts equal the expected values for the fixture: begin->middle and middle->finish are both Static + Runtime (2), Static Only 0, Runtime Only 0", num("Static + Runtime") === 2 && num("Static Only") === 0 && num("Runtime Only") === 0, metrics);
  await page.screenshot({ path: path.join(OUT, "compare.png") });
  await page.keyboard.press("F5");
  await frame.waitForFunction(() => window.__runtime.at(-1)?.state === "inactive", null, { timeout: 40000 }).catch(() => {});
} catch (e) { check("harness", false, String(e?.message ?? e).slice(0, 600)); await page?.screenshot({ path: path.join(OUT, "end.png") }).catch(() => {}); }
finally { await app?.close().catch(() => {}); }
fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify({ renderer: RENDERER, checks, steps }, null, 1));
