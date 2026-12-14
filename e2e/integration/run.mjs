// PIT-02F final integration: Fit Graph together with renderer switching, a selected relation, Alt (geometric) zoom,
// Graph Debugger and a real paused debug session. Node, edge and aggregate-member IDs come from canvasSnapshot().
// Usage: VSCODE_EXE=... PLAYWRIGHT_CORE=... RENDERER=webgl|reactflow node run.mjs <new-output-dir>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.resolve(process.argv[2]), RENDERER = process.env.RENDERER ?? "reactflow";
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace");
if (fs.existsSync(userData)) throw new Error("Use a new output folder");
fs.mkdirSync(path.join(userData, "User"), { recursive: true });
fs.cpSync(path.join(REPO, "e2e", "aggregate-inspector", "fixture"), workspace, { recursive: true });
const runtimeSource = fs.readFileSync(path.join(REPO, "e2e", "p22-runtime-observation", "fixture.cjs"), "utf8").replace("return value + 1;", "debugger;\n  return value + 1;");
fs.writeFileSync(path.join(workspace, "runtime.js"), runtimeSource);
fs.mkdirSync(path.join(workspace, ".vscode"), { recursive: true });
fs.writeFileSync(path.join(workspace, ".vscode", "launch.json"), JSON.stringify({ version: "0.2.0", configurations: [{ name: "Cogic runtime", type: "node", request: "launch", program: "${workspaceFolder}/runtime.js", console: "internalConsole" }] }));
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
  "window.commandCenter": false, "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
  "cogic.experimental.renderer": RENDERER, "debug.openDebug": "neverOpen", "debug.internalConsoleOptions": "neverOpen",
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
  await quick("Control+P", "src/main.ts", "main.ts");
  await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame;
  for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f; await sleep(500); }
  await frame.locator(".projectPicker", { hasText: "main.ts" }).waitFor({ timeout: 60000 });
  await frame.locator('select[aria-label="Graph depth"]').selectOption("2");
  await sleep(7000);

  await frame.evaluate(() => { window.__runtime = []; window.addEventListener("message", (e) => { if (e.data?.type === "runtimeDebug") window.__runtime.push(e.data.payload); }); });
  const fit = async () => { await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2000); };
  const snap = () => frame.evaluate(() => {
    const c = window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot();
    const p = c.projection, panel = document.querySelector(".panel--aggregate");
    const gl = window.__cogicWebglDebug?.geometry?.();
    const m = gl ? null : new DOMMatrix(getComputedStyle(document.querySelector(".react-flow__viewport")).transform);
    return {
      renderer: c.renderer, lod: c.semanticZoom.attribute, zoom: +(gl ? gl.viewport.zoom : m.a).toFixed(4),
      nodeIds: (p.analyzed.nodeIds ?? []).map((n) => n.id).sort(), edgeIds: (p.analyzed.edgeIds ?? []).map((e) => e.id).sort(),
      aggregates: p.aggregates.map((a) => ({ id: a.id, members: a.members })), problems: [...p.partitionProblems, ...p.kindProblems],
      relation: panel ? { kind: panel.querySelector(".inspectorRelationIdentity .inspectorRelationKind")?.textContent, ids: [...panel.querySelectorAll(".aggregateItem")].map((e) => e.dataset.edgeId).sort() } : null,
      debugger: { controls: Boolean(document.querySelector(".graphDebuggerControls")), state: c.graphDebugger },
      runtime: window.__runtime.at(-1)?.state ?? null,
    };
  });
  const record = async (label) => { const s = await snap(); steps.push({ label, ...s }); console.log("state", label, s.renderer, s.lod, "zoom=" + s.zoom, `nodes=${s.nodeIds.length} edges=${s.edgeIds.length} aggregates=${s.aggregates.length}`); return s; };
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const sameGraph = (a, b) => eq(a.nodeIds, b.nodeIds) && eq(a.edgeIds, b.edgeIds);
  const sameView = (a, b) => a.lod === b.lod && a.zoom === b.zoom && eq(a.aggregates, b.aggregates);
  const setRenderer = async (renderer) => {
    const settings = path.join(userData, "User", "settings.json");
    fs.writeFileSync(settings, JSON.stringify({ ...JSON.parse(fs.readFileSync(settings, "utf8")), "cogic.experimental.renderer": renderer }));
    await sleep(5000);
  };
  const canvas = async () => { const gl = frame.locator('[data-renderer="webgl"] canvas').first(); return (await gl.count()) ? gl : frame.locator(".react-flow__pane"); };
  const wheel = async (dy, alt) => {
    const box = await (await canvas()).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    if (alt) await page.keyboard.down("Alt");
    await page.mouse.wheel(0, dy); await sleep(300);
    if (alt) await page.keyboard.up("Alt");
    await sleep(1200);
  };
  const run = async (name, fn) => { try { await fn(); } catch (e) { check(name + " ran", false, String(e?.message ?? e).slice(0, 300)); await page.screenshot({ path: path.join(OUT, name + "-failed.png") }).catch(() => {}); } };
  const other = RENDERER === "webgl" ? "reactflow" : "webgl";

  await fit(); const base = await record("fit");
  check("the graph has nodes, edges and no projection problems", base.nodeIds.length && base.edgeIds.length && !base.problems.length, base.problems);

  await run("ids", async () => {
    await fit(); const again = await record("fit again");
    check("repeated Fit keeps node, edge and aggregate member IDs", sameGraph(base, again) && sameView(base, again));
    await setRenderer(other); await fit(); const switched = await record("other renderer");
    check("the other renderer draws the same level with the same aggregate member IDs", sameGraph(base, switched) && sameView(base, switched), { base: base.aggregates.length, switched: switched.aggregates.length });
    await setRenderer(RENDERER); await fit(); check("switching back restores them", sameView(base, await record("switched back")));
  });

  await run("relation", async () => {
    // Pick the first aggregate badge through the React Flow badges (keyboard), then keep it across the switches.
    await setRenderer("reactflow"); await fit();
    await frame.locator(".cgAggregateBadge").first().focus(); await page.keyboard.press("Enter"); await sleep(1200);
    const selected = await record("relation selected");
    check("a relation is selected with its member IDs", selected.relation?.ids.length > 1, selected.relation);
    await fit(); const fitted = await record("relation after fit");
    check("Fit keeps the selected relation and its member IDs", eq(fitted.relation, selected.relation), { before: selected.relation, after: fitted.relation });
    await setRenderer("webgl"); await fit(); const gl = await record("relation on webgl");
    check("WebGL keeps the selected relation and its member IDs", eq(gl.relation, selected.relation) && sameGraph(base, gl), gl.relation);
    await setRenderer("reactflow"); await fit(); check("and back on React Flow", eq((await record("relation on reactflow")).relation, selected.relation));
    await page.keyboard.press("Escape"); await sleep(800);
    await setRenderer(RENDERER); await fit();
  });

  await run("alt-zoom", async () => {
    await fit(); const framed = await record("before alt");
    await wheel(-240, true); await wheel(-240, true); const alt = await record("after alt zoom");
    check("Alt zoom enlarges without changing the level", alt.lod === framed.lod && alt.zoom > framed.zoom, { framed: [framed.lod, framed.zoom], alt: [alt.lod, alt.zoom] });
    await fit(); const fitted = await record("fit while alt hold");
    check("Fit during the geometric hold frames the graph at the held level", fitted.lod === framed.lod && sameGraph(base, fitted), [fitted.lod, fitted.zoom]);
    await wheel(-40, false); await fit(); const released = await record("fit after plain wheel");
    check("after a plain wheel, Fit decides the same as before", sameView(framed, released), [released.lod, released.zoom]);
  });

  await run("graph-debugger", async () => {
    await fit(); const before = await record("before debugger");
    await frame.locator('button[aria-label="Graph Debugger"]').click(); await frame.locator(".graphDebuggerControls").waitFor({ timeout: 20000 });
    await sleep(1500); await fit(); const on = await record("debugger fit 1"); await fit(); const again = await record("debugger fit 2");
    check("Fit keeps Graph Debugger active and is repeatable", on.debugger.controls && again.debugger.controls && sameView(on, again) && sameGraph(before, again), { on: [on.lod, on.zoom], again: [again.lod, again.zoom] });
    await frame.locator('button[aria-label="Graph Debugger"]').click(); await sleep(1500); await fit();
    const off = await record("after debugger");
    check("leaving Graph Debugger restores the framed view and IDs", sameGraph(before, off) && sameView(before, off), [off.lod, off.zoom]);
  });

  await run("runtime", async () => {
    const unroot = frame.locator(".rootBanner .btnGhost");
    if (await unroot.count()) { await unroot.click(); await sleep(3000); }
    await page.keyboard.press("Control+1"); await sleep(800);
    await quick("Control+P", "runtime.js", "runtime.js");
    await frame.locator(".projectPicker", { hasText: "runtime.js" }).waitFor({ timeout: 60000 });
    await sleep(6000); await fit(); const before = await record("runtime file");
    await page.locator(".monaco-editor .view-lines").first().click();
    await page.keyboard.press("F5");
    await frame.waitForFunction(() => window.__runtime.at(-1)?.state === "paused", null, { timeout: 60000 });
    await sleep(4000); const paused = await record("paused");
    await fit(); const one = await record("paused fit 1"); await fit(); const two = await record("paused fit 2");
    check("Fit while paused is repeatable and keeps the session paused", one.runtime === "paused" && two.runtime === "paused" && sameView(one, two), { one: [one.lod, one.zoom], two: [two.lod, two.zoom] });
    check("the paused graph keeps the analyzed IDs through Fit", sameGraph(paused, two) && two.nodeIds.length > 0);
    await page.screenshot({ path: path.join(OUT, "paused.png") });
    await page.keyboard.press("Shift+F5");
    await frame.waitForFunction(() => window.__runtime.at(-1)?.state === "inactive", null, { timeout: 30000 });
    await sleep(2500); await fit(); const after = await record("after session");
    check("after the session ends, Fit returns the framing from before it", sameGraph(before, after) && sameView(before, after), { before: [before.lod, before.zoom], after: [after.lod, after.zoom] });
  });
} catch (e) { check("harness", false, String(e?.message ?? e).slice(0, 600)); await page?.screenshot({ path: path.join(OUT, "end.png") }).catch(() => {}); }
finally { await app?.close().catch(() => {}); }
fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify({ renderer: RENDERER, checks, steps }, null, 1));
