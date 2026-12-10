// P23-C.2: a WebGL group body must match its node's size once a level transition has been replaced by a
// non-animated update. See README.md. Reads the renderer's painted Graphics bounds (opted-in E2E session).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
const FIXTURE = path.join(REPO, "e2e", "aggregate-inspector", "fixture");
const args = process.argv.slice(2);
const quick = args.includes("--quick");
const OUT = path.resolve(args.find((a) => !a.startsWith("--")) ?? fs.mkdtempSync(path.join(os.tmpdir(), "cogic-p23c2-")));
const EXE = process.env.VSCODE_EXE;
if (!EXE) throw new Error("Set VSCODE_EXE");
const MIN_FREE = Number(process.env.COGIC_E2E_MIN_FREE_MIB ?? 2200);
if (os.freemem() / 1048576 < MIN_FREE) throw new Error(`preflight: less than ${MIN_FREE} MiB free`);
const userData = path.join(OUT, "user-data");
const workspace = path.join(OUT, "workspace");
if (fs.existsSync(userData) || fs.existsSync(workspace)) throw new Error("Use a new output folder");
fs.mkdirSync(path.join(userData, "User"), { recursive: true });
fs.cpSync(FIXTURE, workspace, { recursive: true });
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false,
  "window.restoreWindows": "none", "git.enabled": false, "chat.disableAIFeatures": true,
  "workbench.secondarySideBar.defaultVisibility": "hidden",
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const result = { quick, cases: [], failures: [] };

/** Per group: drawn size vs node size, painted bounds vs node box; per child: inside the painted parent body. */
const inspect = (frame) => frame.evaluate(() => {
  const bodies = window.__cogicWebglDebug.bodies();
  const by = new Map(bodies.map((b) => [b.id, b]));
  const stroke = 3, problems = [];
  for (const b of bodies) {
    if (b.kind !== "code") {
      const d = b.bodySize, p = b.painted;
      if (!d || Math.abs(d.w - b.vnode.w) > 0.5 || Math.abs(d.h - b.vnode.h) > 0.5) problems.push({ type: "stale-size", id: b.id, node: b.vnode, drawn: d });
      if (!p || Math.abs(p.w - b.vnode.w) > 2 * stroke + 1 || Math.abs(p.h - b.vnode.h) > 2 * stroke + 1) problems.push({ type: "painted-size", id: b.id, node: b.vnode, painted: p });
    }
    const par = b.parent && by.get(b.parent);
    if (par?.painted) {
      const c = b.kind === "code" ? { x: b.container.x, y: b.container.y, w: b.vnode.w, h: b.vnode.h } : b.painted;
      const P = par.painted, e = 1.5 + stroke;
      if (c && (c.x < P.x - e || c.y < P.y - e || c.x + c.w > P.x + P.w + e || c.y + c.h > P.y + P.h + e)) problems.push({ type: "overhang", id: b.id, parent: b.parent, child: c, parentPainted: P });
    }
  }
  return { groups: bodies.filter((b) => b.kind !== "code").length, active: window.__cogicWebglStats?.transitions?.active ?? null, problems };
});

let app;
try {
  app = await electron.launch({
    executablePath: EXE,
    args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`,
      "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window"],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1" },
    timeout: 60_000,
  });
  const page = await app.firstWindow();
  await page.waitForSelector(".monaco-workbench", { timeout: 60_000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 0, y: 0, width: 1900, height: 1040 }); });
  await sleep(3000);
  const quick1 = async (key, text, rowText) => {
    await page.keyboard.press(key);
    const input = page.locator(".quick-input-widget input.input");
    await input.waitFor({ state: "visible" });
    await input.fill(text);
    await page.locator(".quick-input-list .monaco-list-row", { hasText: rowText }).first().waitFor({ timeout: 20_000 });
    await sleep(400); await page.keyboard.press("Enter"); await sleep(1200);
  };
  await quick1("Control+P", "src/main.ts", "main.ts");
  await page.keyboard.press("Control+B");
  await quick1("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame;
  for (let i = 0; i < 60 && !frame; i++) {
    for (const f of page.frames()) {
      if (!f.url().startsWith("vscode-webview://")) continue;
      if (await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) frame = f;
    }
    await sleep(500);
  }
  if (!frame) throw new Error("Cogic webview not found");
  const gen = frame.getByRole("button", { name: "Generate", exact: true });
  if (await gen.count()) await gen.click();
  for (let i = 0; i < 100; i++) { await sleep(200); if (await frame.evaluate(() => window.__cogicWebglDebug?.bodies?.().length ?? 0).catch(() => 0)) break; }
  if (!(await frame.evaluate(() => typeof window.__cogicWebglDebug?.bodies)).includes("function")) throw new Error("bodies() missing: the session is not opted in (COGIC_E2E_OBSERVABILITY=1)");
  const view = (v) => frame.locator(`.viewOption[data-view="${v}"]`).click();
  const chip = (name) => frame.getByRole("button", { name, exact: true }).first().click().catch(() => {});
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await view("symbol"); await sleep(1500);
  const delays = quick ? [90] : [40, 90, 150];
  const chips = ["Functions", "Classes", "Files", "All"];
  // An animated level switch (240 ms) is replaced by a non-animated update (a filter change) while it runs.
  for (const target of ["file", "folder", "symbol"]) {
    for (const delay of delays) {
      for (const c of chips) {
        await view(target === "symbol" ? "file" : "symbol"); await sleep(1200);
        await view(target); await sleep(delay);
        await chip(c); await sleep(1200);
        const r = await inspect(frame);
        result.cases.push({ target, delay, chip: c, groups: r.groups, active: r.active, problems: r.problems.length });
        if (r.problems.length) result.failures.push({ target, delay, chip: c, problems: r.problems.slice(0, 4) });
        await chip("All"); await sleep(700);
      }
    }
  }
} finally {
  await app?.close().catch(() => {});
}
fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify(result, null, 1));
console.log(`cases ${result.cases.length}, with a stale or overhanging body: ${result.failures.length}`);
process.exitCode = result.failures.length || !result.cases.length ? 1 : 0;
