// P18-C1: canonical route parity between renderers (and therefore the SVG export, which snapshots React Flow's DOM).
// Generates FILE at DEPTH, sets VIEW, reads WebGL's canonical routes (__cogicWebglDebug.routes(): world-space
// commands), switches the live setting to React Flow, parses each edge's path `d` (React Flow draws
// commandsToPath of the same canonical route, in flow = world coordinates) and compares command by command:
//   structure — same command letters in the same order;
//   ends      — first / last point difference (dx, dy) per edge;
//   points    — max coordinate difference over all commands.
// Usage: CDP_PORT=9339 FILE=src/shapes.ts DEPTH=2 VIEW=symbol SETTINGS=<settings.json> node parity-check.mjs <out.json>
import fs from "node:fs";
import { attach, cogicFrame, command, dismissPopups, sleep, done } from "./cap.mjs";
const OUT = process.argv[2] ?? "parity.json";
const FILE = process.env.FILE ?? "src/shapes.ts", DEPTH = process.env.DEPTH ?? "2", VIEW = process.env.VIEW ?? "symbol";
const SETTINGS = process.env.SETTINGS;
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
await sleep(1500);
await f.locator(`.viewOption[data-view="${VIEW}"]`).click(); await sleep(1500);
await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1300);
const webgl = await f.evaluate(() => window.__cogicWebglDebug.routes());
const metrics = await f.evaluate(() => window.__cogicWebglDebug.metrics?.() ?? null);
const baseSettings = JSON.parse(fs.readFileSync(SETTINGS, "utf8"));
fs.writeFileSync(SETTINGS, JSON.stringify({ ...baseSettings, "cogic.experimental.renderer": "reactflow" }, null, 2));
for (let i = 0; i < 40; i++) { await sleep(250); if (await f.evaluate(() => Boolean(document.querySelector(".react-flow__renderer"))).catch(() => false)) break; }
await sleep(1500);
await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1300);
const rf = await f.evaluate(() => [...document.querySelectorAll(".react-flow__edge")].map((el) => ({
  id: (el.getAttribute("data-testid") ?? "").replace(/^rf__edge-/, ""),
  d: el.querySelector("path.react-flow__edge-path")?.getAttribute("d") ?? null,
  handles: el.getAttribute("aria-label") ?? null,
})));
delete baseSettings["cogic.experimental.renderer"]; fs.writeFileSync(SETTINGS, JSON.stringify(baseSettings, null, 2));
for (let i = 0; i < 40; i++) { await sleep(250); if (await f.evaluate(() => !document.querySelector(".react-flow__renderer")).catch(() => false)) break; }
const parse = (d) => { const out = []; const re = /([MLQC])([^MLQC]*)/g; let m; while ((m = re.exec(d))) out.push({ c: m[1], p: (m[2].match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number) }); return out; };
const rfById = new Map(rf.map((e) => [e.id, e]));
const rows = [];
for (const w of webgl) {
  const r = rfById.get(w.id);
  if (!r?.d || !w.cmds) { rows.push({ id: w.id.slice(-80), missing: !r ? "reactflow" : !w.cmds ? "webgl-route" : "d" }); continue; }
  const c = parse(r.d);
  const structure = c.length === w.cmds.length && c.every((x, i) => x.c === w.cmds[i].c && x.p.length === w.cmds[i].p.length);
  let maxDiff = 0;
  if (structure) c.forEach((x, i) => x.p.forEach((v, j) => { maxDiff = Math.max(maxDiff, Math.abs(v - w.cmds[i].p[j])); }));
  const w0 = w.cmds[0].p, w1 = w.cmds.at(-1).p, r0 = c[0].p, r1 = c.at(-1).p;
  rows.push({ id: w.id.slice(-80), structure, maxDiff: +maxDiff.toFixed(3), start: { dx: +(r0[0] - w0[0]).toFixed(2), dy: +(r0[1] - w0[1]).toFixed(2) }, end: { dx: +(r1.at(-2) - w1.at(-2)).toFixed(2), dy: +(r1.at(-1) - w1.at(-1)).toFixed(2) } });
}
const ok = rows.filter((r) => !r.missing);
const diffs = ok.map((r) => r.maxDiff).sort((a, b) => a - b);
const summary = {
  file: FILE, depth: DEPTH, view: VIEW, webglEdges: webgl.length, reactFlowEdges: rf.length, compared: ok.length, missing: rows.length - ok.length,
  structureMismatch: ok.filter((r) => !r.structure).length,
  maxDiffP50: diffs[Math.floor(diffs.length / 2)] ?? null, maxDiffMax: diffs.at(-1) ?? null, over1px: diffs.filter((d) => d > 1).length,
  worst: ok.filter((r) => r.structure).sort((a, b) => b.maxDiff - a.maxDiff).slice(0, 8),
  metrics: metrics ? { edges: metrics.edges, totalLength: Math.round(metrics.totalLength), maxLength: Math.round(metrics.maxLength), bends: metrics.bends, intersectingEdges: metrics.intersectingEdges, intersections: metrics.intersections, crossings: metrics.crossings, overlapLength: Math.round(metrics.overlapLength) } : null,
};
fs.writeFileSync(OUT, JSON.stringify({ summary, rows }, null, 1));
console.log(JSON.stringify(summary));
done();
