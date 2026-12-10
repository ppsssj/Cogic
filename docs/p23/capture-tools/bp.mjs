import { attach, sleep } from "./cap.mjs";
const c = await attach(9334), p = c.page;
const y = await p.evaluate(() => { const l = [...document.querySelectorAll(".monaco-editor .view-line")].find((e) => e.textContent.replace(/\u00a0/g, " ").includes("grandTotal = checkoutCart(")); if (!l) return null; const r = l.getBoundingClientRect(); return r.y + r.height / 2; });
console.log("y", y);
if (y) { await p.mouse.move(63, y); await sleep(300); await p.mouse.click(63, y); await sleep(600); }
await p.screenshot({ path: "bp.png" }); process.exit(0);
