// PIT-02A: React Flow canvas after "open an aggregate with the keyboard, then click a member end".
// Splices a probe into the aggregate-inspector suite (same setup and steps up to that point) and runs it.
// OBSERVE=1 takes screenshots before the click as well; that changes the timing and hid the failure in PIT-02A.
// PIT-02C variants: OPEN=mouse (click the badge), END=target (second end button), SZ=1 (Semantic Zoom turned on live, just before opening the aggregate:
// the suite's setup steps assume it is off).
// SWITCH=1: afterwards switch the renderer live, React Flow -> WebGL -> React Flow, three times.
// Usage: PANEL_WAIT_MS=500 VSCODE_EXE=... PLAYWRIGHT_CORE=... node probe-member-click.mjs <new-output-dir>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const suite = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "aggregate-inspector");
const source = fs.readFileSync(path.join(suite, "run.mjs"), "utf8").replace(/\r\n/g, "\n");
const from = source.indexOf('  await badge("dataflow", 2).focus();');
const to = source.indexOf("  // ---- collapse a folder that was expanded");
if (from < 0 || to < 0) throw new Error("run.mjs changed; update the splice points");
const wait = Number(process.env.PANEL_WAIT_MS ?? 500);
const probe = `
  const snap = async (label) => {
    const d = await frame.evaluate(() => {
      const nodes = [...document.querySelectorAll(".react-flow__node")];
      return { transform: document.querySelector(".react-flow__viewport").style.transform, nodes: nodes.length,
        hidden: nodes.filter((n) => getComputedStyle(n).visibility === "hidden").length, badges: document.querySelectorAll(".cgAggregateBadge").length,
        inspector: document.querySelectorAll(".aggregateItem").length };
    });
    d.tab = (await page.locator(".tabs-container .tab.active .label-name").allInnerTexts()).join(",");
    (result.probe ??= []).push({ label, panelWaitMs: ${wait}, ...d }); console.log(label, JSON.stringify(d));
    // PIT-02C: present only when the installed React Flow was instrumented for the investigation
    if (label === "3-later") {
      const trace = await frame.evaluate(() => globalThis.__rfTrace ?? null);
      if (trace) fs.writeFileSync(path.join(OUT, "rf-trace.json"), JSON.stringify(trace));
    }
    await page.screenshot({ path: path.join(OUT, label + ".png") });
  };
  const observe = ${process.env.OBSERVE === "1"};
  if (observe) await snap("0-before");
  if (${process.env.SZ === "1"}) {
    const settings = path.join(userData, "User", "settings.json");
    fs.writeFileSync(settings, JSON.stringify({ ...JSON.parse(fs.readFileSync(settings, "utf8")), "cogic.experimental.semanticZoom": true }));
    await sleep(3000); await snap("0-sz-on");
  }
  ${process.env.OPEN === "mouse" ? 'await badge("dataflow", 2).click();' : 'await badge("dataflow", 2).focus(); await page.keyboard.press("Enter");'} await sleep(${wait}); if (observe) await snap("1-panel-open");
  await frame.locator(".aggregateItem").nth(1).locator(".aggregateEndBtn").${process.env.END === "target" ? "last" : "first"}().click(); await sleep(2000); await snap("2-end-clicked");
  await sleep(6000); await snap("3-later");
  await frame.locator('button[title="Fit Graph"]').click(); await sleep(2000); await snap("4-after-fit");
  if (${process.env.SWITCH === "1"}) {
    const settings = path.join(userData, "User", "settings.json");
    const use = async (renderer) => {
      fs.writeFileSync(settings, JSON.stringify({ ...JSON.parse(fs.readFileSync(settings, "utf8")), "cogic.experimental.renderer": renderer }));
      await sleep(5000);
    };
    for (let i = 1; i <= 3; i++) {
      await use("webgl");
      (result.switches ??= []).push({ i, renderer: "webgl", ...(await frame.evaluate(() => ({ rfNodes: document.querySelectorAll(".react-flow__node").length, canvases: [...document.querySelectorAll("canvas")].filter((c) => c.getBoundingClientRect().width > 200).length }))) });
      await page.screenshot({ path: path.join(OUT, "switch-" + i + "-webgl.png") });
      await use("reactflow");
      await snap("switch-" + i + "-reactflow");
    }
    console.log(JSON.stringify(result.switches));
  }
  check("probe: canvas visible after member click", result.probe.find((p) => p.label === "3-later").hidden === 0, result.probe.find((p) => p.label === "3-later"));
  throw new Error("probe end");
`;
const temp = path.join(suite, "_probe.mjs");
let spliced = source.slice(0, from) + probe + source.slice(to);
fs.writeFileSync(temp, spliced);
try { await import(pathToFileURL(temp).href); } finally { fs.rmSync(temp, { force: true }); }
