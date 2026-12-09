import { ctxInit, record, linger, glide, clickAt, sleep } from "./dbg-common.mjs";
import { drag } from "./show.mjs";
const { c, p, f, btn } = await ctxInit(1000, 600);
const panel = async () => (await f.locator(".graphDebuggerControls").innerText().catch(() => "")).replace(/\s+/g, " ");
const r = record(c, "runtime");
try {
  await linger(900);
  await clickAt(c, 300, 600, 700); await linger(300);               // focus the editor like a user, then start debugging
  await p.keyboard.press("F5");
  await f.getByText("Debug session: paused.", { exact: false }).first().waitFor({ timeout: 30000 });
  await linger(1500);
  await btn("Observe Start–End");
  await f.getByText("Waiting for Start", { exact: true }).waitFor({ timeout: 15000 });
  await linger(900);
  await p.keyboard.press("F5");
  await f.getByText("Observing", { exact: true }).waitFor({ timeout: 20000 });
  await linger(1200);
  console.log("OBSERVING", (await panel()).slice(0, 500));
  await btn("Step and sample"); await sleep(3500); await linger(600);
  console.log("AFTER STEP", (await panel()).slice(0, 700));
  const body = await f.locator(".inspectorBody").boundingBox().catch(() => null);
  if (body) { await glide(c, body.x + body.width * 0.7, body.y + body.height * 0.7, 700); await p.mouse.wheel(0, 900); await sleep(1200); await linger(1500); await p.mouse.wheel(0, -900); await sleep(900); }
  await btn("Step and sample"); await sleep(3000); await linger(900);
  console.log("INSPECTOR", (await f.locator(".inspector").innerText().catch(() => "")).replace(/\s+/g, " ").slice(-700));
  // Follow Execution: on, the camera moves to the current frame; pan away by hand, then return to it.
  const vp = () => f.evaluate(() => { const v = window.__cogicWebglDebug.geometry().viewport; return [Math.round(v.x), Math.round(v.y), +v.zoom.toFixed(3)]; });
  const cb = await f.locator(".canvasFlow").boundingBox();
  console.log("vp before follow", await vp());
  await btn("Follow Execution Off"); await linger(500);
  await btn("Step and sample"); await sleep(3000); await linger(1200);
  console.log("vp after follow step", await vp());
  const kinds = Object.fromEntries((await f.evaluate(() => window.__cogicWebglDebug.geometry().nodes.map((n) => [n.id, n.kind]))));
  let start = null;
  for (let gy = 0.15; gy < 0.9 && !start; gy += 0.05) for (let gx = 0.1; gx < 0.8 && !start; gx += 0.05) {
    const x = cb.x + cb.width * gx, y = cb.y + cb.height * gy;
    const top = await f.evaluate(([a, b]) => document.elementFromPoint(a, b)?.tagName, [x, y]);
    const h = await f.evaluate(([a, b]) => window.__cogicWebglDebug.hitAt(a, b), [x, y]);
    if (top === "CANVAS" && (!h || !h.id || (h.type === "node" && kinds[h.id] && kinds[h.id] !== "code")) && x + cb.width * 0.15 < cb.x + cb.width - 20 && y > cb.y + 80) start = { x, y };
  }
  console.log("pan start", start);
  await glide(c, start.x, start.y, 700); await sleep(150);
  await drag(c, Math.min(cb.width * 0.12, cb.x + cb.width - 20 - start.x), -Math.min(cb.height * 0.12, start.y - cb.y - 20), 1200, cb); await linger(900);
  console.log("vp panned away", await vp());
  await btn("Return to current frame"); await sleep(1200); await linger(1500);
  console.log("vp returned", await vp());
  await p.keyboard.press("F5");
  await f.getByText("Completed", { exact: true }).waitFor({ timeout: 20000 });
  await linger(2000);
  console.log("DONE", (await panel()).slice(0, 600));
  console.log("T_COMPLETED", r.now());
  await btn("Fit Graph", 700); await linger(1200);
  await btn("Compare", 800); await linger(2500);
  console.log("COMPARE", (await f.locator(".graphDebuggerControls").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 1600));
  const ib = await f.locator(".inspectorBody, .graphDebuggerControls").first().boundingBox().catch(() => null);
  if (ib) { await glide(c, ib.x + ib.width / 2, ib.y + ib.height * 0.6, 700); await p.mouse.wheel(0, 500); await linger(2000); await p.mouse.wheel(0, -500); await linger(1200); }
} finally { console.log(JSON.stringify(await r.stop(600))); }
process.exit(0);
