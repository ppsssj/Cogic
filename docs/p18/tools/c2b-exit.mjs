// P18-C2B: exit the isolated review instance (its own user-data folder) through File > Exit, so the next launch starts
// a fresh instance with one window. Usage: node c2b-exit.mjs [port]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? "C:/dev/p13/review-workbench/node_modules/playwright-core");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let b;
try { b = await chromium.connectOverCDP(`http://127.0.0.1:${process.argv[2] ?? 9352}`); } catch { console.log("no instance"); process.exit(0); }
const p = b.contexts().flatMap((c) => c.pages()).find((x) => x.url().includes("workbench"));
if (!p) { console.log("no window"); process.exit(0); }
await p.keyboard.press("Escape").catch(() => {});
await p.locator(".menubar-menu-button", { hasText: "File" }).first().click();
await sleep(700);
const exit = p.locator(".action-menu-item", { hasText: /^Exit$/ });
console.log("exit items", await exit.count());
await exit.first().click().catch((e) => console.log(String(e).slice(0, 100)));
await sleep(2500);
const dont = p.locator(".monaco-dialog-box button", { hasText: /Don't Save/ });
if (await dont.count().catch(() => 0)) { await dont.first().click().catch(() => {}); }
process.exit(0);
