/**
 * P18-C2A2 layout playground (browser): C0, C5-lite (guarded), C4-Order, C4-Direct, real fCoSE (C6), real ELK
 * Layered (C7), on the real analyzer graphs, through the same pipeline as the batch runner (real sizes, member rows,
 * hierarchy, P18-B anchors, P18-C1 canonical routes, measureGeometry). Two panes, one camera. For coordinate
 * candidates the stage selector shows S1 (simulation / library output before any constraint) or S4 (final).
 */
import { WEIGHT_PRESETS, prepareGraph, run, type Level, type WeightOptions } from "./lab";
import { c5lite, compactDesired, compose, directForce, elkDesired, envOf, fcoseDesired, hardCheck, measure, rawBoxes, type Env, type Pt } from "./lab2";
import type { GraphPayload } from "../../../../src/shared/protocol";
import type { Cmd } from "../../../../src/shared/pathGeometry";
import type { LayoutBox } from "../../../../src/shared/layoutTransition";

type GraphFile = { name: string; role: string; workspaceRoot: string; graph: GraphPayload };
declare global { interface Window { __GRAPHS__: Record<string, GraphFile>; __pg2: unknown } }
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const val = (id: string) => ($(id) as HTMLInputElement | HTMLSelectElement).value;
const COLORS: Record<string, string> = { calls: "#9aa4b2", constructs: "#c79bff", dataflow: "#38bdf8", updates: "#f59e0b", references: "#6b7280" };

type Side = { label: string; boxes: Map<string, LayoutBox>; routes: ReturnType<typeof measure>["routes"]; metrics: ReturnType<typeof measure>["metrics"]; ms: number; note: string; hardOk: boolean; relIds: string };
let A: Side | null = null, B: Side | null = null;
const fixed: { a?: Side; b?: Side } = {};
let camera = { x: 20, y: 20, zoom: 0.2 };
let graph: GraphPayload | null = null;
let fitKey = "";

async function layoutFor(env: Env, side: "a" | "b"): Promise<Side> {
  const cand = val(`cand-${side}`), seed = Number(val(`seed-${side}`)), weights: WeightOptions = WEIGHT_PRESETS[val(`w-${side}`)], stage = val("stage");
  const t0 = performance.now();
  let boxes: Map<string, LayoutBox>, note = "";
  const coords = (desired: Map<string, Pt>) => (stage === "S1" ? rawBoxes(env.tree, desired) : stage === "S5" ? compose(env.tree, compactDesired(env.tree, desired)).boxes : compose(env.tree, desired).boxes);
  if (cand === "c0") boxes = env.boxes0;
  else if (cand === "c5lite" || cand === "cardsOnly") {
    const r = c5lite(env);
    if (cand === "cardsOnly") boxes = r.boxesCardsOnly;
    else {
      const c0 = measure(env, env.boxes0).metrics, full = measure(env, r.boxes).metrics, cards = measure(env, r.boxesCardsOnly).metrics;
      const ok = (m: typeof c0) => m.crossings <= c0.crossings && m.intersectingEdges <= c0.intersectingEdges;
      boxes = ok(full) ? r.boxes : ok(cards) ? r.boxesCardsOnly : env.boxes0;
      note = `local guard rejected ${r.rejected.length} containers; global guard → ${ok(full) ? "C5-lite" : ok(cards) ? "fallback B (card order only)" : "fallback C0"}`;
    }
  } else if (cand === "c4order") boxes = run(env.graph, env.root, { id: "force", weights, iterations: 3, seed, swap: false }, env.level, env.profile).boxes;
  else if (cand === "c4direct") { const r = directForce(env, { weights, iterations: 3, seed }); boxes = coords(r.desired); note = stage === "S1" ? "S1: raw simulation positions (overlaps possible)" : ""; }
  else if (cand === "c6") { const r = await fcoseDesired(env, seed, weights); boxes = coords(r.desired); note = `fCoSE ${Math.round(r.libMs)} ms${stage === "S1" ? "; S1 raw library output" : ""}`; }
  else { const r = await elkDesired(env, { direction: cand === "c7down" ? "DOWN" : "RIGHT" }); boxes = coords(r.desired); note = `ELK ${Math.round(r.libMs)} ms${stage === "S1" ? "; S1 raw library output" : ""}`; }
  const ms = performance.now() - t0;
  const m = measure(env, boxes);
  const hc = hardCheck(env.tree, boxes);
  return { label: ($(`cand-${side}`) as HTMLSelectElement).selectedOptions[0].text, boxes, routes: m.routes, metrics: m.metrics, ms, note: note + (hc.ok ? "" : ` HARD CONSTRAINT: ${JSON.stringify(hc)}`), hardOk: hc.ok, relIds: m.relationIds.join() };
}

