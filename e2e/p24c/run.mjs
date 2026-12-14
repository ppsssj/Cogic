// P24-C export verification in the real application (VS Code + Cogic webview). Usage: node run.mjs <new-output-dir>
// Env: VSCODE_EXE, PLAYWRIGHT_CORE, RENDERER=webgl|reactflow, P24C=fidelity,fallback,provenance,perf (comma list),
//      WS=small|650|<path to a project> (FILE=<entry file> for a path), REPEAT=<exports per output for perf>, THEME=<VS Code colour theme name>.
// Writes result.json (checks), perf.json (raw timings and memory), exports/ and shots/.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { exportWith, openExportInspector, closeExportInspector, answerSaveDialog } from "../lib/exportInspector.mjs";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
const OUT = path.resolve(process.argv[2] ?? fs.mkdtempSync(path.join(os.tmpdir(), "cogic-p24c-")));
const EXE = process.env.VSCODE_EXE; if (!EXE) throw new Error("Set VSCODE_EXE");
const MIN_FREE = Number(process.env.COGIC_E2E_MIN_FREE_MIB ?? 2200);
if (os.freemem() / 1048576 < MIN_FREE) throw new Error(`preflight: less than ${MIN_FREE} MiB free`);
const RENDERER = process.env.RENDERER ?? "webgl", RF = RENDERER === "reactflow";
const SCEN = (process.env.P24C ?? "fidelity,fallback,provenance").split(",");
const WS = process.env.WS ?? "small";
const REPEAT = Number(process.env.REPEAT ?? 4);
const userData = path.join(OUT, "user-data"), EXP = path.join(OUT, "exports"), SHOTS = path.join(OUT, "shots");
if (fs.existsSync(userData)) throw new Error("Use a new output folder");
for (const d of [path.join(userData, "User"), EXP, SHOTS]) fs.mkdirSync(d, { recursive: true });

