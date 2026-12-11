import { ctxInit, linger, glide, clickAt, sleep } from "./dbg-common.mjs";
import fs from "node:fs";
const { c, p, f, btn } = await ctxInit(1000, 600);
fs.mkdirSync("s4", { recursive: true });
const panel = async () => (await f.locator(".graphDebuggerControls").innerText().catch(() => "")).replace(/\s+/g, " ");
const geo = async () => (JSON.stringify(await f.evaluate(() => window.__cogicWebglDebug.geometry()))).replace(/<WS>/gi, "<WS>");
const shot = async (n) => { await p.screenshot({ path: `s4/${n}.png` }); fs.writeFileSync(`s4/${n}.panel.txt`, await panel()); };
if (!(await f.getByRole("button", { name: "Runtime", exact: true }).count())) { await btn("Graph Debugger", 400); await sleep(900); }
await btn("Runtime", 300); await sleep(800);
const y = await p.evaluate(() => { const l = [...document.querySelectorAll(".monaco-editor .view-line")].find((e) => e.textContent.replace(/\u00a0/g, " ").includes("grandTotal = checkoutCart(")); if (!l) return null; const r = l.getBoundingClientRect(); return r.y + r.height / 2; });
console.log("bp line y", y);
const before = await p.locator(".monaco-editor .codicon-debug-breakpoint").count();
if (y && !before) { await p.mouse.move(63, y); await sleep(300); await p.mouse.click(63, y); await sleep(700); }
console.log("breakpoints", await p.locator(".monaco-editor .codicon-debug-breakpoint, .debug-breakpoint").count());
await shot("0-runtime-setup");
await clickAt(c, 300, 600, 700); await linger(300);
await p.keyboard.press("F5");
try { await f.getByText("Debug session: paused.", { exact: false }).first().waitFor({ timeout: 40000 }); } catch (e) { console.log("NO PAUSE", e.message.slice(0, 60)); await p.screenshot({ path: "s4/nopause.png" }); console.log(await panel()); process.exit(1); }
await linger(1500); await shot("1-paused");
await btn("Observe Start–End"); await f.getByText("Waiting for Start", { exact: true }).waitFor({ timeout: 15000 }); await linger(700); await shot("2-waiting-for-start");
await p.keyboard.press("F5");
await f.getByText("Observing", { exact: true }).waitFor({ timeout: 20000 }); await linger(1200); await shot("3-observing");
for (let i = 1; i <= 2; i++) { await btn("Step and sample"); await sleep(3500); await linger(500); await shot(`4-step${i}`); }
fs.writeFileSync("s4/runtime-after-steps.geometry.json", await geo());
await p.keyboard.press("F5");
await f.getByText("Completed", { exact: true }).waitFor({ timeout: 25000 }); await linger(1800); await shot("5-completed");
await btn("Compare", 800); await linger(2500); await shot("6-compare");
fs.writeFileSync("s4/compare.geometry.json", await geo());
console.log("COMPARE", (await panel()).slice(0, 2500));
process.exit(0);
