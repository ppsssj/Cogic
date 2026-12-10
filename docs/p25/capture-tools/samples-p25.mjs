import fs from "node:fs";
import { attach, cogicFrame, sleep } from "./cap.mjs";
const ctx = await attach(), page = ctx.page, f = await cogicFrame(ctx);
const BS = String.fromCharCode(92); const OUT = ["C:", "tmp", "p25samples"].join(BS); fs.mkdirSync("C:/tmp/p25samples", { recursive: true });
const jobs = [["Graph Snapshot", "SVG", "checkout-graph.svg"], ["Graph Snapshot", "JPG", "checkout-graph.jpg"], ["Graph Data", null, "checkout-graph.json"], ["Analysis Report", null, "checkout-report.html"]];
if (!(await f.locator(".exportPanel").count())) { await f.locator('button[aria-label="Download"]').click(); await f.locator(".exportPanel").waitFor({ state: "visible" }); await sleep(900); }
for (const [out, fmt, name] of jobs) {
  const file = OUT + BS + name; try { fs.unlinkSync(file); } catch {}
  await f.getByRole("button", { name: "Save…", exact: true }).waitFor({ state: "visible" }); await sleep(2500);
  await f.getByRole("radio", { name: new RegExp("^" + out) }).check();
  if (fmt) await f.getByRole("radio", { name: fmt, exact: true }).check();
  await f.getByRole("button", { name: "Save…", exact: true }).click();
  const input = page.locator(".quick-input-widget input.input").first();
  await input.waitFor({ state: "visible", timeout: 20000 }); await sleep(300);
  await page.keyboard.press("Control+a"); await page.keyboard.type(file, { delay: 5 }); await page.keyboard.press("Enter");
  for (let i = 0; i < 150 && !fs.existsSync(file); i++) await sleep(200);
  await sleep(1500);
  console.log(name, fs.existsSync(file) ? fs.statSync(file).size : "MISSING");
}
await f.getByRole("button", { name: "Close Export", exact: true }).click(); await sleep(500);
process.exit(0);
