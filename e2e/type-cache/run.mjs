// Type cache invalidation: after an analysis, does Generate show a change made to type declarations under node_modules?
// Each change is followed by a Generate with nothing else touched; a source edit at the end is the positive control.
// Usage: VSCODE_EXE=... PLAYWRIGHT_CORE=... CACHE=on|off node run.mjs <new-output-dir>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.resolve(process.argv[2]), CACHE = process.env.CACHE ?? "on";
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace");
if (fs.existsSync(userData)) throw new Error("Use a new output folder");
fs.mkdirSync(path.join(userData, "User"), { recursive: true });
const put = (rel, text) => { const f = path.join(workspace, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
put("src/main.ts", "export function main() { return depFn(); }\n");
put("tsconfig.json", JSON.stringify({ include: ["src"] }));
fs.mkdirSync(path.join(workspace, "node_modules", "@types"), { recursive: true });
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
  "window.commandCenter": false, "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
  "cogic.experimental.renderer": "reactflow", "cogic.experimental.semanticZoom": false, "cogic.analysisCache.enabled": CACHE === "on",
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const steps = [];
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

  /** Press Generate and report the declarations drawn from node_modules, and what the panel cache did. */
  const log = path.join(OUT, "pipeline.jsonl");
  const lookups = () => fs.readFileSync(log, "utf8").split("\n").filter((l) => l.includes('"cache.lookup"')).map((l) => JSON.parse(l).result);
  const generate = async (step) => {
    const before = lookups().length;
    await frame.getByRole("button", { name: /Generate/ }).first().click();
    await sleep(6000);
    // Resolved types draw a (collapsed) node_modules folder; an unresolved call puts a diagnostic badge on main().
    const seen = await frame.evaluate(() => {
      const nodes = [...document.querySelectorAll(".react-flow__node")];
      return { typesDrawn: nodes.some((n) => /^folder:.*\/node_modules$/.test(n.dataset.id.replace(/\\/g, "/"))),
        mainBadge: nodes.find((n) => n.dataset.id.startsWith("function:"))?.textContent.match(/main\(\)(\d+)/)?.[1] ?? "0" };
    });
    const cache = lookups().slice(before).join(",");
    steps.push({ step, cache, ...seen });
    console.log(step, "cache=" + cache, "typesDrawn=" + seen.typesDrawn, "diagnostics=" + seen.mainBadge);
  };
  const change = async (step, fn) => { fn(); await sleep(4000); await generate(step); };
  const dep = "node_modules/@types/projectdep/index.d.ts";
  await generate("1 no types installed");
  await change("2 types installed", () => put(dep, "declare function depFn(): number;\n"));
  await change("3 declaration renamed away", () => put(dep, "declare function otherFn(): number;\n"));
  await change("4 declaration restored under a new file", () => put(dep, "// moved\n\ndeclare function depFn(): string;\n"));
  await change("5 types removed", () => fs.rmSync(path.join(workspace, "node_modules", "@types", "projectdep"), { recursive: true }));
  await change("6 types installed again", () => put(dep, "declare function depFn(): number;\n"));
  await change("6b nothing changed", () => {});
  await change("6c unrelated node_modules file", () => put("node_modules/unrelated/index.js", "module.exports = 1;\n"));
  await change("7 control: tsconfig touched", () => put("tsconfig.json", JSON.stringify({ include: ["src"] }, null, 2)));
  await change("8 control: workspace source added", () => put("src/extra.ts", "export const extra = 1;\n"));
} catch (e) { steps.push({ step: "error", message: String(e?.message ?? e).slice(0, 600) }); console.log("error", String(e?.message ?? e).slice(0, 600)); await page?.screenshot({ path: path.join(OUT, "end.png") }).catch(() => {}); }
finally { await app?.close().catch(() => {}); }
fs.writeFileSync(path.join(OUT, "steps.json"), JSON.stringify({ cache: CACHE, steps }, null, 1));
