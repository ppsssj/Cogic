// PIT-02A: replays the toggle()/fit() steps of e2e/aggregate-inspector/run.mjs and records what each step leaves on screen.
// FIT_LOOP=1: only press Fit Graph repeatedly and record each result.
// Usage: VSCODE_EXE=... PLAYWRIGHT_CORE=... RENDERER=reactflow|webgl node diagnose-aggregate.mjs <new-output-dir>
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
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
  "window.commandCenter": false, "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
  "cogic.experimental.renderer": RENDERER, ...JSON.parse(process.env.COGIC_E2E_SETTINGS ?? "{}"),
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const steps = [];
let app, page;
try {
  app = await electron.launch({ executablePath: process.env.VSCODE_EXE, args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`,
    `--extensions-dir=${path.join(OUT, "extensions")}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window"],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1" }, timeout: 60000 });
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

  const short = (id) => String(id).replace(/\\/g, "/").replace(/(^|:)[a-z]:\/.*?\/workspace\//i, "$1");
  const state = async (step, extra = {}) => {
    const s = await frame.evaluate(() => {
      const snap = window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.() ?? null;
      const vp = document.querySelector(".react-flow__viewport");
      const m = vp ? new DOMMatrix(getComputedStyle(vp).transform) : null;
      const pane = document.querySelector(".react-flow")?.getBoundingClientRect();
      const gl = window.__cogicWebglDebug?.geometry?.();
      return {
        zoom: gl ? gl.viewport.zoom : m?.a ?? null,
        lodAttr: document.querySelector("[data-semantic-lod]")?.getAttribute("data-semantic-lod") ?? null,
        hasSnapshot: !!snap,
        pane: pane ? [Math.round(pane.width), Math.round(pane.height)] : null,
        semantic: snap?.semanticZoom ? { mode: snap.semanticZoom.mode, applied: snap.semanticZoom.applied, lod: snap.semanticZoom.lod } : null,
        displayNodes: snap?.nodes?.map((n) => n.id) ?? null,
        dom: [...document.querySelectorAll(".react-flow__node")].map((n) => {
          const r = n.getBoundingClientRect();
          const header = n.querySelector(".cgGroupHeader, .cgFolderHeader");
          return { id: n.dataset.id, header: header?.className ?? null, collapsed: Boolean(n.querySelector(".cgGroup--collapsed, .cgFolder--collapsed")),
            inPane: pane ? r.right > pane.left && r.left < pane.right && r.bottom > pane.top && r.top < pane.bottom : null };
        }),
        webglNodes: gl?.nodes.map((n) => n.id) ?? null,
        badges: document.querySelectorAll(".cgAggregateBadge").length || gl?.badges?.length || 0,
      };
    });
    const rec = { step, ...extra, ...s, displayNodes: s.displayNodes?.map(short).sort() ?? null, webglNodes: s.webglNodes?.map(short).sort() ?? null, dom: s.dom.map((n) => ({ ...n, id: short(n.id) })) };
    steps.push(rec);
    console.log(step, JSON.stringify({ ...extra, zoom: rec.zoom && +rec.zoom.toFixed(3), pane: rec.pane, lod: rec.lodAttr, snap: rec.hasSnapshot, semantic: rec.semantic, display: rec.displayNodes?.length, dom: rec.dom.length, gl: rec.webglNodes?.length, badges: rec.badges, groups: rec.dom.filter((n) => n.header).map((n) => `${n.id}${n.collapsed ? "[c]" : ""}${n.inPane ? "" : "[out]"}`) }));
    return rec;
  };
  const fit = async () => { await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(1500); };
  await state("before-fit");
  await fit();
  await state("after-fit");
  if (process.env.FIT_LOOP) {
    for (let i = 1; i <= 6; i++) { await fit(); await sleep(1500); await state(`fit-${i}`); await page.screenshot({ path: path.join(OUT, `fit-${i}.png`) }); }
  } else if (RENDERER === "reactflow") {
    for (let pass = 0; pass < 8; pass++) {
      const rec = await state(`pass${pass}-scan`);
      const next = rec.dom.find((n) => n.header && n.collapsed);
      if (!next) break;
      const suffix = next.id.replace(/:0$/, "");
      await fit();
      const after = await state(`pass${pass}-after-fit`, { target: suffix });
      const target = after.dom.find((n) => n.id.replace(/:0$/, "").endsWith(suffix) && n.header);
      if (!target) { await state(`pass${pass}-target-missing`, { target: suffix, inDisplayModel: after.displayNodes?.some((id) => id.replace(/:0$/, "").endsWith(suffix)) ?? null }); break; }
      await frame.locator(`.react-flow__node[data-id$="${next.id.replace(/^\w+:/, "/")}"] :is(.cgGroupHeader, .cgFolderHeader)`).first().click({ timeout: 8000 });
      await sleep(1500);
      await state(`pass${pass}-clicked`, { target: suffix });
    }
  }
  await page.screenshot({ path: path.join(OUT, "end.png") });
} catch (e) { steps.push({ step: "error", message: String(e?.message ?? e).slice(0, 600) }); console.log("error", String(e?.message ?? e).slice(0, 600)); await page?.screenshot({ path: path.join(OUT, "end.png") }).catch(() => {}); }
finally { await app?.close().catch(() => {}); }
fs.writeFileSync(path.join(OUT, "steps.json"), JSON.stringify({ renderer: RENDERER, steps }, null, 1));