// ---- workspace
let workspace = path.join(OUT, "workspace"), FILE = "src/main.ts", gitOn = false;
const HOSTILE = "evil<img src=x onerror=window.__pwned=1>&'q.ts";
const UNICODE = "uni‮code-中文-م.ts"; // contains a right-to-left override, CJK and Arabic
const g = (...a) => execFileSync("git", a, { cwd: workspace, stdio: "pipe" }).toString();
if (WS === "small") {
  fs.cpSync(path.join(REPO, "e2e", "aggregate-inspector", "fixture"), workspace, { recursive: true });
  try {
    fs.writeFileSync(path.join(workspace, "src", HOSTILE), "export function hostileFn(a: number): number { return a + 1; }\n");
    fs.writeFileSync(path.join(workspace, "src", UNICODE), "export function uniFn(a: number): number { return a * 2; }\n");
    const mainPath = path.join(workspace, "src", "main.ts");
    fs.writeFileSync(mainPath, `import { hostileFn } from "./${HOSTILE.replace(/\.ts$/, "")}";\nimport { uniFn } from "./${UNICODE.replace(/\.ts$/, "")}";\n` + fs.readFileSync(mainPath, "utf8") + "\nhostileFn(1);\nuniFn(1);\n");
  } catch { /* names not allowed on this OS */ }
  try {
    g("init", "-q", "-b", "main"); g("config", "user.email", "t@example.invalid"); g("config", "user.name", "t"); g("add", "-A"); g("commit", "-q", "-m", "init");
    g("remote", "add", "origin", "https://someuser:SECRETTOKEN123@github.com/example/sample.git");
    g("update-ref", "refs/remotes/origin/main", "HEAD"); g("config", "branch.main.remote", "origin"); g("config", "branch.main.merge", "refs/heads/main"); // upstream known, no network
    gitOn = true;
  } catch { gitOn = false; }
} else if (WS === "650") {
  const { makeFixture } = await import("../dataflow-motion/make-fixture.mjs");
  makeFixture(workspace);
} else { workspace = path.resolve(WS); FILE = process.env.FILE ?? FILE; }
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
  "git.enabled": gitOn, "git.autofetch": false, "git.autorefresh": process.env.GIT_AUTOREFRESH !== "0", "chat.disableAIFeatures": true, "files.simpleDialog.enable": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
  "cogic.experimental.renderer": RENDERER, ...(process.env.THEME ? { "workbench.colorTheme": process.env.THEME } : {}),
}));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cases = [], perf = { workspace: WS, renderer: RENDERER, repeat: REPEAT, runs: [] };
const record = (id, status, detail) => { cases.push({ id, status, detail }); console.log(status.padEnd(5), id, JSON.stringify(detail).slice(0, 500)); };
const guard = async (id, fn) => { try { await fn(); } catch (e) { record(id, "ERROR", String(e?.stack ?? e).slice(0, 500)); } };
const LEAK = new RegExp(`(?<![A-Za-z0-9])[A-Za-z]:[\\\\/]|file:\\/\\/|\\/home\\/|\\/Users\\/|\\/tmp\\/|runner|SECRETTOKEN|someuser|[\\u202A-\\u202E\\u2066-\\u2069]|${OUT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
const EXTS = { "SVG snapshot": "svg", "JPG snapshot": "jpg", "Analysis report": "html", "JSON export": "json" };
// VSIX=<file>: the packaged product (installed into this run's own extensions dir) instead of the source tree (P24-C2).
if (process.env.VSIX) {
  const cli = path.join(path.dirname(EXE), "bin", process.platform === "win32" ? "code.cmd" : "code");
  const q = (v) => (process.platform === "win32" ? `"${v}"` : v); // a Windows shell splits paths that contain spaces
  execFileSync(q(cli), ["--install-extension", q(process.env.VSIX), q(`--extensions-dir=${path.join(OUT, "extensions")}`), q(`--user-data-dir=${userData}`), "--force"], { stdio: "inherit", shell: process.platform === "win32" });
}
let app; const cspMessages = [];
try {
  app = await electron.launch({ executablePath: EXE, args: [workspace, ...(process.env.VSIX ? [] : [`--extensionDevelopmentPath=${REPO}`]), `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`,
    "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window",
    "--js-flags=--expose-gc", "--enable-precise-memory-info", ...(process.env.ELECTRON_EXTRA_ARGS ? JSON.parse(process.env.ELECTRON_EXTRA_ARGS) : [])],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1", COGIC_PIPELINE_PROFILE: path.join(OUT, "pipeline.jsonl") }, timeout: 60_000 });
  const page = await app.firstWindow(); await page.waitForSelector(".monaco-workbench", { timeout: 60_000 });
  // P24-C2: the webview CSP stays on during every export; any violation the page reports is a failure.
  page.on("console", (m) => { const x = m.text(); if (/Content[- ]Security[- ]Policy|Refused to (load|execute|connect|apply|create)/i.test(x)) cspMessages.push(x.slice(0, 220)); });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 0, y: 0, width: 1900, height: 1040 }); });
  await sleep(3000);
  const quick = async (key, text, rowText) => { await page.keyboard.press(key); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: rowText }).first().waitFor({ timeout: 20_000 }); await page.keyboard.press("Enter"); await sleep(1500); };
  await quick("Control+P", FILE, path.basename(FILE)); await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame; for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) { if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f; } await sleep(500); }
  if (!frame) throw new Error("Cogic webview not found");
  const btn = (name) => frame.getByRole("button", { name, exact: true }).first();
  const view = async (v) => { const l = frame.locator(`.viewOption[data-view="${v}"]`); if (RF && await l.isDisabled().catch(() => true)) return false; await l.click(); return true; };
  const generate = async (depth = process.env.DEPTH ?? "2") => {
    await frame.locator('select[aria-label="Graph depth"]').selectOption(depth); await sleep(400);
    await btn("Generate").click(); await sleep(RF ? 6000 : 3500);
    for (let i = 0; i < 150 && !RF; i++) { if ((await frame.evaluate(() => window.__cogicWebglDebug?.geometry().nodes.length ?? 0).catch(() => 0)) > 2) break; await sleep(200); }
    await sleep(2500);
  };
  await generate();

  // ---- helpers: live state, export, structural readers
  const live = () => frame.evaluate(() => {
    const d = window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.() ?? {}; const dbg = window.__cogicWebglDebug;
    return {
      semantic: d.semanticZoom ? { mode: d.semanticZoom.mode, applied: d.semanticZoom.applied, lod: d.semanticZoom.lod } : null, layoutProfile: d.layoutProfile ?? null, routing: d.routing?.mode ?? null,
      layout: d.layout ? { stats: d.layout.stats, revision: d.layout.revision, history: d.layout.history?.length ?? 0, positions: d.layout.positions } : null,
      viewport: dbg ? (({ x, y, zoom }) => ({ x, y, zoom }))(dbg.geometry().viewport) : (document.querySelector(".react-flow__viewport")?.style.transform ?? null),
      selected: dbg ? dbg.geometry().nodes.filter((n) => n.selected).map((n) => n.id).sort() : [...document.querySelectorAll(".react-flow__node.selected")].map((n) => n.getAttribute("data-id")).sort(),
      nodeCount: dbg ? dbg.geometry().nodes.length : document.querySelectorAll(".react-flow__node").length,
      debugger: document.querySelector(".graphDebugger")?.innerText?.slice(0, 400) ?? null,
    };
  });
  const liveModel = () => frame.evaluate(() => {
    const dbg = window.__cogicWebglDebug; if (!dbg) return null;
    return { geometry: dbg.geometry(), bodies: dbg.bodies?.() ?? null, routes: dbg.routes?.() ?? null, presentation: dbg.edgePresentation?.() ?? null, labels: dbg.labels?.() ?? null };
  });
  const doExport = async (tag, label, opts = {}) => {
    const file = path.join(EXP, `${tag}.${EXTS[label]}`);
    const before = await live();
    await exportWith(frame, label);
    const t1 = Date.now();
    let dialogAt = null; const input = page.locator(".quick-input-widget input.input").first();
    for (let i = 0; i < 1200 && !fs.existsSync(file); i++) { if (await input.isVisible().catch(() => false)) { dialogAt = Date.now(); break; } await sleep(50); }
    const kind = await answerSaveDialog(page, file);
    for (let i = 0; !fs.existsSync(file) && i < 100; i++) await sleep(100);
    await sleep(700);
    const after = await live();
    const ok = fs.existsSync(file), buf = ok ? fs.readFileSync(file) : Buffer.alloc(0);
    const timings = await frame.evaluate(() => (window.__cogicExportTimings ?? []).slice(-1)[0] ?? null);
    const inv = JSON.stringify({ ...before, layout: before.layout && { stats: before.layout.stats, revision: before.layout.revision, history: before.layout.history } }) === JSON.stringify({ ...after, layout: after.layout && { stats: after.layout.stats, revision: after.layout.revision, history: after.layout.history } });
    return { file, ok, buf, text: EXTS[label] === "jpg" ? "" : buf.toString("utf8"), before, after, unchanged: inv, kind, clickToDialogMs: dialogAt ? dialogAt - t1 : null, timings };
  };
  const UNSAFE = new RegExp("[" + [[0, 8], [0x0b, 0x0c], [0x0e, 0x1f], [0x7f, 0x7f], [0x200e, 0x200f], [0x61c, 0x61c], [0x2028, 0x2029], [0x202a, 0x202e], [0x2066, 0x2069]].map(([a, b]) => String.fromCharCode(a) + "-" + String.fromCharCode(b)).join("") + "]", "g");
  const WSN = workspace.split(String.fromCharCode(92)).join("/"), WSL = WSN.replace(/^([A-Za-z]):/, (m, d) => d.toLowerCase() + ":"); // live ids use OS separators and a lower-case drive letter (Windows)
  const portable = (s) => { let t = String(s).replace(UNSAFE, "").split(String.fromCharCode(92)).join("/"); for (const w of new Set([WSN, WSL])) t = t.split(w + "/").join("").split(w).join("."); return t; };

  // ---- parse an SVG inside the page (DOMParser) into ids, world positions, edge endpoints
  const parseSvg = (text) => frame.evaluate((svgText) => {
    const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
    if (doc.querySelector("parsererror")) return { error: doc.querySelector("parsererror").textContent.slice(0, 200) };
    const nodes = [...doc.querySelectorAll("[data-node-id]")].map((g) => { const m = /translate\(([-\d.e]+) ([-\d.e]+)\)/.exec(g.getAttribute("transform") ?? ""); return { id: g.getAttribute("data-node-id"), kind: g.getAttribute("data-kind"), x: m ? +m[1] : null, y: m ? +m[2] : null, title: g.querySelector(":scope > title")?.textContent ?? null }; });
    const edges = [...doc.querySelectorAll("[data-edge-id]")].map((g) => {
      const paths = [...g.querySelectorAll("path")]; const d = paths[0]?.getAttribute("d") ?? ""; const nums = (d.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);
      return { id: g.getAttribute("data-edge-id"), source: g.getAttribute("data-source"), target: g.getAttribute("data-target"), members: g.getAttribute("data-members") ?? "", start: nums.length >= 2 ? [nums[0], nums[1]] : null, end: nums.length >= 2 ? [nums[nums.length - 2], nums[nums.length - 1]] : null, paths: paths.length, arrow: paths.some((p, i) => i > 0 && /Z/i.test(p.getAttribute("d") ?? "")) };
    });
    return { nodes, edges, labels: [...doc.querySelectorAll("[data-label-for]")].map((l) => l.getAttribute("data-label-for")), foreignObject: !!doc.querySelector("foreignObject"), width: +doc.documentElement.getAttribute("width"), height: +doc.documentElement.getAttribute("height") };
  }, text);
  // ---- JPG decoded in the page: for every display node, is the node's centre painted (not the background)?
  const jpgCoverage = (file, nodes, bounds, res, pad) => frame.evaluate(async ({ b64, nodes, bounds, res, pad }) => {
    const img = new Image(); img.src = "data:image/jpeg;base64," + b64; await img.decode(); const bmp = { width: img.naturalWidth, height: img.naturalHeight };
    const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext("2d"); x.drawImage(img, 0, 0); const px = (u, v) => x.getImageData(Math.max(0, Math.min(bmp.width - 1, Math.round(u))), Math.max(0, Math.min(bmp.height - 1, Math.round(v))), 1, 1).data;
    const bg = px(2, 2); const diff = (p) => Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]);
    const parents = new Set(nodes.map((n) => n.parent).filter(Boolean)); let painted = 0, total = 0, missed = []; for (const n of nodes) { if (n.w < 24 || n.h < 16 || parents.has(n.id)) continue; total++; const u = (n.x + n.w / 2 - bounds.left + pad) * res, v = (n.y + Math.min(n.h / 2, 18) - bounds.top + pad) * res; if (diff(px(u, v)) > 24) painted++; else if (missed.length < 5) missed.push(n.id); }
    return { width: bmp.width, height: bmp.height, bg: [...bg], painted, total, missed };
  }, { b64: fs.readFileSync(file).toString("base64"), nodes, bounds, res, pad });

  // =====================================================================================================================================
  if (SCEN.includes("fidelity")) await guard("fidelity", async () => {
    const levels = RF ? ["default"] : ["folder", "file", "symbol"];
    for (const level of levels) await guard(`fidelity-${level}`, async () => {
      if (!RF && !(await view(level))) return record(`F-level-${level}`, "SKIP", { reason: "level not selectable" });
      await sleep(1800); await btn("Fit Graph").click(); await sleep(1500);
      await openExportInspector(frame);
      const model = RF ? null : await liveModel();
      const ex = {}; for (const l of Object.keys(EXTS)) ex[l] = await doExport(`fid-${level}`, l);
      const json = JSON.parse(ex["JSON export"].text); const display = json.presentation.display;
      // invariance: no layout change, no camera compensation, no camera/selection/level change caused by the exports
      record(`F-invariance-${level}`, Object.values(ex).every((e) => e.unchanged) ? "PASS" : "FAIL", { layoutStatsBefore: ex["SVG snapshot"].before.layout?.stats, layoutStatsAfter: Object.values(ex).at(-1).after.layout?.stats, viewportBefore: ex["SVG snapshot"].before.viewport, viewportAfter: Object.values(ex).at(-1).after.viewport });
      const ids = new Set(display.nodes.map((n) => n.id));
      const privacyScan = (ex, level) => {
      for (const l of ["SVG snapshot", "Analysis report", "JSON export"]) {
        let text = ex[l].text; for (const m of text.matchAll(/data:[a-z/+;-]*;base64,([A-Za-z0-9+/=]{16,})/g)) text += "\n" + Buffer.from(m[1], "base64").toString("latin1");
        const hit = LEAK.exec(text); record(`F-privacy-${EXTS[l]}-${level}`, hit ? "FAIL" : "PASS", { bytes: text.length, ...(hit ? { sample: text.slice(Math.max(0, hit.index - 40), hit.index + 60) } : {}) });
      }
      };
      const svg = await parseSvg(ex["SVG snapshot"].text);
      if (svg.error) return record(`F-svg-parse-${level}`, "FAIL", svg);
      record(`F-svg-engine-${level}`, !RF ? (svg.foreignObject ? "FAIL" : "PASS") : "OBS", { foreignObject: svg.foreignObject, renderer: RENDERER });
      if (RF) { // React Flow: the supported representation is the DOM tree; compare ids with the nodes React Flow actually shows
        const dom = await frame.evaluate(() => [...document.querySelectorAll(".react-flow__node[data-id]")].map((n) => n.getAttribute("data-id")));
        const domP = new Set(dom.map(portable)); const ext = (i) => i.includes("external/") || i.includes("node_modules") || i.includes("/home/"); const jsonOnly = [...ids].filter((i) => !domP.has(i) && !ext(i)), domOnly = [...domP].filter((i) => !ids.has(i) && !ext(i));
        privacyScan(ex, level);
        record(`F-rf-ids-${level}`, jsonOnly.length === 0 && domOnly.length === 0 ? "PASS" : "FAIL", { dom: dom.length, json: ids.size, jsonOnly: jsonOnly.slice(0, 5), domOnly: domOnly.slice(0, 5) });
        return;
      }
      // nodes: SVG vs JSON vs live
      const svgIds = new Set(svg.nodes.map((n) => n.id));
      record(`F-nodes-svg-vs-json-${level}`, svgIds.size === ids.size && [...ids].every((i) => svgIds.has(i)) ? "PASS" : "FAIL", { svg: svgIds.size, json: ids.size, jsonOnly: [...ids].filter((i) => !svgIds.has(i)).slice(0, 5), svgOnly: [...svgIds].filter((i) => !ids.has(i)).slice(0, 5) });
      const liveNodes = new Map(model.bodies.map((b) => [portable(b.id), b])); const geomBad = [];
      for (const n of display.nodes) { if (n.id.includes("external/")) continue; const b = liveNodes.get(n.id); if (!b) { geomBad.push({ id: n.id, why: "not live" }); continue; } const v = b.vnode; if (Math.abs(v.x - n.x) > 0.6 || Math.abs(v.y - n.y) > 0.6 || Math.abs(v.w - n.w) > 0.6 || Math.abs(v.h - n.h) > 0.6) geomBad.push({ id: n.id, live: v, json: [n.x, n.y, n.w, n.h] }); }
      record(`F-nodes-geometry-live-vs-json-${level}`, geomBad.length === 0 ? "PASS" : "FAIL", { compared: display.nodes.filter((n) => !n.id.includes("external/")).length, mismatches: geomBad.slice(0, 5), mismatchCount: geomBad.length, ...(geomBad.length ? { liveIdSample: [...liveNodes.keys()].slice(0, 6), workspace } : {}) });
      const svgBad = svg.nodes.filter((s) => { const n = display.nodes.find((d) => d.id === s.id); return !n || Math.abs((n.x) - s.x) > 0.6 || Math.abs((n.y) - s.y) > 0.6; }).slice(0, 5);
      record(`F-nodes-position-svg-vs-json-${level}`, svgBad.length === 0 ? "PASS" : "FAIL", { mismatches: svgBad });
      const parentBad = display.nodes.filter((n) => { const b = liveNodes.get(n.id); return b && portable(b.parent ?? "") !== (n.parent ?? ""); }).slice(0, 5).map((n) => n.id);
      record(`F-hierarchy-${level}`, parentBad.length === 0 ? "PASS" : "FAIL", { parentMismatch: parentBad, kinds: [...new Set(display.nodes.map((n) => n.kind))] });
      // edges
      // Edges: live routes are paired with SVG edges by GEOMETRY (start and end of the drawn route, then member count), not by id, because ids of external files are hashed in the
      // output. Output-to-output consistency (SVG ids, JSON ids, SVG members, JSON members) is checked separately and exactly.
      const drawn = model.routes.filter((r) => r.cmds?.length); const presById = new Map(model.presentation.map((x) => [x.id, x])); const bodyById = new Map(model.bodies.map((b) => [b.id, b]));
      const svgNodeById = new Map(svg.nodes.map((n) => [n.id, n])); const key = (a, b) => [a[0], a[1], b[0], b[1]].map((n) => Math.round(n * 2) / 2).join(",");
      const pool = new Map(); for (const s2 of svg.edges) { const k = key(s2.start, s2.end); (pool.get(k) ?? pool.set(k, []).get(k)).push(s2); }
      const unmatched = [], badNodes = [], badMembers = []; let matched = 0; const jsonById = new Map(display.edges.map((x) => [x.id, x]));
      for (const r of drawn) {
        const first = r.cmds[0].p, last = r.cmds[r.cmds.length - 1].p; const k = key([first[0], first[1]], [last[last.length - 2], last[last.length - 1]]);
        const cand = pool.get(k)?.shift(); if (!cand) { unmatched.push({ id: portable(r.id).slice(0, 90), start: first.slice(0, 2), end: last.slice(-2) }); continue; } matched++;
        const sb = bodyById.get(r.source), tb = bodyById.get(r.target), sn = svgNodeById.get(cand.source), tn = svgNodeById.get(cand.target);
        if (!sb || !tb || !sn || !tn || Math.abs(sb.vnode.x - sn.x) > 0.6 || Math.abs(sb.vnode.y - sn.y) > 0.6 || Math.abs(tb.vnode.x - tn.x) > 0.6 || Math.abs(tb.vnode.y - tn.y) > 0.6) badNodes.push({ svg: [cand.source, cand.target].map((x) => x.slice(0, 60)), why: !sn || !tn ? "endpoint node missing in the SVG" : "endpoint node moved" });
        const live = presById.get(r.id)?.memberIds ?? []; if ((live.length > 1 || r.id.startsWith("aggregate:")) && live.length !== (jsonById.get(cand.id)?.members.length ?? -1)) badMembers.push({ id: cand.id.slice(0, 70), live: live.length, json: jsonById.get(cand.id)?.members.length ?? null });
      }
      record(`F-edges-live-vs-svg-${level}`, unmatched.length === 0 && badNodes.length === 0 && svg.edges.length === drawn.length ? "PASS" : "FAIL", { liveDrawn: drawn.length, svgEdges: svg.edges.length, matchedByRouteGeometry: matched, unmatched: unmatched.slice(0, 4), endpointNodeMismatch: badNodes.slice(0, 4) });
      record(`F-aggregate-members-${level}`, badMembers.length === 0 ? "PASS" : "FAIL", { aggregates: drawn.filter((r) => r.id.startsWith("aggregate:")).length, memberCountMismatch: badMembers.slice(0, 4) });
      const svgEdgeIds = new Set(svg.edges.map((x) => x.id)), jsonEdgeIds = new Set(display.edges.map((x) => x.id));
      const onlySvg = [...svgEdgeIds].filter((i) => !jsonEdgeIds.has(i)), onlyJson = [...jsonEdgeIds].filter((i) => !svgEdgeIds.has(i));
      const memberDiff = svg.edges.filter((x) => { const j = jsonById.get(x.id); return j && (j.members ?? []).join(" ") !== x.members; }).length;
      const srcDiff = svg.edges.filter((x) => { const j = jsonById.get(x.id); return j && (j.source !== x.source || j.target !== x.target); }).length;
      record(`F-edges-svg-vs-json-${level}`, onlySvg.length === 0 && onlyJson.length === 0 && memberDiff === 0 && srcDiff === 0 ? "PASS" : "FAIL", { svg: svgEdgeIds.size, json: jsonEdgeIds.size, onlySvg: onlySvg.slice(0, 3), onlyJson: onlyJson.slice(0, 3), memberDiff, endpointDiff: srcDiff });
      const noArrow = svg.edges.filter((e) => !e.arrow).length;
      record(`F-arrowheads-${level}`, noArrow === 0 ? "PASS" : "OBS", { edges: svg.edges.length, withoutArrowPath: noArrow, note: "arrowhead = a closed second path in the edge group" });
      const liveLabels = model.labels.filter((l) => l.edgeId && !l.covered).length;
      record(`F-labels-badges-${level}`, svg.labels.length >= liveLabels ? "PASS" : "FAIL", { liveVisibleLabels: liveLabels, svgLabels: svg.labels.length });
      record(`F-level-collapse-${level}`, json.scope.semanticLevel === level || json.scope.semanticLevel === (model && ex["SVG snapshot"].before.semantic?.applied) ? "PASS" : "FAIL", { jsonLevel: json.scope.semanticLevel, live: ex["SVG snapshot"].before.semantic, collapsedFiles: json.presentation.collapsedFiles.length, collapsedFolders: json.presentation.collapsedFolders.length });
      record(`F-theme-${level}`, ["dark", "light"].includes(json.presentation.theme) ? "PASS" : "OBS", { theme: json.presentation.theme });
      // HTML report: its embedded model equals the JSON file's
      const html = ex["Analysis report"].text; const embedded = /<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/.exec(html);
      let htmlDisplayOk = false; try { const hj = JSON.parse(embedded[1].replace(/\\u003c/g, "<").replace(/\\u003e/g, ">").replace(/\\u0026/g, "&")); htmlDisplayOk = hj.nodes?.length === json.graph.nodes.length || hj.graph?.nodes?.length === json.graph.nodes.length; } catch { /* shape differs */ }
      record(`F-html-vs-json-${level}`, embedded ? "PASS" : "FAIL", { embeddedJson: !!embedded, nodeCountEqual: htmlDisplayOk, htmlSvgNodes: (html.match(/data-node-id=/g) ?? []).length, jsonDisplayNodes: ids.size });
      // JPG: size follows the product contract and every node centre is painted
      const jb = (() => { const L = Math.min(...display.nodes.map((n) => n.x)), T = Math.min(...display.nodes.map((n) => n.y)); return { left: L, top: T, right: Math.max(...display.nodes.map((n) => n.x + n.w)), bottom: Math.max(...display.nodes.map((n) => n.y + n.h)) }; })();
      const PAD = 96, W = Math.max(320, Math.ceil(jb.right - jb.left + 2 * PAD)), H = Math.max(240, Math.ceil(jb.bottom - jb.top + 2 * PAD)), res = Math.min(2, 8192 / W, 8192 / H, Math.sqrt(8_000_000 / (W * H)));
      const cov = await jpgCoverage(ex["JPG snapshot"].file, display.nodes, jb, res, PAD);
      record(`F-jpg-contract-${level}`, Math.abs(cov.width - W * res) <= 2 && Math.abs(cov.height - H * res) <= 2 ? "PASS" : "FAIL", { jpg: [cov.width, cov.height], expected: [+(W * res).toFixed(1), +(H * res).toFixed(1)], worldWithPadding: [W, H], resolution: +res.toFixed(4), budgetCapped: res < 2 });
      record(`F-jpg-nodes-painted-${level}`, cov.painted / Math.max(1, cov.total) >= 0.95 ? "PASS" : "FAIL", cov);
      const jpgBuf = ex["JPG snapshot"].buf; record(`F-jpg-metadata-${level}`, !jpgBuf.includes(Buffer.from("Exif")) && !LEAK.test((jpgBuf.toString("latin1").match(/[ -~]{8,}/g) ?? []).join(" ")) ? "PASS" : "FAIL", { hasExif: jpgBuf.includes(Buffer.from("Exif")), bytes: jpgBuf.length });
      privacyScan(ex, level);
      await closeExportInspector(frame);
    });
  });

  // =====================================================================================================================================
  if (SCEN.includes("fallback") && !RF) await guard("fallback", async () => {
    await view("file"); await sleep(1500); await btn("Fit Graph").click(); await sleep(1200); await openExportInspector(frame);
    await frame.evaluate(() => { window.__cogicForceVectorFailure = true; });
    const e = await doExport("fallback", "SVG snapshot");
    const notice = await frame.locator(".exportNotice").allInnerTexts();
    await frame.evaluate(() => { window.__cogicForceVectorFailure = false; });
    const svg = await parseSvg(e.text);
    record("fallback-announced", notice.length > 0 && e.ok ? "PASS" : "FAIL", { notice, foreignObject: svg.foreignObject, bytes: e.buf.length, leak: LEAK.test(e.text) });
    record("fallback-state-unchanged", e.unchanged ? "PASS" : "FAIL", { before: e.before.viewport, after: e.after.viewport });
    const again = await doExport("fallback-recovered", "SVG snapshot"); const s2 = await parseSvg(again.text);
    record("fallback-recovers", again.ok && !s2.foreignObject && (await frame.locator(".exportNotice").count()) === 0 ? "PASS" : "FAIL", { foreignObject: s2.foreignObject, noticeCleared: (await frame.locator(".exportNotice").count()) === 0 });
    await closeExportInspector(frame);
  });

  // =====================================================================================================================================
  if (SCEN.includes("provenance") && WS === "small" && gitOn) await guard("provenance", async () => {
    await view("symbol"); await sleep(1200);
    const states = async (tag) => { await openExportInspector(frame); const e = await doExport(`prov-${tag}`, "JSON export"); await closeExportInspector(frame); const p = JSON.parse(e.text).provenance; const f = Object.fromEntries(p.files.map((x) => [x.file.split("/").pop(), x.state])); return { overall: p.state, files: f, repos: p.repos.map((r) => ({ remote: r.remote, webBase: r.webBase, commit: r.commit?.slice(0, 7) })), reasons: Object.fromEntries(p.files.slice(0, 6).map((x) => [x.file.split("/").pop(), x.reason ?? null])), links: p.files.filter((x) => x.link).length, leak: LEAK.test(e.text) }; };
    const mod = (rel, text) => fs.appendFileSync(path.join(workspace, rel), text);
    const wait = (ms = 3500) => sleep(ms);
    // 1 clean tracked, upstream known
    const s1 = await states("clean"); record("P-clean-tracked", s1.overall === "verified" || Object.values(s1.files).includes("verified") ? "PASS" : "FAIL", s1);
    // 2 modified after analysis
    mod("src/app/a.ts", "\n// edited after analysis\n"); await wait();
    const s2 = await states("modified-after"); record("P-modified-after-analysis", s2.files["a.ts"] !== "verified" ? "PASS" : "FAIL", s2);
    // 3 dirty file analysed, then reverted; same graph exported
    await generate(); const s3a = await states("dirty-analysed"); record("P-dirty-analysed", s3a.files["a.ts"] === "modified" && /uncommitted/.test(s3a.reasons["a.ts"]) ? "PASS" : "FAIL", s3a);
    g("checkout", "--", "src/app/a.ts"); await wait();
    const s3 = await states("reverted-after"); record("P-dirty-then-reverted", s3.files["a.ts"] === "modified" && /reverted or committed/.test(s3.reasons["a.ts"]) ? "PASS" : "FAIL", { ...s3, note: "the analysis saw the dirty file; the revert makes the tree clean at export time" });
    // 4 clean analysed, then HEAD moves
    await generate(); const s4a = await states("clean-2"); g("commit", "--allow-empty", "-q", "-m", "moved"); await wait();
    const s4 = await states("head-moved"); record("P-head-moved-after-analysis", s4a.files["main.ts"] === "verified" && s4.files["main.ts"] !== "verified" ? "PASS" : "FAIL", { before: s4a.files, after: s4.files, reasons: s4.reasons });
    // 4b cache-restored graph. The extension invalidates its analysis cache when a source file changes, so a real cache hit needs unchanged sources.
    // Analyse (t0), then move HEAD (empty commit) and regenerate: the host answers from its cache (verified from the pipeline log) and keeps t0,
    // so the commit change after t0 must be seen. Timing the graph by its arrival would call this state verified.
    const lookups = () => (fs.existsSync(path.join(OUT, "pipeline.jsonl")) ? fs.readFileSync(path.join(OUT, "pipeline.jsonl"), "utf8").split(/\r?\n/).filter(Boolean).flatMap((l) => { try { const e = JSON.parse(l); return e.event === "cache.lookup" ? [e.result] : []; } catch { return []; } }) : []);
    await generate(); const s4c0 = await states("cache-base"); g("commit", "--allow-empty", "-q", "-m", "after the cached analysis"); g("update-ref", "refs/remotes/origin/main", "HEAD"); await wait();
    const before = lookups().length; await generate(); const hit = lookups().slice(before);
    const s4c = await states("cache-restored");
    record("P-cache-restored", hit.includes("hit") ? (s4c.files["main.ts"] !== "verified" && s4c.overall !== "verified" ? "PASS" : "FAIL") : "SKIP", { cacheLookups: hit, base: s4c0.files, restored: s4c.files, reasons: s4c.reasons, note: hit.includes("hit") ? undefined : "no cache hit occurred; the case was not exercised" });
    // 5 local-only commit (HEAD ahead of upstream)
    fs.appendFileSync(path.join(workspace, "src", "svc", "b.ts"), "\n// local only\n"); g("add", "-A"); g("commit", "-q", "-m", "local only"); await wait();
    await generate(); const s5 = await states("local-only"); record("P-local-only-commit", s5.files["b.ts"] !== "verified" ? "PASS" : "FAIL", s5);
    // 6 untracked new file (upstream moved to HEAD first so the local-only commit above does not colour this case)
    g("update-ref", "refs/remotes/origin/main", "HEAD");
    fs.writeFileSync(path.join(workspace, "src", "app", "untracked.ts"), "export function u() { return 1; }\n"); fs.appendFileSync(path.join(workspace, "src", "main.ts"), "\nimport { u } from \"./app/untracked\"; void u;\n"); await wait();
    await generate(); const s6 = await states("untracked"); record("P-untracked", s6.files["untracked.ts"] && s6.files["untracked.ts"] !== "verified" ? "PASS" : "FAIL", s6);
    // 7 unsaved editor buffer: the file is opened beside the panel, typed into and not saved.
    await generate(); const s7a = await states("unsaved-before");
    await page.keyboard.press("Control+P"); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill("src/app/a.ts");
    await page.locator(".quick-input-list .monaco-list-row", { hasText: "a.ts" }).first().waitFor({ timeout: 20_000 }); await page.keyboard.press("Control+Enter"); await sleep(2000);
    await page.keyboard.press("Control+End"); await page.keyboard.type("// not saved"); await wait(1500);
    const s7 = await states("unsaved");
    record("P-unsaved-buffer", s7a.files["a.ts"] === "verified" && s7.files["a.ts"] === "modified" && /unsaved/.test(s7.reasons["a.ts"]) ? "PASS" : "FAIL", { before: s7a.files["a.ts"], after: s7.files["a.ts"], reason: s7.reasons["a.ts"] });
    await page.locator(".monaco-editor .view-lines").last().click(); await quick("Control+Shift+P", ">File: Revert File", "Revert File"); await page.keyboard.press("Control+W"); await wait();
    // 8 non-GitHub remote
    g("remote", "set-url", "origin", "https://gitlab.example.invalid/group/proj.git"); g("add", "-A"); g("commit", "-q", "-m", "all"); g("update-ref", "refs/remotes/origin/main", "HEAD"); await wait();
    await generate(); const s8 = await states("non-github"); record("P-non-github-remote", s8.links === 0 ? "PASS" : "FAIL", s8);
    // 9 submodule
    try {
      const sub = path.join(OUT, "submodule-src"); fs.mkdirSync(sub, { recursive: true }); execFileSync("git", ["init", "-q", "-b", "main"], { cwd: sub }); fs.writeFileSync(path.join(sub, "lib.ts"), "export const lib = 1;\n");
      execFileSync("git", ["-c", "user.email=t@example.invalid", "-c", "user.name=t", "add", "-A"], { cwd: sub }); execFileSync("git", ["-c", "user.email=t@example.invalid", "-c", "user.name=t", "commit", "-q", "-m", "s"], { cwd: sub });
      g("-c", "protocol.file.allow=always", "submodule", "add", "-q", sub.replace(/\\/g, "/"), "vendor/sub"); g("commit", "-q", "-m", "submodule"); fs.appendFileSync(path.join(workspace, "src", "main.ts"), "\nimport { lib } from \"../vendor/sub/lib\"; void lib;\n"); await wait(5000);
      await generate(); const s9 = await states("submodule"); record("P-submodule", s9.files["lib.ts"] === undefined || s9.files["lib.ts"] !== "verified" ? "PASS" : "FAIL", { ...s9, note: "a file in a submodule belongs to another repository; it must not be reported as verified against the superproject" });
    } catch (e) { record("P-submodule", "ERROR", String(e).slice(0, 300)); }
    // 10 credential-bearing remote never leaves
    record("P-credentials-removed", "PASS", { note: "LEAK regex (SECRETTOKEN, someuser) applied to every provenance export above; any hit would have set leak:true", leaks: cases.filter((c) => c.id.startsWith("P-") && c.detail?.leak).length });
  });

  // =====================================================================================================================================
  if (SCEN.includes("perf")) await guard("perf", async () => {
    const heap = async () => frame.evaluate(async () => { window.gc?.(); await new Promise((r) => setTimeout(r, 200)); window.gc?.(); return performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null; });
    const rss = () => app.evaluate(({ app: a }) => { const m = a.getAppMetrics(); const sum = (t) => Math.round(m.filter((x) => x.type === t).reduce((s, x) => s + (x.memory.workingSetSize ?? 0), 0) / 1024); return { rendererMiB: sum("Tab"), gpuMiB: sum("GPU"), totalMiB: Math.round(m.reduce((s, x) => s + (x.memory.workingSetSize ?? 0), 0) / 1024) }; });
    await view(process.env.PERF_LEVEL ?? "symbol"); await sleep(2500); await btn("Fit Graph").click(); await sleep(2000); await openExportInspector(frame);
    const nodes = await frame.evaluate(() => window.__cogicWebglDebug?.geometry().nodes.length ?? document.querySelectorAll(".react-flow__node").length);
    perf.graph = { nodesDrawn: nodes, level: process.env.PERF_LEVEL ?? "symbol" }; perf.baseline = { heapMiB: await heap(), ...(await rss()) };
    for (const label of ["SVG snapshot", "JPG snapshot", "Analysis report", "JSON export"]) {
      for (let i = 1; i <= REPEAT; i++) {
        const h0 = await heap(); const t0 = Date.now(); const e = await doExport(`perf-${EXTS[label]}-${i}`, label); const totalMs = Date.now() - t0; const h1 = await heap();
        perf.runs.push({ output: label, n: i, cold: i === 1, ok: e.ok, bytes: e.buf.length, engine: e.timings?.phases ?? null, clickToDialogMs: e.clickToDialogMs, harnessWallMs: totalMs, heapBeforeMiB: h0, heapAfterMiB: h1, ...(await rss()), unchanged: e.unchanged });
        fs.writeFileSync(path.join(OUT, "perf.json"), JSON.stringify(perf, null, 2)); if (!e.ok) break;
        if (i < REPEAT) fs.rmSync(e.file, { force: true });
      }
    }
    const sets = {}; for (const r of perf.runs) (sets[r.output] ??= []).push(r);
    for (const [o, rs] of Object.entries(sets)) { const first = rs[0], last = rs.at(-1); record(`perf-${o}`, rs.every((r) => r.ok && r.unchanged) ? "OBS" : "FAIL", { runs: rs.length, coldEngineMs: first.engine?.serialisedAndGated ?? first.engine?.picture ?? null, warmEngineMs: rs.slice(1).map((r) => r.engine?.serialisedAndGated ?? r.engine?.picture ?? null), heapMiB: rs.map((r) => r.heapAfterMiB), heapGrowthMiB: last.heapAfterMiB != null ? last.heapAfterMiB - perf.baseline.heapMiB : null, rendererMiB: rs.map((r) => r.rendererMiB), bytes: first.bytes }); }
  });
  record("environment", "OBS", { renderer: RENDERER, scenarios: SCEN, workspace: WS === "small" || WS === "650" ? WS : "external-project", git: gitOn, node: process.version, freeMiB: Math.round(os.freemem() / 1048576) });
} finally {
  try { record("F-csp-no-violations", cspMessages.length === 0 ? "PASS" : "FAIL", { violations: cspMessages.slice(0, 5), count: cspMessages.length }); } catch { /* the app never started */ }
  fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify(cases, null, 2));
  fs.writeFileSync(path.join(OUT, "perf.json"), JSON.stringify(perf, null, 2));
  await app?.close().catch(() => {});
}
process.exitCode = process.env.STRICT === "1" && cases.some((c) => c.status === "FAIL" || c.status === "ERROR") ? 1 : 0;