async function compute() {
  $("status").textContent = "computing…";
  await new Promise((r) => setTimeout(r, 20));
  const g = window.__GRAPHS__[val("graph")];
  graph = prepareGraph(g.graph);
  const env = envOf(graph, g.workspaceRoot, val("level") as Level, { aspect: Number(val("aspect")), revision: 1 });
  A = fixed.a ?? await layoutFor(env, "a");
  B = fixed.b ?? await layoutFor(env, "b");
  const key = `${val("graph")}|${val("level")}`;
  if (key !== fitKey) { fitKey = key; fit(); }
  draw(); table();
  $("status").textContent = "";
}

function fit() {
  const all = [A, B].flatMap((s) => (s ? [...s.boxes.values()] : []));
  const x0 = Math.min(...all.map((b) => b.x)), y0 = Math.min(...all.map((b) => b.y)), x1 = Math.max(...all.map((b) => b.x + b.w)), y1 = Math.max(...all.map((b) => b.y + b.h));
  const c = $("canvas-a") as HTMLCanvasElement;
  const z = Math.min((c.clientWidth - 40) / (x1 - x0), (c.clientHeight - 40) / (y1 - y0));
  camera = { zoom: z, x: 20 - x0 * z, y: 20 - y0 * z };
}

function trace(ctx: CanvasRenderingContext2D, cmds: Cmd[]) {
  ctx.beginPath();
  for (const { c, p } of cmds) { if (c === "M") ctx.moveTo(p[0], p[1]); else if (c === "L") ctx.lineTo(p[0], p[1]); else if (c === "Q") ctx.quadraticCurveTo(p[0], p[1], p[2], p[3]); else ctx.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]); }
  ctx.stroke();
}

function drawOne(canvas: HTMLCanvasElement, s: Side | null) {
  const ctx = canvas.getContext("2d")!; const dpr = window.devicePixelRatio || 1;
  canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = "#14161a"; ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  if (!s || !graph) return;
  ctx.save(); ctx.translate(camera.x, camera.y); ctx.scale(camera.zoom, camera.zoom);
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const rows = new Map<string, number>(); for (const n of graph.nodes) if (n.parentId && byId.has(n.parentId)) rows.set(n.parentId, (rows.get(n.parentId) ?? 0) + 1);
  for (const b of s.boxes.values()) {
    if (b.kind === "folderGroup") { ctx.strokeStyle = "#3a4250"; ctx.lineWidth = 2 / camera.zoom; ctx.setLineDash([8 / camera.zoom, 6 / camera.zoom]); ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.setLineDash([]); }
    else if (b.kind === "fileGroup") { ctx.fillStyle = "rgba(56,189,248,0.04)"; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.strokeStyle = "#2f6f8f"; ctx.lineWidth = 1.5 / camera.zoom; ctx.strokeRect(b.x, b.y, b.w, b.h); }
  }
  for (const [id, b] of s.boxes) {
    if (b.kind !== "code") continue;
    ctx.fillStyle = "#23272f"; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.strokeStyle = "#4b5563"; ctx.lineWidth = 1 / camera.zoom; ctx.strokeRect(b.x, b.y, b.w, b.h);
    for (let i = 0; i < (rows.get(id) ?? 0); i++) { ctx.fillStyle = "#2c323c"; ctx.fillRect(b.x + 42, b.y + 104 + i * 64.5, b.w - 55, 56.5); }
    if (camera.zoom > 0.15) { ctx.fillStyle = "#d1d5db"; ctx.font = "16px sans-serif"; ctx.fillText((byId.get(id)?.name ?? id).slice(0, 26), b.x + 10, b.y + 26); }
  }
  ctx.globalAlpha = 0.7;
  for (const r of s.routes) { ctx.strokeStyle = COLORS[r.kind] ?? "#9aa4b2"; ctx.lineWidth = 1.4 / camera.zoom; trace(ctx, r.cmds); }
  ctx.restore();
}
function draw() { drawOne($("canvas-a"), A); drawOne($("canvas-b"), B); $("title-a").textContent = A ? `A: ${A.label}` : "A"; $("title-b").textContent = B ? `B: ${B.label}` : "B"; }

