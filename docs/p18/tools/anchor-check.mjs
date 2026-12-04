// P18-B anchor verification in the real panel (both before = v0.1.0 and after = P18-B builds, same script).
// Opens FILE at DEPTH, then for each STATE measures every drawn edge end in WORLD coordinates (independent of the
// camera) and in screen px:
//   member ends  — an end on a card with member rows, inside a row's band: distance to the row edge and to the card
//                  border (world px). "onBorder": within 1.5 world px of the card border (the P18-A defect).
//   header ends  — an end on such a card above its first row (class header band).
//   between rows — an end inside the card body but in no row band (anomaly).
//   concentration — ends sharing one world point (rounded to 1 px): max, and points with >= 3 ends.
// States: symbol, detail, file, folder, auto (Auto + wheel), focus2 (click one member row, Ctrl+click another),
//         transition (File -> Symbol, sampled), detailTransition (Symbol -> Detail, sampled),
//         reactflow (same graph in React Flow: per edge id, the distance between React Flow's and WebGL's world ends).
// Usage: CDP_PORT=9339 FILE=src/shapes.ts DEPTH=2 STATES=... SETTINGS=<profile settings.json> node anchor-check.mjs <out.json> [shotDir] [tag]
import fs from "node:fs";
import { attach, cogicFrame, command, dismissPopups, frameOffset, sleep, done } from "./cap.mjs";
const OUT = process.argv[2] ?? "anchor-check.json";
const SHOTS = process.argv[3] ?? null;
const TAG = process.argv[4] ?? "run";
const FILE = process.env.FILE ?? "src/shapes.ts";
const DEPTH = process.env.DEPTH ?? "2";
const STATES = (process.env.STATES ?? "symbol,detail,file,auto,focus2,transition,detailTransition,reactflow").split(",");
const SETTINGS = process.env.SETTINGS ?? null;
const ctx = await attach(Number(process.env.CDP_PORT ?? 9339));
const page = ctx.page;
await dismissPopups(ctx);
const base = FILE.split("/").pop();
await page.keyboard.press("Control+P");
const qi = page.locator(".quick-input-widget input.input"); await qi.waitFor({ state: "visible", timeout: 10000 });
await qi.fill(FILE);
let rn = ""; for (let i = 0; i < 40; i++) { await sleep(150); rn = (await page.locator(".quick-input-list .monaco-list-row.focused .label-name").first().innerText().catch(() => "")).trim(); if (rn === base) break; }
if (rn !== base) { await page.keyboard.press("Escape"); throw new Error("quick open row " + rn); }
await page.keyboard.press("Enter"); await sleep(1200);
if (!(await page.locator(".tab", { hasText: "Cogic" }).count())) await command(ctx, "Cogic: Open Editor Panel");
else { await page.locator(".tab", { hasText: "Cogic" }).first().click(); await sleep(1500); }
const f = await cogicFrame(ctx);
await sleep(1500);
await f.locator('select[aria-label="Graph depth"]').selectOption(DEPTH).catch(() => {});
await sleep(300);
await f.getByRole("button", { name: "Generate", exact: true }).click();
for (let i = 0; i < 120; i++) { await sleep(250); if (await f.evaluate(() => (window.__cogicWebglDebug?.geometry?.().nodes.length ?? 0) > 0).catch(() => false)) break; }
await sleep(2000);
const hideI = f.locator('button[title="Hide Inspector (I)"]'); if (await hideI.count()) { await hideI.first().click(); await sleep(600); }
const view = async (v) => { await f.locator(`.viewOption[data-view="${v}"]`).click(); await sleep(1500); };
const fit = async () => { await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1300); };

