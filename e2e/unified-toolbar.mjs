// Focused browser test against the production bundle. Set PLAYWRIGHT_CORE and optionally CHROMIUM_EXE.
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
const dist = fileURLToPath(new URL("../webview-ui/dist/", import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE, headless: true });
const memoryGuard = setInterval(() => {
  if (os.freemem() < 500 * 1024 ** 2) void browser.close();
}, 500);
try {
  const page = await browser.newPage({ viewport: { width: 1060, height: 800 }, reducedMotion: "no-preference" });
  page.setDefaultTimeout(6000);
  await page.route("http://localhost:41027/**", route => {
    const resource = new URL(route.request().url()).pathname.slice(1) || "index.html";
    return route.fulfill({ path: path.join(dist, resource) });
  });
  await page.addInitScript(() => {
    window.sent = [];
    window.acquireVsCodeApi = () => ({ getState() {}, setState() {}, postMessage(m) { window.sent.push(m); } });
  });
  await page.goto("http://localhost:41027");
  const logo = page.getByRole("img", { name: "Cogic" });
  await logo.waitFor();
  const image = () => logo.evaluate(e => getComputedStyle(e).backgroundImage);
  const emit = data => page.evaluate(msg => window.dispatchEvent(new MessageEvent("message", { data: msg })), data);
  const lifecycle = (requestId, state) => emit({ type: "analysisLifecycle", requestId, state });
  const busy = value => page.waitForFunction(v => document.querySelector(".brand")?.dataset.analyzing === String(v), value);
  const button = name => page.getByRole("button", { name, exact: true });
  const light = await image();
  assert.notEqual(light, "none");
  const layout = await logo.boundingBox();
  await lifecycle("active", "running");
  await busy(true);
  const loader = await image();
  assert.notEqual(loader, light);
  await lifecycle("expand", "running");
  await lifecycle("active", "completed");
  assert.equal(await image(), loader);
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await image(), light);
  await page.evaluate(() => document.body.classList.add("vscode-dark"));
  const dark = await image();
  assert.notEqual(dark, light);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert.notEqual(await image(), dark);
  assert.notEqual(await image(), loader);
  await lifecycle("expand", "failed");
  await busy(false);
  for (const terminal of ["cancelled", "superseded", "completed"]) {
    await lifecycle("next", "running");
    await busy(true);
    await lifecycle("next", terminal);
    await busy(false);
    assert.equal(await image(), dark);
  }
  assert.deepEqual(await logo.boundingBox(), layout);
  assert.deepEqual(await page.locator(".topbarRight > button, .exportMenuWrap > button").evaluateAll(items => items.map(e => e.getAttribute("aria-label") || e.textContent.trim())),
    ["Graph Debugger", "Architecture Health", "Trace mode", "Download", "Generate"]);
  await button("File").click();
  await page.getByRole("listbox").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("combobox", { name: "Graph depth" }).selectOption("2");
  assert.equal(await page.getByRole("combobox", { name: "Graph depth" }).inputValue(), "2");
  await page.getByRole("textbox", { name: "Search nodes, files, symbols" }).fill("middle");
  assert.equal(await button("Download").getAttribute("aria-disabled"), "true");
  await page.evaluate(() => { window.sent.length = 0; });
  await button("Generate").click();
  assert.ok(await page.evaluate(() => window.sent.some(m => m.type === "analyzeActiveFile")));
  await button("Architecture Health").click();
  assert.equal(await button("Architecture Health").getAttribute("aria-pressed"), "true");
  await button("Graph Debugger").click();
  assert.equal(await button("Architecture Health").getAttribute("aria-pressed"), "false");
  await button("Runtime").click();
  await emit({ type: "runtimeDebug", payload: { state: "paused", session: { id: "s", name: "fixture" }, frame: { name: "middle" }, variables: [{ name: "counter", value: "2", scope: "Local" }] } });
  await page.locator(".runtimeVarCardName").filter({ hasText: "counter" }).waitFor();
  await emit({ type: "runtimeObservation", payload: { status: "Error", sessionId: "s", reason: "fixture-observation" } });
  await page.getByText(/fixture-observation/).waitFor();
  await button("Compare").click();
  assert.equal(await page.locator(".panel--runtime").count(), 0);
  await button("Runtime").click();
  await emit({ type: "runtimeDebug", payload: { state: "inactive" } });
  await page.locator(".panel--runtime").waitFor({ state: "detached" });
  await page.evaluate(() => { window.sent.length = 0; });
  await button("Trace mode").click();
  await page.waitForFunction(() => window.sent.some(m => m.type === "cancelRuntimeObservation"));
  await page.getByRole("button", { name: "Load Trace" }).waitFor();
  assert.ok(await button("Graph Debugger").isDisabled());
  await button("Trace mode").click();
  assert.ok(await button("Graph Debugger").isEnabled());
  await page.setViewportSize({ width: 740, height: 800 });
  assert.ok(await page.locator(".topbar").evaluate(e => e.scrollWidth <= e.clientWidth + 1));
  console.log("Production toolbar, lifecycle, theme, reduced motion, mode transitions and observation delivery passed.");
} finally {
  clearInterval(memoryGuard);
  await browser.close();
}
