// P16: React Flow vs WebGL renderer, in a real VS Code (no product test hooks drive the UI).
// The renderer is the hidden setting cogic.experimental.renderer, written to the profile's settings.json
// (VS Code forwards changes live). Everything is done with real mouse/keyboard events; the WebGL canvas has no
// DOM per node, so its read-only window.__cogicWebglDebug.geometry() tells the harness where things are drawn.
//
// Usage:
//   VSCODE_EXE=... PLAYWRIGHT_CORE=... node e2e/webgl-compare/run.mjs <new output folder>
// Env:
//   MODE=visual|perf      visual: one session, both renderers on the same graph and views; perf: one renderer
//   RENDERER=reactflow|webgl   (perf) the session's renderer
//   WORKSPACE=<folder>    opened as is; FIXTURE=650 writes the P15 650-node project instead
//   FILE=<relative path>  active file;  DEPTH=0..3
//   EXPAND_ALL=1          expand every file and folder group through its header
//   VIEWS=fit,in2,in4     (visual) zoom-in clicks from the fitted view
//   PAN_MS=5000  WARM=1 (perf: a second Generate in the same session)  CYCLES=3 (perf: regenerate cycles)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
const OUT = path.resolve(process.argv[2] ?? "");
if (!process.argv[2] || fs.existsSync(OUT)) throw new Error("give a new output folder");
fs.mkdirSync(OUT, { recursive: true });
const MODE = process.env.MODE ?? "visual";
const RENDERER = process.env.RENDERER ?? "reactflow";
const DEPTH = process.env.DEPTH ?? "1";
const PAN_MS = Number(process.env.PAN_MS ?? 5000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const result = { mode: MODE, renderer: RENDERER, depth: DEPTH, file: process.env.FILE, workspace: process.env.WORKSPACE ?? "fixture-650", runs: [] };
const save = () => fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify(result, null, 2));

// ---- workspace
let workspace = process.env.WORKSPACE;
let FILE = process.env.FILE ?? "src/main.ts";
if (process.env.FIXTURE === "650") {
  const { makeFixture } = await import("../dataflow-motion/make-fixture.mjs");
  workspace = path.join(OUT, "workspace");
  makeFixture(workspace);
  FILE = "src/main.ts";
}
if (!workspace) throw new Error("WORKSPACE or FIXTURE=650");

// ---- profile
const userData = path.join(OUT, "user-data");
const settingsFile = path.join(userData, "User", "settings.json");
fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
const baseSettings = {
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none",
  "extensions.autoUpdate": false, "window.restoreWindows": "none", "git.enabled": false,
  "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
  "files.watcherExclude": { "**/node_modules/**": true }, "search.followSymlinks": false,
};
const writeRenderer = (r) => fs.writeFileSync(settingsFile, JSON.stringify({ ...baseSettings, "cogic.experimental.renderer": r }, null, 2));
writeRenderer(MODE === "visual" ? "reactflow" : RENDERER);

// ---- memory guard (8 GB machine): preflight and abort
const freeMiB = () => Math.round(os.freemem() / 1048576);
const PRE = Number(process.env.MIN_FREE_START ?? 1400);
const ABORT = Number(process.env.MIN_FREE_ABORT ?? 500);
if (freeMiB() < PRE) throw new Error(`preflight: ${freeMiB()} MiB free < ${PRE}`);
let minFree = freeMiB();
let aborted = false;
let appRef = null;
const guard = setInterval(() => {
  const f = freeMiB();
  minFree = Math.min(minFree, f);
  if (f < ABORT && !aborted) {
    aborted = true;
    log(`memory guard: ${f} MiB`);
    void appRef?.close();
  }
}, 250);