/** WebGL: world-space ends, rows, cards (in the page; returns the measured summary and per-edge ends). */
const measure = (label) => f.evaluate((label) => {
  const g = window.__cogicWebglDebug.geometry();
  const r = document.querySelector(".cgWebgl canvas").getBoundingClientRect();
  const z = g.viewport.zoom, vx = g.viewport.x, vy = g.viewport.y;
  const W = (p) => ({ x: (p.x - r.left - vx) / z, y: (p.y - r.top - vy) / z });
  const WR = (b) => ({ x: (b.x - r.left - vx) / z, y: (b.y - r.top - vy) / z, w: b.w / z, h: b.h / z });
  const cards = new Map(g.nodes.filter((n) => n.kind === "code").map((n) => [n.id, { title: n.title, box: WR(n.drawn ?? n.rect), rows: n.children.map((c) => ({ id: c.id, title: c.title, box: WR(c.rect) })) }]));
  const ends = [];
  const memberDist = [], border = [], header = [], between = [];
  for (const e of g.edges) {
    if (!e.points.length) continue;
    for (const [which, p, nodeId] of [["s", e.points[0], e.source], ["t", e.points[e.points.length - 1], e.target]]) {
      const w = W(p);
      ends.push({ id: e.id, which, x: +w.x.toFixed(2), y: +w.y.toFixed(2) });
      const c = cards.get(nodeId);
      if (!c || !c.rows.length) continue;
      const row = c.rows.find((k) => w.y >= k.box.y - 0.5 && w.y <= k.box.y + k.box.h + 0.5);
      const firstTop = Math.min(...c.rows.map((k) => k.box.y));
      const dBorder = Math.min(Math.abs(w.x - c.box.x), Math.abs(w.x - (c.box.x + c.box.w)));
      if (row) {
        const dRow = Math.min(Math.abs(w.x - row.box.x), Math.abs(w.x - (row.box.x + row.box.w)));
        memberDist.push(dRow); if (dBorder <= 1.5) border.push(`${c.title}/${row.title}`);
      } else if (w.y < firstTop) header.push(c.title);
      else between.push(`${c.title} y=${w.y.toFixed(1)}`);
    }
  }
  const pts = new Map();
  for (const e of ends) { const k = `${Math.round(e.x)},${Math.round(e.y)}`; pts.set(k, (pts.get(k) ?? 0) + 1); }
  const counts = [...pts.values()].sort((a, b) => b - a);
  const q = (a, f) => (a.length ? +[...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(f * a.length))].toFixed(2) : null);
  return {
    label, zoom: +z.toFixed(3), edges: g.edges.length, ends: ends.length,
    member: { ends: memberDist.length, dRowP50: q(memberDist, 0.5), dRowMax: q(memberDist, 1), onCardBorder: border.length, onCardBorderExamples: border.slice(0, 6) },
    classHeaderEnds: header.length, betweenRows: between.length, betweenExamples: between.slice(0, 4),
    concentration: { maxAtOnePoint: counts[0] ?? 0, pointsWith3plus: counts.filter((n) => n >= 3).length },
    worldEnds: ends,
  };
}, label);
const strip = (m) => { const { worldEnds, ...rest } = m; return rest; };

const out = { tag: TAG, file: FILE, depth: DEPTH, states: {} };
const shot = async (name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const b = await f.locator(".canvasFlow").boundingBox(); await page.mouse.move(b.x + b.width - 4, b.y + b.height - 4); await sleep(200); await page.screenshot({ path: `${SHOTS}\\${TAG}-${base}-${name}.png`, clip: { x: b.x, y: b.y, width: b.width, height: b.height } }); };
const rowsOnScreen = async () => f.evaluate(() => window.__cogicWebglDebug.geometry().nodes.flatMap((n) => n.children.map((c) => ({ card: n.title, title: c.title, rect: c.rect }))));

