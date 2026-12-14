// PIT-02E: the same Fit Graph scenarios for either starting renderer (RENDERER=reactflow|webgl), including a small zoom
// step right after a Fit and a live renderer switch.
// Usage: VSCODE_EXE=... PLAYWRIGHT_CORE=... RENDERER=webgl [COGIC_E2E_SETTINGS=json] node fit.mjs <new-output-dir>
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

  const state = async (scenario, step) => {
    const s = await frame.evaluate(() => {
      const gl = window.__cogicWebglDebug?.geometry?.();
      const flow = document.querySelector(".react-flow");
      const pane = (gl ? document.querySelector('[data-renderer="webgl"] canvas') : flow)?.getBoundingClientRect();
      const nodes = gl ? [] : [...document.querySelectorAll(".react-flow__node")];
      const rects = gl ? gl.nodes.map((n) => ({ left: n.rect.x, top: n.rect.y, right: n.rect.x + n.rect.w, bottom: n.rect.y + n.rect.h })) : nodes.map((n) => n.getBoundingClientRect());
      const outside = rects.filter((r) => { return r.left < pane.left - 2 || r.top < pane.top - 2 || r.right > pane.right + 2 || r.bottom > pane.bottom + 2; });
      const m = gl ? null : new DOMMatrix(getComputedStyle(document.querySelector(".react-flow__viewport")).transform);
      return {
        renderer: gl ? "webgl" : "reactflow",
        zoom: +(gl ? gl.viewport.zoom : m.a).toFixed(4), x: Math.round(gl ? gl.viewport.x : m.e), y: Math.round(gl ? gl.viewport.y : m.f),
        lod: document.querySelector("[data-semantic-lod]")?.getAttribute("data-semantic-lod") ?? null,
        pane: pane ? [Math.round(pane.width), Math.round(pane.height)] : null,
        ids: (gl ? gl.nodes.map((n) => n.id) : nodes.map((n) => n.dataset.id)).sort(),
        outside: outside.length, hidden: nodes.filter((n) => getComputedStyle(n).visibility === "hidden").length,
        inspector: document.querySelector(".inspectorIdentity, .inspectorNodeName")?.textContent ?? document.querySelector("aside, .inspector")?.textContent?.slice(0, 200) ?? null,
      };
    });
    const rec = { scenario, step, ...s, ids: s.ids.map((id) => id.replace(/\\/g, "/").replace(/(^|:)[a-z]:\/.*?\/workspace\//i, "$1")) };
    steps.push(rec);
    console.log(scenario, step, rec.renderer, "zoom=" + rec.zoom, "lod=" + rec.lod, "nodes=" + rec.ids.length, "outside=" + rec.outside, "hidden=" + rec.hidden);
    return rec;
  };
  const fit = async () => { await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2000); };
  const fits = async (scenario, n = 3) => {
    for (let i = 1; i <= n; i++) { await fit(); await state(scenario, `fit-${i}`); }
    await sleep(3500); await state(scenario, "idle"); // no user input: nothing may change
    await page.screenshot({ path: path.join(OUT, scenario + ".png") });
  };
  const canvas = async () => {
    const webgl = frame.locator('[data-renderer="webgl"] canvas').first();
    return (await webgl.count()) ? webgl : frame.locator(".react-flow__pane");
  };
  const wheel = async (dy, n) => {
    const box = await (await canvas()).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < n; i++) { await page.mouse.wheel(0, dy); await sleep(150); }
    await sleep(1200);
  };
  const pan = async () => {
    const box = await (await canvas()).boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.mouse.move(box.x + 260, box.y + 180, { steps: 8 }); await page.mouse.up(); await sleep(800);
  };
  /** Clicks the header of the group whose id ends with `name`; false when it is not drawn. */
  const header = async (name) => {
    const webgl = frame.locator('[data-renderer="webgl"] canvas').first();
    if (!(await webgl.count())) {
      const h = frame.locator(`.react-flow__node[data-id$="${name}"] :is(.cgGroupHeader, .cgFolderHeader)`).first();
      if (!(await h.count())) return false;
      await h.click(); return true;
    }
    const at = await frame.evaluate((suffix) => {
      const n = window.__cogicWebglDebug.geometry().nodes.find((v) => v.id.replace(/\\/g, "/").endsWith(suffix) && v.header);
      const c = document.querySelector('[data-renderer="webgl"] canvas').getBoundingClientRect();
      return n ? { x: n.header.x + Math.min(20, n.header.w / 2) - c.left, y: n.header.y + n.header.h / 2 - c.top } : null;
    }, name);
    if (!at) return false;
    const box = await webgl.boundingBox();
    await page.mouse.click(box.x + at.x, box.y + at.y);
    return true;
  };
  const run = async (name, fn) => { try { await fn(); } catch (e) { steps.push({ scenario: name, step: "error", message: String(e?.message ?? e).slice(0, 300) }); console.log(name, "ERROR", String(e?.message ?? e).split("\n")[0]); } };

  await state("initial", "before-fit");
  if (process.env.ONLY === "initial") { await sleep(3000); await state("initial", "later"); await fits("initial", 2); throw new Error("initial only"); }
  await run("initial", () => fits("initial", 6));
  await run("zoom-in", async () => { await wheel(-240, 4); await state("zoom-in", "after-wheel"); await pan(); await fits("zoom-in"); });
  await run("zoom-out", async () => { await wheel(240, 6); await state("zoom-out", "after-wheel"); await fits("zoom-out"); });
  await run("button-zoom", async () => { await frame.locator('button[title="Zoom in"]').click(); await sleep(800); await state("button-zoom", "after-button"); await fits("button-zoom"); });
  await run("nudge", async () => {
    for (const [name, dy] of [["out", 40], ["in", -40]]) {
      await fit(); await state("nudge", "fit-before-" + name);
      await wheel(dy, 1); await state("nudge", "one-step-" + name);
      await wheel(dy, 1); await state("nudge", "two-steps-" + name);
    }
  });
  await run("toggle", async () => {
    await fit();
    for (const g of ["/src/app", "/src/svc"]) { if (await header(g)) { await sleep(2500); await state("toggle", "clicked " + g); await fit(); } }
    await fits("toggle-expanded");
  });
  await run("select", async () => {
    await fit();
    if (!(await header("/src/main.ts:0"))) throw new Error("no main.ts header");
    await sleep(1500); await state("select", "selected"); await fits("select");
    const box = await (await canvas()).boundingBox(); await page.mouse.click(box.x + 8, box.y + 8); await sleep(800);
  });
  await run("resize", async () => {
    for (const [w, h] of [[1400, 900], [1100, 760]]) {
      await app.evaluate(({ BrowserWindow }, b) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: b[0], height: b[1] }), [w, h]);
      await sleep(2500); await fits(`resize-${w}`);
    }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1900, height: 1040 }));
    await sleep(2500);
  });
  await run("root", async () => {
    await frame.locator(".projectPicker").click(); await frame.locator(".projectMenuSearchInput").fill("app/many.ts"); await frame.locator(".projectMenuItem").first().click();
    await frame.locator(".rootBanner").waitFor({ timeout: 20000 }); await sleep(5000); await state("root", "changed"); await fits("root-changed");
    await frame.locator(".rootBanner .btnGhost").click(); await sleep(5000); await state("root", "cleared"); await fits("root-cleared");
  });
  await run("switch", async () => {
    const settings = path.join(userData, "User", "settings.json");
    const other = RENDERER === "webgl" ? "reactflow" : "webgl";
    for (const renderer of [other, RENDERER, other]) {
      fs.writeFileSync(settings, JSON.stringify({ ...JSON.parse(fs.readFileSync(settings, "utf8")), "cogic.experimental.renderer": renderer }));
      await sleep(5000); await state("switch", "to-" + renderer); await fits("switch-" + renderer);
    }
  });
} catch (e) { steps.push({ step: "error", message: String(e?.message ?? e).slice(0, 600) }); console.log("error", String(e?.message ?? e).slice(0, 600)); await page?.screenshot({ path: path.join(OUT, "end.png") }).catch(() => {}); }
finally { await app?.close().catch(() => {}); }
fs.writeFileSync(path.join(OUT, "steps.json"), JSON.stringify({ renderer: RENDERER, settings: process.env.COGIC_E2E_SETTINGS ?? "{}", steps }, null, 1));
