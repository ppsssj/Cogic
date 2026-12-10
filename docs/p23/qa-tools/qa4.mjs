import { ctxInit, generate, sleep } from "./dbg-common.mjs";
const { c, p, f, btn } = await ctxInit(1250, 330);
const errs = []; p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); }); p.on("pageerror", (e) => errs.push("PAGEERR " + String(e).slice(0, 200)));
await generate(f); await sleep(2500); await btn("Fit Graph", 400); await sleep(1500); await btn("Fit Graph", 400); await sleep(1500);
// zoom to symbol level via the Symbol level button
await f.locator('button[title="Symbols with their signatures"]').first().click(); await sleep(2500); await btn("Fit Graph", 400); await sleep(1800);
const r = await f.evaluate(() => {
  const d = window.__cogicWebglDebug, g = d.geometry(); const out = { nodes: g.nodes.length, vp: g.viewport, miss: [], edgeHits: 0, routes: 0, offscreen: 0, overlap: [] };
  const cv = document.querySelector("canvas").getBoundingClientRect();
  const code = g.nodes.filter((n) => n.kind === "code" || !/group|folder|file/.test(n.kind || ""));
  const parents = new Set(g.nodes.map((n) => n.parent).filter(Boolean));
  for (const n of g.nodes) {
    if (parents.has(n.id)) continue;
    const cx = n.rect.x + n.rect.w / 2, cy = n.rect.y + n.rect.h / 2;
    const inView = cx > cv.x && cx < cv.x + cv.width && cy > cv.y && cy < cv.y + cv.height;
    if (!inView) { out.offscreen++; continue; }
    const h = d.hitAt(cx, cy); const hit = h.id; if (hit !== n.id && !(h.others || []).includes(n.id)) out.miss.push({ id: n.title, kind: n.kind, got: h.type + ":" + String(hit).slice(-30) });
  }
  // sibling overlap among code nodes with same parent
  const byP = {}; for (const n of g.nodes) (byP[n.parent || "root"] ||= []).push(n);
  for (const [k, arr] of Object.entries(byP)) for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) { const a = arr[i].rect, b = arr[j].rect; if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) out.overlap.push([arr[i].title, arr[j].title]); }
  out.keys = Object.keys(g.nodes[0] || {});
  return out;
});
const bk = {}; for (const m of r.miss) bk[m.kind] = (bk[m.kind] || 0) + 1; console.log(JSON.stringify({ nodes: r.nodes, missByKind: bk, offscreen: r.offscreen, overlap: r.overlap }));
await p.screenshot({ path: "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/shots/qa-sym.png" });
console.log("errors", JSON.stringify(errs)); process.exit(0);