const pipelineLog = path.join(OUT, "pipeline.jsonl");
const app = (appRef = await electron.launch({
  executablePath: process.env.VSCODE_EXE,
  args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`,
    "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window"],
  env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_PIPELINE_PROFILE: pipelineLog },
  timeout: 90_000,
}));

const pipeline = () => (fs.existsSync(pipelineLog) ? fs.readFileSync(pipelineLog, "utf8").split(/\r?\n/).filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);

let page;
let frame;
const exp = (fn, arg) => frame.evaluate(fn, arg);

async function setup() {
  page = await app.firstWindow();
  await page.waitForSelector(".monaco-workbench", { timeout: 90_000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 0, y: 0, width: 1600, height: 1000 }); });
  await sleep(3000);
  const quick = async (key, text, rowText) => {
    await page.keyboard.press(key);
    const input = page.locator(".quick-input-widget input.input");
    await input.waitFor({ state: "visible" });
    await input.fill(text);
    await page.locator(".quick-input-list .monaco-list-row", { hasText: rowText }).first().waitFor({ timeout: 30_000 });
    await sleep(400);
    await page.keyboard.press("Enter");
    await sleep(1200);
  };
  await quick("Control+P", FILE, path.basename(FILE));
  await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  for (let i = 0; i < 90 && !frame; i++) {
    for (const f of page.frames()) {
      if (!f.url().startsWith("vscode-webview://")) continue;
      if (await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f;
    }
    await sleep(500);
  }
  if (!frame) throw new Error("Cogic webview not found");
  await frame.locator(".projectPicker", { hasText: path.basename(FILE) }).waitFor({ timeout: 60_000 });
  await sleep(1500);
  if (process.env.WIDE !== "0") {
    // A larger canvas: maximize the Cogic editor group and hide the Inspector (same for both renderers).
    await page.keyboard.press("Control+Shift+P");
    const input = page.locator(".quick-input-widget input.input");
    await input.waitFor({ state: "visible" });
    await input.fill(">View: Toggle Maximize Editor Group");
    await page.locator(".quick-input-list .monaco-list-row", { hasText: "Maximize Editor Group" }).first().waitFor({ timeout: 20_000 }).catch(() => {});
    await sleep(300);
    await page.keyboard.press("Enter");
    await sleep(1200);
    const hide = frame.locator('button[title="Hide Inspector (I)"]');
    if (await hide.count()) await hide.first().click();
    await sleep(800);
  }
}

/** What is on screen, renderer-independent. */
async function canvasState() {
  return exp(() => {
    const webgl = document.querySelector(".cgWebgl");
    const debug = window.__cogicWebglDebug;
    if (webgl && debug) {
      const g = debug.geometry();
      const s = window.__cogicWebglStats;
      return { renderer: "webgl", ready: true, nodes: g.nodes.length, collapsed: g.nodes.filter((n) => n.collapsed).length, badges: g.badges.length, viewport: g.viewport, frames: s.frames, visibleNodes: s.visibleNodes, drawCalls: s.lastDrawCalls, stats: JSON.parse(JSON.stringify(s)) };
    }
    const vp = document.querySelector(".react-flow__viewport");
    if (!vp) return { renderer: webgl ? "webgl" : "none", ready: false };
    const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)\s*scale\(([-\d.]+)\)/.exec(vp.style.transform);
    return {
      renderer: "reactflow",
      ready: true,
      nodes: document.querySelectorAll(".react-flow__node").length,
      collapsed: document.querySelectorAll(".cgGroup--collapsed, .cgFolder--collapsed").length,
      badges: document.querySelectorAll(".cgAggregateBadge").length,
      domEdges: document.querySelectorAll(".react-flow__edge").length,
      domElements: document.querySelectorAll(".canvasFlow *").length,
      viewport: m ? { x: Number(m[1]), y: Number(m[2]), zoom: Number(m[3]) } : null,
    };
  });
}

async function waitRenderer(r, timeout = 60_000) {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < timeout) {
    const s = await canvasState().catch((e) => ({ error: String(e) }));
    last = s;
    if (s?.ready && s.renderer === r && (s.nodes ?? 0) > 0) return s;
    await sleep(250);
  }
  throw new Error(`renderer ${r} not ready: ${JSON.stringify(last).slice(0, 600)}`);
}

/** Waits until two reads 700 ms apart agree (viewport, counts and, for WebGL, no new frames). */
async function settle(timeout = 30_000) {
  const t0 = Date.now();
  let prev = "";
  while (Date.now() - t0 < timeout) {
    const s = await canvasState();
    const sig = JSON.stringify([s.renderer, s.nodes, s.collapsed, s.badges, s.viewport, s.frames]);
    if (sig === prev) return s;
    prev = sig;
    await sleep(700);
  }
  return canvasState();
}

async function paneBox() {
  return frame.locator(".canvasFlow").boundingBox();
}

/** Page offset of the webview's own coordinates (debug geometry is in frame coordinates). */
async function frameOffset() {
  const b = await paneBox();
  const r = await exp(() => document.querySelector(".canvasFlow").getBoundingClientRect().toJSON());
  return { dx: b.x - r.x, dy: b.y - r.y };
}

async function clickFit() {
  await frame.locator('button[title="Fit Graph"]').click();
  await sleep(900);
}

/** Expand every collapsed folder and file group through its header, like a user. Returns per-click timings. */
async function expandAll(renderer) {
  const clicks = [];
  for (let i = 0; i < 400; i++) {
    await clickFit();
    let target = null;
    if (renderer === "webgl") {
      const g = await exp(() => window.__cogicWebglDebug.geometry());
      const o = await frameOffset();
      const c = g.nodes.find((n) => n.collapsed && n.header);
      if (c) target = { x: o.dx + c.header.x + c.header.w / 2, y: o.dy + c.header.y + c.header.h / 2, id: c.id };
    } else {
      const h = frame.locator(".cgFolder--collapsed .cgFolderHeader, .cgGroup--collapsed .cgGroupHeader").first();
      if (await h.count()) {
        const b = await h.boundingBox();
        if (b) target = { x: b.x + b.width / 2, y: b.y + b.height / 2, id: await h.innerText() };
      }
    }
    if (!target) break;
    const t0 = Date.now();
    // In-page recorder: click (pointerup) -> first animation frame after the collapsed count changed, plus
    // the frame gaps and long tasks in that window.
    await exp(() => {
      const count = () => (window.__cogicWebglStats ? window.__cogicWebglStats.collapsed : document.querySelectorAll(".cgGroup--collapsed, .cgFolder--collapsed").length);
      const rec = { start: 0, changedAt: 0, frameAt: 0, gaps: [], long: [], before: count(), last: 0, on: true };
      window.__p16expand = rec;
      document.addEventListener("pointerup", () => { rec.start = performance.now(); rec.last = rec.start; }, { capture: true, once: true });
      try {
        rec.obs = new PerformanceObserver((l) => l.getEntries().forEach((e) => rec.long.push(e.duration)));
        rec.obs.observe({ type: "longtask", buffered: false });
      } catch { rec.obs = null; }
      const tick = (t) => {
        if (!rec.on) return;
        if (rec.start) {
          rec.gaps.push(t - rec.last);
          rec.last = t;
          if (!rec.changedAt && count() !== rec.before) rec.changedAt = t;
          else if (rec.changedAt && !rec.frameAt) rec.frameAt = t;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.mouse.click(target.x, target.y);
    for (let k = 0; k < 600; k++) {
      await sleep(100);
      if (await exp(() => Boolean(window.__p16expand.frameAt))) break;
    }
    await sleep(1500);
    const rec = await exp(() => {
      const r = window.__p16expand;
      r.on = false;
      r.obs?.disconnect();
      return { start: r.start, changedAt: r.changedAt, frameAt: r.frameAt, gaps: r.gaps, long: r.long };
    });
    const settled = await settle(20_000);
    clicks.push({
      id: String(target.id).slice(0, 60),
      clickToFrameMs: rec.frameAt ? Math.round((rec.frameAt - rec.start) * 10) / 10 : null,
      maxGapMs: rec.gaps.length ? Math.round(Math.max(...rec.gaps) * 10) / 10 : null,
      longTaskMs: Math.round(rec.long.reduce((a, b) => a + b, 0)),
      wallMs: Date.now() - t0,
      nodes: settled.nodes,
    });
  }
  return clicks;
}

// ---- measurement helpers (P15 method: rAF gaps, long tasks, heap, process working sets)
async function measure(act) {
  await exp(() => {
    const rec = { gaps: [], long: [], last: performance.now(), on: true };
    window.__p16rec = rec;
    const tick = (t) => {
      if (!rec.on) return;
      rec.gaps.push(t - rec.last);
      rec.last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame((t) => { rec.last = t; requestAnimationFrame(tick); });
    try {
      rec.observer = new PerformanceObserver((list) => list.getEntries().forEach((e) => rec.long.push(e.duration)));
      rec.observer.observe({ type: "longtask", buffered: false });
    } catch { rec.observer = null; }
  });
  await sleep(100);
  const vpBefore = (await canvasState()).viewport;
  await act();
  await sleep(150);
  const vpAfter = (await canvasState()).viewport;
  const s = await exp(() => {
    const rec = window.__p16rec;
    rec.on = false;
    rec.observer?.disconnect();
    return { gaps: rec.gaps.slice(1), long: rec.long };
  });
  return { ...summarize(s), viewportMoved: JSON.stringify(vpBefore) !== JSON.stringify(vpAfter), vpBefore, vpAfter };
}

const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b);
  return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] * 10) / 10 : null;
};
function summarize(m) {
  const total = m.gaps.reduce((a, b) => a + b, 0);
  return {
    frames: m.gaps.length,
    fps: total ? Math.round((m.gaps.length / total) * 1000 * 10) / 10 : null,
    p50: pct(m.gaps, 50), p95: pct(m.gaps, 95), p99: pct(m.gaps, 99), max: pct(m.gaps, 100),
    over50: m.gaps.filter((g) => g > 50).length,
    longTasks: m.long.length,
    longTaskMs: Math.round(m.long.reduce((a, b) => a + b, 0)),
  };
}

async function memory() {
  const heap = await exp(() => (performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null));
  const metrics = await app.evaluate(({ app: a }) => a.getAppMetrics().map((m) => ({ type: m.type, ws: m.memory.workingSetSize, peak: m.memory.peakWorkingSetSize, name: m.name ?? null, serviceName: m.serviceName ?? null })));
  const sum = (f) => Math.round(metrics.filter(f).reduce((s, m) => s + m.ws, 0) / 1024);
  return {
    heapMB: heap ? Math.round(heap.used / 1048576) : null,
    renderersMB: sum((m) => m.type === "Tab" || m.type === "Renderer"),
    gpuMB: sum((m) => m.type === "GPU"),
    allMB: sum(() => true),
    gpuPeakMB: Math.round(metrics.filter((m) => m.type === "GPU").reduce((s, m) => s + (m.peak ?? 0), 0) / 1024),
  };
}

/** A point on the pane not covered by a code node (a drag there pans in both renderers). */
async function panStart() {
  const box = await paneBox();
  const cands = [];
  for (let fy = 0.3; fy <= 0.7; fy += 0.05) for (let fx = 0.25; fx <= 0.75; fx += 0.05) cands.push({ x: box.x + box.width * fx, y: box.y + box.height * fy });
  const state = await canvasState();
  if (state.renderer === "webgl") {
    const g = await exp(() => window.__cogicWebglDebug.geometry());
    const o = await frameOffset();
    const codes = g.nodes.filter((n) => n.kind === "code").map((n) => ({ x: n.rect.x + o.dx, y: n.rect.y + o.dy, w: n.rect.w, h: n.rect.h }));
    const free = cands.find((p) => !codes.some((r) => p.x >= r.x - 4 && p.x <= r.x + r.w + 4 && p.y >= r.y - 4 && p.y <= r.y + r.h + 4));
    return free ?? cands[0];
  }
  const o = await frameOffset();
  for (const p of cands) {
    const onNode = await exp(({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest(".react-flow__node-code, .cgGroupHeader, .cgFolderHeader, .cgAggregateBadge, .canvasOverlay")), { x: p.x - o.dx, y: p.y - o.dy });
    if (!onNode) return p;
  }
  return cands[0];
}

async function pan() {
  const c = await panStart();
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  const steps = Math.round(PAN_MS / 16);
  const t0 = Date.now();
  for (let i = 1; i <= steps; i++) {
    const a = (2 * Math.PI * i) / steps;
    await page.mouse.move(c.x - 200 + 200 * Math.cos(a), c.y + 120 * Math.sin(a));
    const wait = t0 + i * 16 - Date.now();
    if (wait > 0) await sleep(wait);
  }
  await page.mouse.up();
}

async function wheelSweep() {
  const c = await panStart();
  await page.mouse.move(c.x, c.y);
  for (const dy of [...Array(12).fill(-120), ...Array(12).fill(120)]) {
    await page.mouse.wheel(0, dy);
    await sleep(60);
  }
}

async function generate() {
  const before = pipeline().filter((r) => r.event === "pipeline.canvas.twoAnimationFrames").length;
  const t0 = Date.now();
  await frame.locator("button", { hasText: /^\s*Generate\s*$/ }).first().click();
  for (let i = 0; i < 1800; i++) {
    if (aborted) throw new Error("memory guard fired");
    if (pipeline().filter((r) => r.event === "pipeline.canvas.twoAnimationFrames").length > before) break;
    await sleep(250);
  }
  await settle(60_000);
  return Date.now() - t0;
}

/** Pipeline timings of the last completed request: analysis vs. webview vs. canvas. */
function lastRequestTimings() {
  const rows = pipeline();
  const frames = rows.filter((r) => r.event === "pipeline.canvas.twoAnimationFrames");
  const last = frames.at(-1);
  if (!last) return null;
  const id = last.requestId;
  const of = (ev) => rows.filter((r) => r.requestId === id && r.event === ev).at(-1);
  const sent = of("pipeline.request.sent");
  const received = of("pipeline.result.received");
  const commit = of("pipeline.canvas.commit");
  const w = (r) => r?.webview ?? r?.detail ?? null;
  const ms = (a, b) => (w(a) && w(b) ? Math.round((w(b).monotonicMs - w(a).monotonicMs) * 10) / 10 : null);
  return {
    requestId: id,
    analysisAndTransferMs: ms(sent, received),
    receiveToCommitMs: ms(received, commit),
    commitToFramesMs: ms(commit, last),
    receiveToFirstFrameMs: ms(received, last),
    layoutMs: commit ? { nodes: w(commit).nodesMs, drawnEdges: w(commit).drawnEdgesMs, edges: w(commit).edgesMs } : null,
    flowNodes: w(commit)?.flowNodes, flowEdges: w(commit)?.flowEdges,
    graphNodes: w(commit)?.graphNodes, graphEdges: w(commit)?.graphEdges,
  };
}

async function shot(name) {
  const file = path.join(OUT, `${name}.png`);
  await frame.locator(".canvasFlow").screenshot({ path: file });
  return file;
}

try {
  await setup();
  await frame.locator('select[aria-label="Graph depth"]').selectOption(DEPTH);
  await sleep(800);
  if (MODE === "visual") {
    const gen = await generate();
    log(`generated in ${gen} ms`);
    let s = await waitRenderer("reactflow");
    if (process.env.EXPAND_ALL === "1") result.expand = await expandAll("reactflow");
    if (process.env.SELECT) {
      await clickFit();
      const node = frame.locator(".react-flow__node-code", { hasText: process.env.SELECT }).first();
      await node.click();
      await sleep(1500);
      log("selected", process.env.SELECT);
      if (process.env.FOCUS === "1") {
        await frame.locator('button[data-focus-state]').first().click().catch(() => {});
        await sleep(1200);
      }
    }
    const views = (process.env.VIEWS ?? "fit,in3").split(",");
    for (const view of views) {
      for (const r of ["reactflow", "webgl"]) {
        writeRenderer(r);
        await waitRenderer(r);
        await sleep(600);
        await clickFit();
        const n = view === "fit" ? 0 : Number(view.replace("in", ""));
        for (let i = 0; i < n; i++) {
          await frame.locator('button[title="Zoom in"]').click();
          await sleep(120);
        }
        s = await settle();
        const file = await shot(`${view}-${r}`);
        result.runs.push({ view, renderer: r, state: s, file });
        log(view, r, JSON.stringify(s.viewport), `nodes=${s.nodes} badges=${s.badges}`);
        save();
      }
    }
  } else {
    const run = { renderer: RENDERER };
    const phase = async (name) => {
      await clickFit();
      const state = await settle();
      const out = { state, memBefore: await memory() };
      out.idle = await measure(() => sleep(2000));
      out.pan = await measure(pan);
      out.wheel = await measure(wheelSweep);
      await clickFit();
      await settle();
      for (let i = 0; i < 6; i++) { await frame.locator('button[title="Zoom in"]').click(); await sleep(150); }
      out.zoomedState = await settle();
      out.panZoomed = await measure(pan);
      out.memAfter = await memory();
      out.webgl = (await canvasState()).stats ?? null;
      run[name] = out;
      save();
      log(name, `pan p95=${out.pan.p95} p99=${out.pan.p99} moved=${out.pan.viewportMoved} wheel p95=${out.wheel.p95} panZoomed p95=${out.panZoomed.p95} heap=${out.memAfter.heapMB} gpu=${out.memAfter.gpuMB}`);
    };
    run.memStart = await memory();
    run.cold = { wallMs: await generate(), timings: lastRequestTimings(), state: await settle(), mem: await memory() };
    log("cold", JSON.stringify(run.cold.timings));
    result.runs.push(run);
    await phase("default");
    if (process.env.EXPAND_ALL === "1") {
      await clickFit();
      const t0 = Date.now();
      run.expand = { clicks: await expandAll(RENDERER) };
      run.expand.totalMs = Date.now() - t0;
      run.expand.state = await settle();
      run.expand.mem = await memory();
      run.expand.sumClickToFrameMs = Math.round(run.expand.clicks.reduce((a, c) => a + (c.clickToFrameMs ?? 0), 0));
      run.expand.longTaskMs = run.expand.clicks.reduce((a, c) => a + c.longTaskMs, 0);
      log("expanded", run.expand.clicks.length, "clicks", `sum click->frame ${run.expand.sumClickToFrameMs} ms`, `nodes=${run.expand.state.nodes}`);
      await phase("expanded");
    }
    if (process.env.WARM === "1") {
      run.warm = { wallMs: await generate(), timings: lastRequestTimings(), mem: await memory() };
      log("warm", JSON.stringify(run.warm.timings));
    }
    const cycles = Number(process.env.CYCLES ?? 0);
    run.cycles = [];
    for (let i = 0; i < cycles; i++) {
      await generate();
      await sleep(3000);
      run.cycles.push(await memory());
    }
    run.minFreeMiB = minFree;
    save();
    await shot(`perf-${RENDERER}`);
  }
  result.minFreeMiB = minFree;
  result.ok = !aborted;
} catch (error) {
  result.error = String(error?.stack ?? error);
  log("ERROR", result.error);
  try { await page?.screenshot({ path: path.join(OUT, "error.png") }); } catch { /* ignore */ }
} finally {
  save();
  clearInterval(guard);
  await app.close().catch(() => {});
}