function table() {
  if (!A || !B) return;
  const keys: Array<[keyof Side["metrics"], string, boolean]> = [["crossings", "edge crossings", true], ["intersectingEdges", "edges through unrelated nodes", true], ["intersections", "obstacle intersections", true], ["totalLength", "total length", true], ["meanLength", "mean length", true], ["medianLength", "median length", true], ["p95Length", "p95 length", true], ["overlapLength", "edge overlap length", true], ["bends", "bends", true], ["nodeOverlaps", "node overlaps", true], ["groupOverlaps", "group overlaps", true], ["bboxArea", "bbox area", true], ["aspectMiss", "aspect miss |ln|", true], ["minGap", "min card gap", false]];
  const f = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : (Math.round(v * 100) / 100).toString());
  const rows = keys.map(([k, l, low]) => { const a = A!.metrics[k] as number, b = B!.metrics[k] as number; const d = a ? ((b - a) / a) * 100 : 0; return `<tr><td>${l}</td><td>${f(a)}</td><td>${f(b)}</td><td class="${b === a ? "" : (low ? b < a : b > a) ? "good" : "bad"}">${a ? (d > 0 ? "+" : "") + d.toFixed(1) + " %" : "—"}</td></tr>`; });
  rows.push(`<tr><td>relation set</td><td>${A.relIds.split(",").length}</td><td>${B.relIds.split(",").length}</td><td>${A.relIds === B.relIds ? "same" : "DIFFERENT"}</td></tr>`);
  rows.push(`<tr><td>layout time</td><td>${Math.round(A.ms)} ms</td><td>${Math.round(B.ms)} ms</td><td></td></tr>`);
  $("metrics").innerHTML = `<table><tr><th>metric</th><th>A</th><th>B</th><th>B vs A</th></tr>${rows.join("")}</table><p class="note">A: ${A.note || "—"}<br>B: ${B.note || "—"}</p>`;
}

function exportJson() {
  const ser = (s: Side | null) => s && { candidate: s.label, note: s.note, metrics: s.metrics, layoutMs: s.ms, boxes: Object.fromEntries(s.boxes) };
  const blob = new Blob([JSON.stringify({ graph: val("graph"), level: val("level"), stage: val("stage"), a: ser(A), b: ser(B) }, null, 1)], { type: "application/json" });
  const el = document.createElement("a"); el.href = URL.createObjectURL(blob); el.download = `p18c2a2-${val("graph")}-${val("level")}.json`; el.click();
}

const PRESETS: Record<string, [string, string]> = { "C0 vs C5-lite": ["c0", "c5lite"], "C4-Order vs C4-Direct": ["c4order", "c4direct"], "C0 vs fCoSE": ["c0", "c6"], "C0 vs ELK": ["c0", "c7"], "C5-lite vs C4-Direct": ["c5lite", "c4direct"], "C5-lite vs ELK": ["c5lite", "c7"] };

function init() {
  for (const [k, g] of Object.entries(window.__GRAPHS__)) { const o = document.createElement("option"); o.value = k; o.textContent = `${k} (${g.role}, ${g.graph.nodes.length} nodes)`; ($("graph") as HTMLSelectElement).appendChild(o); }
  for (const k of Object.keys(PRESETS)) { const o = document.createElement("option"); o.value = k; o.textContent = k; ($("compare") as HTMLSelectElement).appendChild(o); }
  for (const side of ["a", "b"]) for (const k of Object.keys(WEIGHT_PRESETS)) { const o = document.createElement("option"); o.value = k; o.textContent = k; ($(`w-${side}`) as HTMLSelectElement).appendChild(o); }
  $("compare").addEventListener("change", () => { const preset = PRESETS[val("compare")]; if (!preset) return; const [a, b] = preset; ($("cand-a") as HTMLSelectElement).value = a; ($("cand-b") as HTMLSelectElement).value = b; void compute(); });
  $("run").addEventListener("click", () => void compute());
  $("fit").addEventListener("click", () => { fit(); draw(); });
  $("export").addEventListener("click", exportJson);
  for (const s of ["a", "b"] as const) $(`fix-${s}`).addEventListener("click", () => { fixed[s] = fixed[s] ? undefined : (s === "a" ? A : B) ?? undefined; $(`fix-${s}`).textContent = fixed[s] ? `Unfix ${s.toUpperCase()}` : `Fix ${s.toUpperCase()}`; });
  for (const id of ["canvas-a", "canvas-b"]) {
    const c = $(id) as HTMLCanvasElement; let drag: Pt | null = null;
    c.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); });
    c.addEventListener("pointermove", (e) => { if (!drag) return; camera.x += e.clientX - drag.x; camera.y += e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; draw(); });
    c.addEventListener("pointerup", () => { drag = null; });
    c.addEventListener("wheel", (e) => { e.preventDefault(); const r = c.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top; const z = Math.min(2, Math.max(0.01, camera.zoom * Math.exp(-e.deltaY * 0.0015))); camera.x = mx - ((mx - camera.x) * z) / camera.zoom; camera.y = my - ((my - camera.y) * z) / camera.zoom; camera.zoom = z; draw(); }, { passive: false });
  }
  window.addEventListener("resize", draw);
  window.__pg2 = { metrics: () => ({ a: A?.metrics, b: B?.metrics, notes: [A?.note, B?.note] }), compute };
  void compute();
}
init();
