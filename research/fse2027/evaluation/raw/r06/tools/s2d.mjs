import { attach, cogicFrame, frameOffset, sleep } from "./cap.mjs";
import { clickAt } from "./show.mjs";
import fs from "node:fs";
const ctx = await attach(9334), p = ctx.page, f = await cogicFrame(ctx);
const san = (s) => s.replace(/<WS>/gi, "<WS>");
const geo = () => f.evaluate(() => window.__cogicWebglDebug.geometry());
const lvl = () => f.evaluate(() => document.querySelector(".viewControl")?.getAttribute("data-applied-level"));
const sel = async () => (await geo()).nodes.filter((n) => n.selected).map((n) => n.title);
const inspName = async () => { const t = await f.locator("body").innerText(); const i = t.indexOf("SELECTED NODE"); return t.slice(i, i + 140).replace(/\n/g, " | "); };
const log = []; const rec = (k, v) => { log.push({ k, v }); console.log(k, JSON.stringify(v)); };
ctx.cursor = { x: 1200, y: 600 };
// 1. open source via inspector button
await clickAt(ctx, 1811, 344, 600); await sleep(1500);
await p.screenshot({ path: "s2/4-source-jump.png" });
rec("source-jump status", (await p.locator(".statusbar").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 200));
rec("editor selection line", await p.evaluate(() => { const l = document.querySelector(".monaco-editor .current-line"); return l ? l.getBoundingClientRect().y : null; }));
// 2. level round trip with the selection
const before = await sel(); rec("selected before", { before, insp: await inspName() });
for (const v of ["file", "folder", "file", "symbol"]) {
  await f.locator(`.viewOption[data-view="${v}"]`).click(); await sleep(2200);
  rec("after " + v, { applied: await lvl(), selected: await sel(), insp: await inspName() });
  await p.screenshot({ path: `s2/5-roundtrip-${v}-${log.length}.png` });
}
fs.writeFileSync("s2/roundtrip.json", JSON.stringify(log, null, 1));
process.exit(0);
