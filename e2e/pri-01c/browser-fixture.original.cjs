const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const { chromium } = require(path.join(process.env.LOCALAPPDATA, "npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright-core"));
const executablePath = path.join(process.env.LOCALAPPDATA, "ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe");
const MiB = 1048576;
(async () => {
  if (os.freemem() < 1050 * MiB) { console.log("NOT_RUN browser with insufficient headroom"); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cogic-pri01c-browser-"));
  const root = process.cwd();
  const entry = path.join(root, "webview-ui/src/components/Inspector.tsx");
  const synthetic = fs.readFileSync(entry, "utf8") + "\nexport { InspectorPanel };";
  const app = [
    'import { useState } from "react";',
    'import { createRoot } from "react-dom/client";',
    'import { Inspector, InspectorPanel } from "./webview-ui/src/components/Inspector";',
    'import "./webview-ui/src/styles/index.css";',
    'const range = {start:{line:0,character:0},end:{line:1,character:0}};',
    'const nodes = ["caller", "callee"].map(id => ({id,name:id,kind:"function",file:"/fixture/"+id+".ts",range}));',
    'const edges = [{id:"flow-a",kind:"dataflow",source:"caller",target:"callee",label:"total <- subtotal"},{id:"flow-b",kind:"dataflow",source:"caller",target:"callee",label:"currency <- code"}];',
    'const graph = {nodes,edges};',
    'const params = new URLSearchParams(location.search);',
    'function Fixture() {',
    '  const [open,setOpen] = useState(true);',
    '  const [preview,setPreview] = useState(null);',
    '  const placement = params.get("placement") ?? "right";',
    '  if(params.has("synthetic")) return <aside className="inspector"><InspectorPanel className="panel--flow" title="PARAM FLOW" collapsedLabel="Flow" open={open} onToggle={() => setOpen(!open)} fullRowToggle collapseDirection="vertical" actions={<button type="button" id="action" onClick={() => window.actionCount=(window.actionCount??0)+1}>Action</button>}>Panel body</InspectorPanel></aside>;',
    '  return <Inspector graph={graph} hostMode="panel" effectivePlacement={placement} width={Number(params.get("width")??320)} selectedNode={null} selectedNodeIds={[]} onFocusParamFlow={flow => {window.focusedFlow=flow; setPreview({...flow,origin:"manual"});}} activeFlowPreview={preview} />;',
    '}',
    'createRoot(document.getElementById("fixture")).render(<Fixture />);',
  ].join("\n");
  await require("esbuild").build({
    absWorkingDir: root,
    nodePaths: process.env.NODE_PATH.split(path.delimiter), loader: {".svg":"dataurl"},
    stdin:{contents:app,resolveDir:root,loader:"tsx"},
    bundle:true, jsx:"automatic", outfile:path.join(dir,"app.js"),
    define:{"process.env.NODE_ENV":'"production"'},
    plugins:[{name:"test-panel-export",setup(build){build.onLoad({filter:/Inspector\.tsx$/}, args => args.path === entry ? {contents:synthetic,loader:"tsx",resolveDir:path.dirname(entry)} : null);}}],
  });
  fs.writeFileSync(path.join(dir,"index.html"), '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="app.css"><style>body{min-height:1400px}#fixture{width:100%}</style><div id="fixture"></div><script src="app.js"></script>');
  let browser;
  let safetyStop = false;
  let minimum = os.freemem();
  const watchdog = setInterval(() => {
    minimum = Math.min(minimum, os.freemem());
    if (minimum <= 700 * MiB && !safetyStop) { safetyStop = true; void browser?.close().catch(() => {}); }
  }, 100);
  try {
    browser = await chromium.launch({ executablePath, args:["--disable-gpu", "--disable-background-networking"] });
    if (safetyStop) throw Error("700 MiB threshold");
    const page = await browser.newPage({ viewport:{width:850,height:620} });
    page.on("pageerror", error => console.error("Browser error:", error.message));
    const url = pathToFileURL(path.join(dir,"index.html")).href;
    const panel = page.locator(".panel--flow");
    const button = panel.locator(".panelToggleBtn");
    async function state(open) {
      await page.waitForFunction(open => {
        const b = document.querySelector(".panel--flow .panelToggleBtn");
        return b?.getAttribute("aria-expanded") === String(open) &&
          b.getAttribute("aria-label") === (open ? "Collapse PARAM FLOW" : "Expand PARAM FLOW") &&
          Boolean(document.querySelector(".panel--flow > .panelBody")) === open;
      }, open);
    }
    async function resetTransitions() {
      await button.evaluate(b => {
        window.transitionCount = 0;
        window.flowObserver?.disconnect();
        window.flowObserver = new MutationObserver(list => { window.transitionCount += list.length; });
        window.flowObserver.observe(b,{attributes:true,attributeFilter:["aria-expanded"]});
      });
    }
    async function once(open, action) {
      await resetTransitions();
      await action();
      await state(open);
      assert.equal(await page.evaluate(() => window.transitionCount), 1);
    }
    await page.goto(url);
    await state(false);
    await once(true, () => button.locator(".panelHeaderTitleText").click());
    await once(false, async () => {
      const pos = await button.boundingBox();
      const x = pos.x + pos.width - 5, y = pos.y + pos.height / 2;
      assert.ok(await page.evaluate(([x,y]) => document.elementFromPoint(x,y)?.classList.contains("panelToggleBtn"), [x,y]));
      await page.mouse.click(x,y);
    });
    await once(true, () => button.locator("svg").click());
    await page.reload();
    await state(true);
    assert.equal(await panel.locator(".multiFlowMapping").count(), 2);
    const selectedHeader = page.locator(".panel--selected .panelToggleBtn");
    await selectedHeader.focus();
    await page.keyboard.press("Tab");
    assert.ok(await button.evaluate(b => b === document.activeElement && b.matches(":focus-visible")));
    assert.ok(await button.evaluate(b => parseFloat(getComputedStyle(b).outlineWidth) > 0));
    await once(false, () => page.keyboard.press("Enter"));
    assert.ok(await button.evaluate(b => b === document.activeElement));
    await once(true, () => page.keyboard.press("Enter"));
    const scroll = () => page.evaluate(() => [window.scrollX,window.scrollY,document.querySelector(".inspectorBody").scrollTop]);
    const before = await scroll();
    await once(false, () => page.keyboard.press("Space"));
    await page.waitForTimeout(250);
    assert.deepEqual(await scroll(), before);
    assert.ok(await button.evaluate(b => b === document.activeElement));
    await once(true, () => page.keyboard.press("Space"));
    assert.ok(await button.evaluate(b => b === document.activeElement));
    assert.deepEqual(await panel.locator(".multiFlowMapping").allTextContents(), ["subtotal → total","code → currency"]);
    await panel.locator(".multiFlowMapping").first().click();
    assert.deepEqual(await page.evaluate(() => window.focusedFlow), {edgeId:"flow-a",sourceId:"caller",targetId:"callee"});
    await once(false, () => button.click());
    await once(true, () => button.click());
    assert.equal(await panel.locator(".inspectorFlowActiveTitle").textContent(), "Focused Parameter Flow");
    await selectedHeader.click();
    const selectedOpen = await selectedHeader.getAttribute("aria-expanded");
    await page.locator(".panel--selected .panelHeaderTitleText").click();
    assert.equal(await selectedHeader.getAttribute("aria-expanded"), selectedOpen);
    console.log("PASS browser T1–T7, T10–T12, active preview and Focus payload");
    await page.goto(url+"?synthetic");
    await state(true);
    const action = page.locator("#action");
    assert.ok(await action.evaluate(a => a.parentElement.previousElementSibling.matches(".panelToggleBtn") && !a.closest(".panelToggleBtn")));
    await button.focus();
    await page.keyboard.press("Tab");
    assert.ok(await action.evaluate(a => a === document.activeElement));
    await page.keyboard.press("Enter");
    await action.click();
    assert.equal(await page.evaluate(() => window.actionCount), 2);
    await state(true);
    console.log("PASS browser T8 synthetic sibling action pointer, keyboard and Tab");
    await page.goto(url+"?width=195");
    await state(true);
    assert.ok(await button.evaluate(b => b.scrollWidth <= b.clientWidth+1 && b.getBoundingClientRect().width <= b.parentElement.getBoundingClientRect().width));
    await page.goto(url+"?placement=bottom");
    await state(true);
    await once(false, () => button.locator(".panelHeaderTitleText").click());
    assert.equal(await button.locator(".panelHeaderTitleText").textContent(), "Flow");
    assert.ok(await button.evaluate(b => Math.abs(b.getBoundingClientRect().height - b.parentElement.getBoundingClientRect().height) < 2));
    console.log("PASS browser T9 narrow and folded bottom, title fits and folded button fills header");
  } finally {
    clearInterval(watchdog);
    await browser?.close().catch(() => {});
    console.log("Browser minimum sampled MiB:", Math.floor(minimum/MiB), "safety cutoff:", safetyStop);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
