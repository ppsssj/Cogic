// PIT-02A: React Flow canvas after "open an aggregate with the keyboard, then click a member end".
// Splices a probe into the aggregate-inspector suite (same setup and steps up to that point) and runs it.
// OBSERVE=1 takes screenshots before the click as well; that changes the timing and hid the failure in PIT-02A.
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
        hidden: nodes.filter((n) => getComputedStyle(n).visibility === "hidden").length, badges: document.querySelectorAll(".cgAggregateBadge").length };
    });
    (result.probe ??= []).push({ label, panelWaitMs: ${wait}, ...d }); console.log(label, JSON.stringify(d));
    await page.screenshot({ path: path.join(OUT, label + ".png") });
  };
  const observe = ${process.env.OBSERVE === "1"};
  if (observe) await snap("0-before");
  await badge("dataflow", 2).focus(); await page.keyboard.press("Enter"); await sleep(${wait}); if (observe) await snap("1-panel-open");
  await frame.locator(".aggregateItem").nth(1).locator(".aggregateEndBtn").first().click(); await sleep(2000); await snap("2-end-clicked");
  await sleep(6000); await snap("3-later");
  await frame.locator('button[title="Fit Graph"]').click(); await sleep(2000); await snap("4-after-fit");
  check("probe: canvas visible after member click", result.probe.find((p) => p.label === "3-later").hidden === 0, result.probe.find((p) => p.label === "3-later"));
  throw new Error("probe end");
`;
const temp = path.join(suite, "_probe.mjs");
fs.writeFileSync(temp, source.slice(0, from) + probe + source.slice(to));
try { await import(pathToFileURL(temp).href); } finally { fs.rmSync(temp, { force: true }); }
