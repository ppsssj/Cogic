import { attach, cogicFrame, sleep } from "./cap.mjs";
import fs from "node:fs";
const ctx = await attach(9334), p = ctx.page, f = await cogicFrame(ctx);
const san = (s) => s.replace(/<WS>/gi, "<WS>").replace(/<WS>/gi, "<WS>");
const out = process.argv[2] ?? "s1"; fs.mkdirSync(out, { recursive: true });
const rows = [];
const fit = async () => { const b = f.locator('button[title="Fit Graph"]').first(); if (await b.count()) { await b.click(); await sleep(900); return true; } return false; };
console.log("fit btn", await fit());
for (const lv of ["Folder", "File", "Symbol", "Detail", "Folder", "Symbol"]) {
  await f.locator(`.viewOption[data-view="${lv.toLowerCase()}"]`).click(); await sleep(2200); await fit(); await sleep(800);
  const applied = await f.evaluate(() => document.querySelector(".viewControl")?.getAttribute("data-applied-level"));
  const g = await f.evaluate(() => window.__cogicWebglDebug.geometry());
  const kinds = {}; for (const n of g.nodes) kinds[n.kind] = (kinds[n.kind] || 0) + 1;
  const tag = `${rows.length}-${lv.toLowerCase()}`;
  fs.writeFileSync(`${out}/${tag}.geometry.json`, san(JSON.stringify(g)));
  await p.screenshot({ path: `${out}/${tag}.png` });
  rows.push({ step: rows.length, click: lv, applied, nodes: g.nodes.length, kinds, edges: g.edges.length, badges: g.badges?.length ?? 0 });
  console.log(JSON.stringify(rows.at(-1)));
}
fs.writeFileSync(`${out}/levels.json`, JSON.stringify(rows, null, 1));
process.exit(0);
