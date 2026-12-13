// PIT-02A: aggregate badge access and drill-down on the WebGL canvas, with native mouse clicks.
// Usage: VSCODE_EXE=... PLAYWRIGHT_CORE=... node webgl-drill.mjs <new-output-dir>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.resolve(process.argv[2]), RENDERER = "webgl";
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

  const geometry = () => frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); return { nodes: g.nodes.length, badges: g.badges }; });
  const fit = async () => { await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2000); };
  const canvas = frame.locator('.cgWebgl[data-renderer="webgl"] canvas');
  const panel = () => frame.evaluate(() => { const p = document.querySelector(".panel--aggregate"); if (!p) return null;
    return { relation: p.querySelector(".inspectorRelationIdentity .inspectorRelationKind").textContent, count: Number(p.dataset.relationCount), ids: [...p.querySelectorAll(".aggregateItem")].map((e) => e.dataset.edgeId) }; });
  const tabs = () => page.locator(".tabs-container .tab.active .label-name").allInnerTexts();
  const check = (name, pass, detail) => { steps.push({ step: name, pass: Boolean(pass), detail }); console.log(pass ? "PASS" : "FAIL", name, JSON.stringify(detail).slice(0, 220)); };
  // Badges are not drawn at overview zoom: zoom with the wheel over the badge until it is hittable, then click it.
  const clickBadge = async (id) => {
    let last = "gone";
    for (let step = 0; step < 14; step++) {
      const badge = (await geometry()).badges.find((x) => x.id === id);
      if (!badge) return "gone";
      const bounds = await canvas.boundingBox();
      // badge rects are client coordinates of the webview document (see e2e/prn-01a/pointer.mjs)
      const center = { x: badge.rect.x + badge.rect.w / 2, y: badge.rect.y + badge.rect.h / 2 };
      const { hit, local, size } = await canvas.evaluate((el, p) => { const v = el.getBoundingClientRect(); return { hit: window.__cogicWebglDebug.hitAt(p.x, p.y), local: { x: p.x - v.left, y: p.y - v.top }, size: { w: v.width, h: v.height } }; }, center);
      if (local.x < 0 || local.y < 0 || local.x > size.w || local.y > size.h) return "outside the canvas";
      await page.mouse.move(bounds.x + local.x, bounds.y + local.y);
      if (hit?.type === "badge" && hit.id === id) { await page.mouse.click(bounds.x + local.x, bounds.y + local.y); await sleep(900); return "clicked"; }
      last = `not hittable (${hit?.type ?? "none"}${badge.covered ? ", covered" : ""})`;
      await page.mouse.wheel(0, -120); await sleep(450);
    }
    return last;
  };
  for (const view of ["file", "symbol"]) {
    await frame.locator(`.viewOption[data-view="${view}"]`).click(); await sleep(2000); await fit();
    const listed = (await geometry()).badges.map((x) => x.id);
    check(`${view}: badges present`, listed.length > 0, { badges: listed.length });
    const reached = [];
    for (const [index, id] of listed.entries()) {
      await fit();
      const how = await clickBadge(id);
      const short = `${view}#${index}`;
      if (how !== "clicked") { steps.push({ step: `${short}: not clicked`, detail: { how } }); console.log("SKIP", short, how); continue; }
      let p = await panel();
      const more = frame.locator(".panel--aggregate .panelBody > .smallBtn");
      while (await more.count()) { await more.click(); await sleep(300); }
      p = await panel();
      check(`${short}: mouse click opens the relation with all members`, p && p.ids.length === p.count && new Set(p.ids).size === p.count, p && { relation: p.relation, count: p.count, listed: p.ids.length });
      if (p) reached.push({ relation: p.relation, id, ids: p.ids });
      await frame.locator(".panel--aggregate .panelHeader .smallBtn").click().catch(() => {}); await sleep(400);
    }
    for (const kind of ["calls", "dataflow"]) {
      const hit = reached.find((r) => r.relation === `${kind} \u00d725`);
      if (view === "file") check(`${view}: ${kind} x25 members are the many.ts to d.ts relations`, hit && hit.ids.every((i) => i.startsWith(kind + ":") && /many\.ts.*\/d\.ts/.test(i)), hit ? { count: hit.ids.length } : { seen: reached.map((r) => r.relation) });
    }
    const first = reached[0];
    if (first) {
      await fit(); await clickBadge(first.id);
      const row = frame.locator(".aggregateItem").first();
      for (const [i, end] of [[0, "source"], [1, "target"]]) {
        const button = row.locator(".aggregateEndBtn").nth(i);
        const name = (await button.locator("span").last().innerText()).split("/").pop();
        await button.click(); await sleep(2500);
        const active = await tabs(); const g = await geometry();
        check(`${view}: ${end} end opens its file and the canvas keeps drawing`, active.some((t) => t.includes(name)) && g.nodes > 0 && (await panel()) !== null, { expected: name, active, nodes: g.nodes });
        await page.screenshot({ path: path.join(OUT, `${view}-${end}.png`) });
      }
      await frame.locator(".panel--aggregate .panelHeader .smallBtn").click().catch(() => {}); await sleep(400);
    }
  }
  await page.screenshot({ path: path.join(OUT, "end.png") });
} catch (e) { steps.push({ step: "error", message: String(e?.message ?? e).slice(0, 600) }); console.log("error", String(e?.message ?? e).slice(0, 600)); await page?.screenshot({ path: path.join(OUT, "end.png") }).catch(() => {}); }
finally { await app?.close().catch(() => {}); }
fs.writeFileSync(path.join(OUT, "steps.json"), JSON.stringify({ renderer: RENDERER, steps }, null, 1));
process.exit(steps.some((x) => x.pass === false || x.step === "error") ? 1 : 0);
