import { ctxInit, record, linger, glide, clickAt, generate, sleep } from "./dbg-common.mjs";
const { c, p, f, btn, point } = await ctxInit();
await generate(f); await sleep(1500);
console.log("nodes", JSON.stringify(await f.evaluate(() => window.__cogicWebglDebug.geometry().nodes.map((n) => n.title))));
const r = record(c, "static");
try {
  await linger(900); await btn("Graph Debugger"); await linger(1100);
  await btn("Pick Start"); let q = await point("checkoutCart()"); await glide(c, q.x, q.y, 800); await linger(700); await clickAt(c, q.x, q.y, 150); await linger(1500);
  await btn("Pick End"); q = await point("addVat()"); await glide(c, q.x, q.y, 900); await linger(1800); await clickAt(c, q.x, q.y, 150); await linger(1200);
  await btn("Explore paths"); await linger(3000);
  console.log("PANEL", (await f.locator(".graphDebuggerControls").innerText()).slice(0, 1400));
} finally { console.log(JSON.stringify(await r.stop(500))); }
process.exit(0);
