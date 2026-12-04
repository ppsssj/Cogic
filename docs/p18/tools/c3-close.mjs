// P18-C2B: close the review window whose title contains WS_TITLE (Ctrl+Shift+W in that window only).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? "C:/dev/p13/review-workbench/node_modules/playwright-core");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let b;
try { b = await chromium.connectOverCDP(`http://127.0.0.1:${process.argv[2] ?? 9352}`); } catch { process.exit(0); }
for (const p of b.contexts().flatMap((c) => c.pages()).filter((x) => x.url().includes("workbench"))) {
  if (!(await p.title().catch(() => "")).includes(process.env.WS_TITLE ?? "\u0000")) continue;
  await p.keyboard.press("Escape").catch(() => {});
  await p.keyboard.press("Control+Shift+W").catch(() => {});
  await sleep(2500);
  console.log("closed", process.env.WS_TITLE);
}
process.exit(0);
