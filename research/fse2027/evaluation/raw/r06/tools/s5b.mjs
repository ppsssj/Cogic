import { attach, cogicFrame, frameOffset, sleep } from "./cap.mjs";
import { clickAt } from "./show.mjs";
import fs from "node:fs";
const ctx = await attach(9334), p = ctx.page, f = await cogicFrame(ctx);
const san = (s) => s.replace(/<WS>/gi, "<WS>");
const geo = () => f.evaluate(() => window.__cogicWebglDebug.geometry());
const lvl = () => f.evaluate(() => document.querySelector(".viewControl")?.getAttribute("data-applied-level"));
await f.locator(`.viewOption[data-view="symbol"]`).click(); await sleep(1500);
await f.locator('button[title="Fit Graph"]').click(); await sleep(1500);
const o = await frameOffset(ctx); ctx.cursor = { x: 1200, y: 700 };
let g = await geo(); const es = g.nodes.find((n) => /estimateShipping/.test(n.title)); console.log("es rect after fit", JSON.stringify(es.rect), "vp", JSON.stringify(g.viewport));
await clickAt(ctx, o.dx + es.rect.x + es.rect.w / 2, o.dy + es.rect.y + es.rect.h / 2, 700, { modifiers: ["Control"] }); await sleep(1800);
const state = async (tag) => { const gg = await geo(); fs.writeFileSync(`s5/${tag}.geometry.json`, san(JSON.stringify(gg))); await p.screenshot({ path: `s5/${tag}.png` }); const b = await f.locator("body").innerText(); const i = b.indexOf("Focus"); console.log(tag, await lvl(), "|", b.slice(Math.max(0, i), i + 90).replace(/\n/g, " "), "| edges", gg.edges.length, "dim nodes", gg.nodes.filter(n=>n.kind==="code"&&n.alpha<1).length); };
await state("1-multifocus");
for (const v of ["file", "folder", "symbol"]) { await f.locator(`.viewOption[data-view="${v}"]`).click(); await sleep(2200); await state(`2-multifocus-${v}`); }
process.exit(0);
