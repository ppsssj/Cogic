import { ctxInit, generate, sleep } from "./dbg-common.mjs";
const { c, p, f, btn, point } = await ctxInit();
await generate(f); await sleep(1200);
await btn("Graph Debugger", 400); await sleep(500);
await btn("Static", 300);
await btn("Pick Start", 300); let q = await point("checkoutCart()"); await (await import("./dbg-common.mjs")).clickAt(c, q.x, q.y, 400); await sleep(500);
await btn("Pick End", 300); q = await point("addVat()"); await (await import("./dbg-common.mjs")).clickAt(c, q.x, q.y, 400); await sleep(500);
await btn("Runtime", 300); await sleep(800);
// breakpoint on the line that calls checkoutCart at top level (real gutter click)
const y = await p.evaluate(() => { const l = [...document.querySelectorAll(".monaco-editor .view-line")].find((e) => e.textContent.includes("grandTotal = checkoutCart(")); if (!l) return null; const r = l.getBoundingClientRect(); return r.y + r.height / 2; });
console.log("bp line y", y);
if (y) { await p.mouse.move(63, y); await sleep(300); await p.mouse.click(63, y); await sleep(500); }
console.log((await f.locator(".graphDebuggerControls").innerText()).slice(0, 700));
await p.screenshot({ path: "rt-setup.png" });
process.exit(0);