for (const st of STATES) {
  try {
    if (["symbol", "detail", "file", "folder"].includes(st)) {
      await view(st); await fit();
      const m = await measure(st); out.states[st] = m; await shot(st);
    } else if (st === "auto") {
      await view("auto"); await fit();
      const b = await f.locator(".canvasFlow").boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -120); await sleep(120); }
      await sleep(1500);
      const level = await f.evaluate(() => document.querySelector('.viewOption[aria-pressed="true"]')?.textContent?.trim() ?? null);
      const m = await measure(`auto (${level})`); out.states.auto = m; await shot("auto");
    } else if (st === "focus2") {
      await view("symbol"); await fit();
      const rows = await rowsOnScreen();
      const a = rows.find((r) => /describe|priceCart/.test(r.title)) ?? rows[0];
      // the second row from the same class card when possible: a click reframes the camera around the first card
      const b2 = rows.find((r) => /report|placeOrder/.test(r.title) && r.title !== a?.title) ?? rows.find((r) => r.card === a?.card && r.title !== a?.title) ?? rows.find((r) => r.title !== a?.title);
      if (!a || !b2) throw new Error("focus2: rows not found");
      // P18-C1 fix: geometry rects are in the webview frame's coordinates; clicks need the frame's page offset
      // (until P18-C1 they were missing it, and focus was never applied: focusBar stayed empty).
      const o = await frameOffset(ctx);
      await page.mouse.click(a.rect.x + Math.min(40, a.rect.w * 0.3) + o.dx, a.rect.y + a.rect.h / 2 + o.dy); await sleep(1200);
      // after the click the camera is reframed: choose the second row among the rows now visible inside the canvas
      const canvasRect = await f.evaluate(() => document.querySelector(".cgWebgl canvas").getBoundingClientRect().toJSON());
      const visible = (await rowsOnScreen()).filter((r) => r.title !== a.title && r.rect.x > canvasRect.left + 4 && r.rect.y > canvasRect.top + 4 && r.rect.x + r.rect.w * 0.4 < canvasRect.right - 4 && r.rect.y + r.rect.h < canvasRect.bottom - 4);
      const r2 = visible.find((r) => r.title === b2.title) ?? visible.find((r) => r.card === a.card) ?? visible[0];
      if (!r2) throw new Error("focus2: no second row visible after the first click");
      await page.keyboard.down("Control"); await page.mouse.click(r2.rect.x + Math.min(40, r2.rect.w * 0.3) + o.dx, r2.rect.y + r2.rect.h / 2 + o.dy); await page.keyboard.up("Control"); await sleep(1500);
      const m = await measure("focus2");
      m.focusBar = await f.evaluate(() => document.querySelector(".cgFocusBar, .focusBar")?.textContent?.replace(/\s+/g, " ").trim() ?? null);
      if (!/Focus\s*2\s*nodes?/i.test(m.focusBar ?? "")) throw new Error(`focus2: two-node focus not applied (focus bar: ${m.focusBar})`);
      out.states.focus2 = m; await shot("focus2");
      await page.keyboard.press("Escape"); await sleep(800);
    } else if (st === "transition" || st === "detailTransition") {
      const [from, to] = st === "transition" ? ["file", "symbol"] : ["symbol", "detail"];
      await view(from); await fit(); await sleep(300);
      const samples = [];
      const t0 = Date.now();
      await f.locator(`.viewOption[data-view="${to}"]`).click();
      for (let i = 0; i < 24 && Date.now() - t0 < 1500; i++) { const m = await measure(`t+${Date.now() - t0}`); samples.push(strip(m)); }
      await sleep(800);
      const end = await measure(`${to} (settled)`);
      out.states[st] = { samples: samples.length, worstOnCardBorder: Math.max(0, ...samples.map((s) => s.member.onCardBorder)), worstBetweenRows: Math.max(0, ...samples.map((s) => s.betweenRows)), worstDRowMax: Math.max(0, ...samples.map((s) => s.member.dRowMax ?? 0)), settled: strip(end), sampleList: samples.map((s) => ({ label: s.label, member: s.member.ends, onBorder: s.member.onCardBorder, between: s.betweenRows, dRowMax: s.member.dRowMax })) };
    } else if (st === "reactflow") {
      await view("symbol"); await fit();
      const webgl = await measure("webgl-symbol");
      if (!SETTINGS) throw new Error("SETTINGS (profile settings.json) needed to switch the renderer");
      const baseSettings = JSON.parse(fs.readFileSync(SETTINGS, "utf8"));
      fs.writeFileSync(SETTINGS, JSON.stringify({ ...baseSettings, "cogic.experimental.renderer": "reactflow" }, null, 2));
      for (let i = 0; i < 40; i++) { await sleep(250); if (await f.evaluate(() => Boolean(document.querySelector(".react-flow__renderer"))).catch(() => false)) break; }
      await sleep(1500); await fit(); await sleep(500);
      const rf = await f.evaluate(() => [...document.querySelectorAll(".react-flow__edge")].map((el) => {
        const path = el.querySelector("path.react-flow__edge-path"); if (!path) return null;
        const L = path.getTotalLength(); const a = path.getPointAtLength(0), b = path.getPointAtLength(L);
        return { id: (el.getAttribute("data-testid") ?? "").replace(/^rf__edge-/, ""), s: { x: a.x, y: a.y }, t: { x: b.x, y: b.y } };
      }).filter(Boolean));
      await shot("reactflow");
      const byId = new Map(); for (const e of webgl.worldEnds) { const o = byId.get(e.id) ?? {}; o[e.which] = e; byId.set(e.id, o); }
      const diffs = [];
      for (const e of rf) { const w = byId.get(e.id); if (!w?.s || !w?.t) continue; diffs.push({ id: e.id.slice(-70), ds: +Math.hypot(w.s.x - e.s.x, w.s.y - e.s.y).toFixed(2), dt: +Math.hypot(w.t.x - e.t.x, w.t.y - e.t.y).toFixed(2) }); }
      const all = diffs.flatMap((d) => [d.ds, d.dt]).sort((a, b) => a - b);
      out.states.reactflow = { webglEdges: byId.size, reactFlowEdges: rf.length, compared: diffs.length, endDiffP50: all[Math.floor(all.length / 2)] ?? null, endDiffMax: all.at(-1) ?? null, over2px: all.filter((x) => x > 2).length, worst: diffs.sort((a, b) => Math.max(b.ds, b.dt) - Math.max(a.ds, a.dt)).slice(0, 6) };
      delete baseSettings["cogic.experimental.renderer"]; fs.writeFileSync(SETTINGS, JSON.stringify(baseSettings, null, 2));
      for (let i = 0; i < 40; i++) { await sleep(250); if (await f.evaluate(() => !document.querySelector(".react-flow__renderer")).catch(() => false)) break; }
      await sleep(1200);
    }
  } catch (err) { out.states[st] = { error: String(err?.message ?? err).slice(0, 300) }; }
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(Object.fromEntries(Object.entries(out.states).map(([k, v]) => [k, v.member ? { edges: v.edges, member: v.member.ends, onBorder: v.member.onCardBorder, dRowP50: v.member.dRowP50, dRowMax: v.member.dRowMax, header: v.classHeaderEnds, between: v.betweenRows, maxAtPoint: v.concentration.maxAtOnePoint, pts3: v.concentration.pointsWith3plus } : v.samples ? { samples: v.samples, worstOnBorder: v.worstOnCardBorder, worstBetween: v.worstBetweenRows, settledOnBorder: v.settled.member.onCardBorder } : v]))));
done();
