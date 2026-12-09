// P23-QA-F6 QA-V2: Runtime frame variables in wide and narrow Inspectors, in a real DAP (js-debug) session paused on `debugger;`.
// Usage: node f6v2.mjs <new-output-dir>. Env: VSCODE_EXE, PLAYWRIGHT_CORE.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { _electron: electron } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.resolve(process.argv[2]); const EXE = process.env.VSCODE_EXE; if (!EXE) throw new Error("Set VSCODE_EXE");
if (os.freemem() / 1048576 < Number(process.env.COGIC_E2E_MIN_FREE_MIB ?? 2200)) throw new Error("preflight: low memory");
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace"), SHOTS = path.join(OUT, "shots");
fs.mkdirSync(path.join(userData, "User"), { recursive: true }); fs.mkdirSync(SHOTS, { recursive: true });
fs.cpSync(path.join(REPO, "e2e", "aggregate-inspector", "fixture"), workspace, { recursive: true });
fs.mkdirSync(path.join(workspace, ".vscode"), { recursive: true });
fs.writeFileSync(path.join(workspace, "src", "app.js"), `function run(a) {
  const averyLongVariableNameForNarrowLayoutVerification = "v".repeat(240);
  const config = { name: "n".repeat(80), nested: { list: [1, 2, 3], text: "t".repeat(120) } };
  const shortVal = 42;
  debugger;
  return a + shortVal;
}
run(1);
setTimeout(() => {}, 60000);
`);
fs.writeFileSync(path.join(workspace, ".vscode", "launch.json"), JSON.stringify({ version: "0.2.0", configurations: [{ type: "node", request: "launch", name: "p23", program: "${workspaceFolder}/src/app.js", skipFiles: ["<node_internals>/**"] }] }));
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({ "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "window.restoreWindows": "none", "git.enabled": false, "chat.disableAIFeatures": true, "cogic.experimental.renderer": process.env.RENDERER ?? "webgl", "debug.openDebug": "neverOpen", "debug.internalConsoleOptions": "neverOpen" }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cases = []; const record = (id, status, detail) => { cases.push({ id, status, detail }); console.log(status.padEnd(5), id, JSON.stringify(detail).slice(0, 1500)); };
let app;
try {
  app = await electron.launch({ executablePath: EXE, args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window"], env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1", COGIC_E2E_OBSERVABILITY: "1" }, timeout: 60_000 });
  const page = await app.firstWindow(); await page.waitForSelector(".monaco-workbench", { timeout: 60_000 });
  const setSize = async (w, h) => { await app.evaluate(({ BrowserWindow }, [w, h]) => { const x = BrowserWindow.getAllWindows()[0]; if (x.isMaximized()) x.unmaximize(); x.setBounds({ x: 0, y: 0, width: w, height: h }); }, [w, h]); await sleep(1500); };
  await setSize(1900, 1040); await sleep(2500);
  const quick = async (key, text, rowText) => { await page.keyboard.press(key); const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible" }); await input.fill(text); await page.locator(".quick-input-list .monaco-list-row", { hasText: rowText }).first().waitFor({ timeout: 20_000 }); await sleep(400); await page.keyboard.press("Enter"); await sleep(1500); };
  await quick("Control+P", "src/main.ts", "main.ts"); await page.keyboard.press("Control+B"); await sleep(500);
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  const findFrame = async () => { for (const f of page.frames()) { if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) return f; } return null; };
  let frame; for (let i = 0; i < 60 && !frame; i++) { frame = await findFrame(); await sleep(500); }
  if (!frame) throw new Error("Cogic webview not found");
  await frame.getByRole("button", { name: "Generate", exact: true }).first().click(); await sleep(4000);
  // start the debug session (F5 runs the only launch configuration); the program stops on `debugger;`
  await quick("Control+P", "src/app.js", "app.js");
  await page.keyboard.press("F5");
  { const f0 = await findFrame(); if (f0) { frame = f0; await f0.getByRole("button", { name: "Graph Debugger", exact: true }).first().click().catch(() => {}); await sleep(800); await f0.locator(".graphDebuggerModeTabs button", { hasText: /^Runtime$/ }).click().catch(() => {}); await sleep(800); } }
  let cards = 0; for (let i = 0; i < 60 && !cards; i++) { await sleep(1000); const f = await findFrame(); if (f) { frame = f; cards = await f.locator(".runtimeVarCard").count().catch(() => 0); } }
  if (!cards) { record("QA-V2 runtime-variables", "ERROR", { note: "no .runtimeVarCard appeared (debug session not paused or Inspector shows no Runtime Frame)", shot: "none" }); await page.screenshot({ path: path.join(SHOTS, "no-cards.png") }); }
  const measure = async (f, label) => f.evaluate((label) => {
    const ins = document.querySelector(".inspector"); const ir = ins?.getBoundingClientRect(); const pr = document.querySelector(".panel--runtime")?.getBoundingClientRect();
    const cs = [...document.querySelectorAll(".runtimeVarCard")].map((c) => {
      const r = c.getBoundingClientRect(), n = c.querySelector(".runtimeVarCardName"), v = c.querySelector(".runtimeVarCardValue");
      const box = (e) => e && { w: Math.round(e.clientWidth), sw: e.scrollWidth, clippedByEllipsis: e.scrollWidth > e.clientWidth + 1, text: (e.textContent ?? "").slice(0, 40) };
      return { card: { x: Math.round(r.x), r: Math.round(r.right), w: Math.round(r.width) }, inside: !pr || (r.left >= pr.left - 1 && r.right <= pr.right + 1), name: box(n), value: box(v), expanded: c.classList.contains("isExpanded") };
    });
    return { label, vw: innerWidth, scrollW: document.documentElement.scrollWidth, cards: cs };
  }, label);
  const verdict = (m, expandedToo) => m.cards.length > 0 && m.cards.every((c) => c.inside && (c.name?.w ?? 0) >= 30 && (c.value?.w ?? 0) >= 40) && m.scrollW <= m.vw + 1;
  if (cards) {
    const chain = await frame.evaluate(() => { let e = document.querySelector(".runtimeVarCard"); const out = []; while (e && !e.classList.contains("inspectorBody")) { const cs = getComputedStyle(e); out.push((e.tagName + "." + String(e.className).slice(0, 36)) + " w" + Math.round(e.getBoundingClientRect().width) + " flex:" + cs.flex + " minW:" + cs.minWidth + " maxW:" + cs.maxWidth + " ov:" + cs.overflowX + " disp:" + cs.display); e = e.parentElement; } return out; }); console.log("CHAIN", JSON.stringify(chain));
    const wide = await measure(frame, "wide"); await page.screenshot({ path: path.join(SHOTS, "v2-wide.png") });
    record("QA-V2 runtime-variables-wide", verdict(wide) ? "PASS" : "FAIL", wide);
    await setSize(700, 900); await sleep(1500); frame = (await findFrame()) ?? frame;
    const narrow = await measure(frame, "narrow"); await page.screenshot({ path: path.join(SHOTS, "v2-narrow.png") });
    record("QA-V2 runtime-variables-narrow-compact", verdict(narrow) ? "PASS" : "FAIL", narrow);
    // expand the first (long) card: its full value must be readable without horizontal overflow
    const card = frame.locator(".runtimeVarCard").first(); await card.scrollIntoViewIfNeeded().catch(() => {}); await card.click(); await sleep(500);
    const exp = await measure(frame, "narrow-expanded"); await page.screenshot({ path: path.join(SHOTS, "v2-narrow-expanded.png") });
    const first = exp.cards[0]; record("QA-V2 runtime-variables-narrow-expanded", first?.inside && first.expanded && !first.value?.clippedByEllipsis && exp.scrollW <= exp.vw + 1 ? "PASS" : "FAIL", exp);
  }
  // P24-C2: Runtime-Follow active while the Inspector is closed, reopened and the window is resized.
  if (cards) {
    const snap = async (f) => f.evaluate(() => { const c = document.querySelector("canvas, .react-flow"); const r = c?.getBoundingClientRect(); const ins = document.querySelector(".inspector"); return { canvas: r ? { w: Math.round(r.width), h: Math.round(r.height) } : null, inspector: !!ins, inspectorW: ins ? Math.round(Math.min(ins.getBoundingClientRect().width, ins.getBoundingClientRect().height)) : 0, scrollW: document.documentElement.scrollWidth, vw: innerWidth, followPressed: [...document.querySelectorAll("button[aria-pressed]")].find((b) => /Follow Execution/.test(b.textContent ?? ""))?.getAttribute("aria-pressed") ?? null, errorBanner: !!document.querySelector(".errorBanner, [role=alert]") }; });
    try {
      await setSize(1900, 1040); await sleep(1500); frame = (await findFrame()) ?? frame;
      const fb = frame.getByRole("button", { name: /Follow Execution/ }); if (await fb.getAttribute("aria-pressed") !== "true") await fb.click(); await sleep(600);
      const s0 = await snap(frame); const steps = [["open", s0]];
      for (const [label, w, h, key] of [["close-inspector", 1900, 1040, "i"], ["resize-closed", 900, 800, null], ["reopen-inspector", 900, 800, "i"], ["resize-narrow-open", 600, 760, null], ["resize-wide-open", 1900, 1040, null], ["close-then-reopen", 1900, 1040, "ii"]]) {
        if (w !== (await page.evaluate(() => innerWidth))) { await setSize(w, h); await sleep(1500); frame = (await findFrame()) ?? frame; }
        if (key) { await frame.locator(".canvasPane, canvas, .react-flow").first().click({ position: { x: 10, y: 10 }, force: true }).catch(() => {}); for (const k of key) { await page.keyboard.press(k); await sleep(500); } }
        await sleep(700); steps.push([label, await snap(frame)]);
      }
      const bad = steps.filter(([, s]) => !s.canvas || s.canvas.w < 100 || s.canvas.h < 100 || s.scrollW > s.vw + 1 || (s.inspectorW > 60 && s.followPressed !== "true") || s.errorBanner);
      // the Follow control lives in the Inspector: it is not drawn while the Inspector is a rail, but the state must come back on reopen
      const rail = steps.filter(([, s]) => s.inspectorW <= 60), grew = rail.length === 0 || (steps.find(([l]) => l === "close-inspector")?.[1].canvas?.w ?? 0) > steps[0][1].canvas.w;
      const reopened = steps.filter(([l]) => /reopen|open/.test(l)).every(([, s]) => s.followPressed === "true");
      const cardsBack = await frame.locator(".runtimeVarCard").count().catch(() => 0);
      record("P24C2 runtime-follow-inspector-open-close-resize", bad.length === 0 && cardsBack > 0 && reopened && grew ? "PASS" : "FAIL", { renderer: process.env.RENDERER ?? "webgl", bad: bad.map(([l]) => l), cardsBack, steps });
    } catch (e) { record("P24C2 runtime-follow-inspector-open-close-resize", "ERROR", { error: String(e).slice(0, 400) }); }
  }
} finally {
  fs.writeFileSync(path.join(OUT, "f6v2-result.json"), JSON.stringify(cases, null, 2));
  await app?.close().catch(() => {});
}
process.exitCode = process.env.STRICT === "1" && cases.some((c) => c.status !== "PASS") ? 1 : 0;
