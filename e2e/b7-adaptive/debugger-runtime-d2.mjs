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
fs.writeFileSync(path.join(workspace, ".vscode", "launch.json"), JSON.stringify({ version: "0.2.0", configurations: [{ name: "Cogic runtime", type: "node", request: "launch", program: "${workspaceFolder}/runtime.js", console: "internalConsole" }] }));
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
  await quick("Control+P", "src/index.ts", "index.ts");
  await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame;
  for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f; await sleep(500); }
  await frame.locator(".projectPicker", { hasText: "index.ts" }).waitFor({ timeout: 60000 });
  await frame.locator('select[aria-label="Graph depth"]').selectOption("2");
  await sleep(7000);

  await frame.evaluate(() => { window.__runtime = []; window.addEventListener("message", (e) => { if (e.data?.type === "runtimeDebug") window.__runtime.push(e.data.payload); }); });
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

  await fit(); const base = await record("fit");
  await debuggerButton.click(); await frame.locator(".graphDebuggerControls").waitFor({ timeout: 20000 });
  /** Plain wheel over the file's top edge (the zoom is anchored there) until its functions are drawn. */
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
  await zoomInto("/src/index.ts:0"); await sleep(1500);
  await frame.getByRole("button", { name: "Pick Start" }).click(); await clickSymbol("entry");
  await frame.getByRole("button", { name: "Set finish as End" }).click();
  await frame.getByRole("button", { name: "Explore paths" }).click(); await sleep(2500);
  const explored = await record("path explored");
  check("a call path is found between entry and finish", explored.path?.start && explored.path?.end && explored.path.edges.length >= 3, explored.path);
  await fit(); const one = await record("path fit 1"); await fit(); const two = await record("path fit 2");
  check("Fit keeps the explored path and is repeatable", eq(explored.path, one.path) && eq(one.path, two.path) && eq(view(one), view(two)), { one: view(one), two: view(two) });
  await frame.locator(".graphDebuggerPathSelect").first().click(); await sleep(2000);
  const focused = await record("representative path focused"); await fit(); const refit = await record("fit after focus");
  check("Fit after focusing a representative path returns to the whole graph with the path kept", eq(view(refit), view(two)) && eq(refit.path, focused.path), { focused: view(focused), refit: view(refit) });
  await page.screenshot({ path: path.join(OUT, "path.png") });

  await page.keyboard.press("Escape"); await sleep(500);
  await debuggerButton.click(); await sleep(1500);
  const unroot = frame.locator(".rootBanner .btnGhost");
  if (await unroot.count()) { await unroot.click(); await sleep(3000); }
  await page.keyboard.press("Control+1"); await sleep(800);
  await quick("Control+P", "runtime.js", "runtime.js");
  await frame.locator(".projectPicker", { hasText: "runtime.js" }).waitFor({ timeout: 60000 });
  await sleep(6000); await fit(); const before = await record("runtime file");
  await debuggerButton.click(); await frame.locator(".graphDebuggerControls").waitFor({ timeout: 20000 });
  await frame.getByRole("button", { name: "Runtime", exact: true }).click();
  await frame.getByRole("button", { name: "Follow Execution Off" }).click();
  await frame.getByRole("button", { name: "Follow Execution On" }).waitFor();
  await page.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.press("F5");
  await frame.waitForFunction(() => window.__runtime.at(-1)?.state === "paused", null, { timeout: 60000 });
  await sleep(5000); const paused = await record("paused, following");
  await fit(); const p1 = await record("paused fit 1"); await fit(); const p2 = await record("paused fit 2");
  await sleep(3000); const idle = await record("paused idle");
  check("with follow on, Fit shows the whole graph and stays", p1.runtime === "paused" && eq(view(p1), view(p2)) && eq(view(p2), view(idle)) && !eq(view(paused), view(p1)), { paused: view(paused), fit: view(p1), idle: view(idle) });
  await page.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.press("Shift+F11");
  await frame.waitForFunction((f) => { const s = window.__runtime.at(-1); return s?.state === "paused" && s.frame && `${s.frame.name}:${s.frame.line}` !== f; }, paused.frame, { timeout: 30000 });
  await sleep(5000); const stepped = await record("stepped, following");
  check("the next stop moves the camera to the new frame again", stepped.frame !== paused.frame && !eq(view(stepped), view(idle)), { from: paused.frame, to: stepped.frame, view: view(stepped) });
  await fit(); const p3 = await record("fit after step");
  check("Fit after the step is the same as before it", eq(view(p3), view(p1)) && eq(p3.edgeIds, p1.edgeIds), { before: view(p1), after: view(p3) });
  await frame.getByRole("button", { name: "Return to current frame" }).click(); await sleep(2500);
  const returned = await record("returned to frame");
  check("Return to current frame still works after Fit", !eq(view(returned), view(p3)), view(returned));
  await page.screenshot({ path: path.join(OUT, "follow.png") });
  await frame.getByRole("button", { name: "Compare", exact: true }).click(); await sleep(2500);
  const metrics = await frame.evaluate(() => [...document.querySelectorAll(".graphDebuggerMetric")].map((m) => [m.querySelector("dt")?.textContent?.trim(), m.querySelector("dd")?.textContent?.trim()]));
  console.log("COMPARE_METRICS", JSON.stringify(metrics));
  const get = (k) => Number(metrics.find((m) => m[0] === k)?.[1]);
  const total = get("Static + Runtime") + get("Static Only") + get("Runtime Only");
  await page.screenshot({ path: path.join(OUT, "compare.png") });
  check("Compare shows numeric Static+Runtime, Static Only, Runtime Only, Candidate counts after a real runtime session, with at least one observed relation", ["Static + Runtime","Static Only","Runtime Only","Candidate static edges"].every((k) => Number.isFinite(get(k))) && get("Static + Runtime") + get("Runtime Only") >= 1, metrics);
  await frame.getByRole("button", { name: "Runtime", exact: true }).click(); await sleep(1500);
  await page.keyboard.press("Shift+F5");
  await frame.waitForFunction(() => window.__runtime.at(-1)?.state === "inactive", null, { timeout: 30000 });
  await sleep(2500);
  // Compare mode after a real runtime session: static relations against what was observed
  await frame.getByRole("button", { name: "Static", exact: true }).click().catch(() => {}); await sleep(800);
  await debuggerButton.click(); await sleep(1500); await fit();
  const after = await record("after session");
  check("after the session and debugger, Fit matches the framing from before", eq(view(after), view(before)) && eq(after.nodeIds, before.nodeIds) && eq(after.edgeIds, before.edgeIds), { before: view(before), after: view(after) });
} catch (e) { check("harness", false, String(e?.message ?? e).slice(0, 600)); await page?.screenshot({ path: path.join(OUT, "end.png") }).catch(() => {}); }
finally { await app?.close().catch(() => {}); }
fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify({ renderer: RENDERER, checks, steps }, null, 1));
