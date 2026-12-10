import { ctxInit, generate, sleep } from "./dbg-common.mjs";
import { frameOffset } from "./cap.mjs";
const { c, p, f, btn } = await ctxInit(1250, 330);
const errs = []; p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); }); p.on("pageerror", (e) => errs.push("PAGEERR " + String(e).slice(0, 200)));
const SD = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/qa5-";
const check = async (tag) => {
  await sleep(1600);
  const r = await f.evaluate(() => {
    const d = window.__cogicWebglDebug; const b = d.bodies?.() ?? []; const g = d.geometry();
    const by = new Map(b.map((x) => [x.id, x])); const bad = [];
    for (const x of b) { const par = x.parent && by.get(x.parent); if (!par || !x.painted || !par.painted || x.alpha?.container < 0.99) continue;
      const a = x.painted, q = par.painted; if (a.x < q.x - 1.5 || a.y < q.y - 1.5 || a.x + a.w > q.x + q.w + 1.5 || a.y + a.h > q.y + q.h + 1.5) bad.push(x.id.slice(-24)); }
    return { bodies: b.length, nodes: g.nodes.length, overhang: bad, sample: b[0] ? Object.keys(b[0]) : [] };
  });
  console.log(tag, JSON.stringify(r)); await p.screenshot({ path: SD + tag + ".png" }); return r;
};
const L = (t) => f.locator(`button[title="${t}"]`).first();
await generate(f); await sleep(2500); await btn("Fit Graph", 400); await sleep(1200); await btn("Fit Graph", 400);
await check("base");
// rapid level switching + chips
for (const t of ["Folders, relations aggregated between them", "Symbols with their signatures", "Files, relations aggregated between them", "Symbols with their signatures"]) { await L(t).click(); await sleep(120); }
await f.getByRole("button", { name: "Functions", exact: true }).click(); await sleep(100); await f.getByRole("button", { name: "All", exact: true }).click();
await check("rapid-levels");
// search + focus
const o = await frameOffset(c);
await f.getByPlaceholder(/Search nodes/).fill("price"); await sleep(1500); await check("search-price");
await p.keyboard.press("Enter"); await sleep(1500); await check("search-enter");
await f.getByPlaceholder(/Search nodes/).fill(""); await sleep(800);
await btn("Re-layout for this canvas shape", 300); await check("relayout");
console.log("errors", JSON.stringify(errs)); process.exit(0);
