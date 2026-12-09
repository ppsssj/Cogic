import { ctxInit, generate, sleep, glide, clickAt, linger } from "./dbg-common.mjs";
const { c, p, f, btn, point } = await ctxInit(1250, 330);
const errs = []; p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); }); p.on("pageerror", (e) => errs.push("PAGEERR " + String(e).slice(0, 200)));
const SD = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/qa7-";
const panel = async (t) => { const s = (await f.locator(".graphDebuggerControls").innerText().catch(() => "(none)")).replace(/\s+/g, " ").slice(0, 420); console.log("##", t, "::", s); };
const click = async (n) => { const q = await point(n); await glide(c, q.x, q.y, 500); await clickAt(c, q.x, q.y, 150); await sleep(900); };
await generate(f); await sleep(2000); await btn("Fit Graph", 300); await sleep(1200);
await btn("Graph Debugger"); await sleep(1000); await panel("opened");
await btn("Pick Start"); await click("checkoutCart()"); await panel("start set");
await btn("Pick End"); await click("checkoutCart()"); await panel("end=start");
await p.screenshot({ path: SD + "same.png" });
await btn("Pick End"); await click("addVat()"); await panel("end addVat");
await btn("Explore paths"); await sleep(2500); await panel("explore");
// reverse: start addVat, end checkoutCart
await btn("Pick Start").catch(() => console.log("no Pick Start")); await click("addVat()"); await panel("start=addVat");
await btn("Pick End"); await click("checkoutCart()"); await panel("reverse end");
await btn("Explore paths").catch(() => console.log("no explore")); await sleep(2500); await panel("reverse explore");
await p.screenshot({ path: SD + "reverse.png" });
// mode tabs
for (const t of ["Compare", "Runtime", "Static"]) { await f.getByRole("tab", { name: t }).or(f.getByRole("button", { name: t, exact: true })).first().click().catch((e) => console.log("tab fail", t)); await sleep(1200); await panel("tab " + t); }
await p.screenshot({ path: SD + "tabs.png" });
// Escape during pick
await btn("Pick Start").catch(() => {}); await p.keyboard.press("Escape"); await sleep(600); await panel("esc during pick");
// regenerate while endpoints set
await btn("Generate", 300); await sleep(4000); await panel("after regenerate");
console.log("errors", JSON.stringify(errs)); process.exit(0);
