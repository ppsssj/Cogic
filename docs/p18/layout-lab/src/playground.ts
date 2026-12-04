/**
 * P18-C2A layout playground (browser). Runs the SAME lab pipeline as the batch runner on the real analyzer graphs:
 * product packing, real node sizes, hierarchy, member rows, P18-B anchors / ports, P18-C1 canonical routes and the
 * shared metrics. Two candidates side by side with one camera; relation weights; iteration stepping; freeze; export.
 */
import { WEIGHT_PRESETS, prepareGraph, run, type CandidateConfig, type CandidateId, type Level, type RunResult, type WeightOptions } from "./lab";
import type { GraphPayload } from "../../../../src/shared/protocol";
import type { Cmd } from "../../../../src/shared/pathGeometry";

type GraphFile = { name: string; role: string; workspaceRoot: string; active: string; depth: number; graph: GraphPayload };
declare global { interface Window { __GRAPHS__: Record<string, GraphFile> } }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const graphs = window.__GRAPHS__;
const KINDS = ["calls", "constructs", "dataflow", "updates", "references"] as const;
const COLORS: Record<string, string> = { calls: "#9aa4b2", constructs: "#c79bff", dataflow: "#38bdf8", updates: "#f59e0b", references: "#6b7280" };

let camera = { x: 40, y: 40, zoom: 0.25 };
let left: RunResult | null = null, right: RunResult | null = null;
let frozen: { left?: RunResult; right?: RunResult } = {};
let prepared: GraphPayload | null = null;

function weightsFromUi(): WeightOptions {
  const w = Object.fromEntries(KINDS.map((k) => [k, Number(($(`w-${k}`) as HTMLInputElement).value)])) as WeightOptions["weights"];
  return { weights: w, multiplicity: ($("mult") as HTMLSelectElement).value as "log" | "sum", degreeNormalize: ($("degnorm") as HTMLInputElement).checked };
}

function cfgFor(side: "a" | "b", iterations?: number): CandidateConfig {
  const id = ($(`cand-${side}`) as HTMLSelectElement).value as CandidateId;
  return { id, weights: weightsFromUi(), iterations: iterations ?? Number(($("iters") as HTMLInputElement).value), seed: Number(($("seed") as HTMLInputElement).value), swap: ($("swap") as HTMLInputElement).checked };
}

function compute(iterations?: number) {
  const g = graphs[($("graph") as HTMLSelectElement).value];
  prepared = prepareGraph(g.graph);
  const level = ($("level") as HTMLSelectElement).value as Level;
  const profile = { aspect: Number(($("aspect") as HTMLInputElement).value), revision: 1 };
  left = frozen.left ?? run(prepared, g.workspaceRoot, cfgFor("a", iterations), level, profile);
  right = frozen.right ?? run(prepared, g.workspaceRoot, cfgFor("b", iterations), level, profile);
  const key = `${($("graph") as HTMLSelectElement).value}|${level}|${profile.aspect}`;
  if (key !== fitKey) { fitKey = key; fit(); }
  draw();
  table();
}

function tracePath(ctx: CanvasRenderingContext2D, cmds: Cmd[]) {
  ctx.beginPath();
  let cx = 0, cy = 0;
  for (const { c, p } of cmds) {
    if (c === "M") { ctx.moveTo(p[0], p[1]); cx = p[0]; cy = p[1]; }
    else if (c === "L") { ctx.lineTo(p[0], p[1]); cx = p[0]; cy = p[1]; }
    else if (c === "Q") { ctx.quadraticCurveTo(p[0], p[1], p[2], p[3]); cx = p[2]; cy = p[3]; }
    else { ctx.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]); cx = p[4]; cy = p[5]; }
  }
  void cx; void cy;
  ctx.stroke();
}

function drawOne(canvas: HTMLCanvasElement, r: RunResult | null) {
  const ctx = canvas.getContext("2d")!;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#14161a"; ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  if (!r || !prepared) return;
  ctx.save();
  ctx.translate(camera.x, camera.y); ctx.scale(camera.zoom, camera.zoom);
  const byId = new Map(prepared.nodes.map((n) => [n.id, n]));
  const rowCount = new Map<string, number>();
  for (const n of prepared.nodes) if (n.parentId && byId.has(n.parentId)) rowCount.set(n.parentId, (rowCount.get(n.parentId) ?? 0) + 1);
  for (const [, b] of r.boxes) {
    if (b.kind === "folderGroup") { ctx.strokeStyle = "#3a4250"; ctx.lineWidth = 2 / camera.zoom; ctx.setLineDash([8 / camera.zoom, 6 / camera.zoom]); ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.setLineDash([]); }
    else if (b.kind === "fileGroup") { ctx.fillStyle = "rgba(56,189,248,0.04)"; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.strokeStyle = "#2f6f8f"; ctx.lineWidth = 1.5 / camera.zoom; ctx.strokeRect(b.x, b.y, b.w, b.h); }
  }
  for (const [id, b] of r.boxes) {
    if (b.kind !== "code") continue;
    ctx.fillStyle = "#23272f"; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.strokeStyle = "#4b5563"; ctx.lineWidth = 1 / camera.zoom; ctx.strokeRect(b.x, b.y, b.w, b.h);
    const rows = rowCount.get(id) ?? 0;
    for (let i = 0; i < rows; i++) { ctx.fillStyle = "#2c323c"; ctx.fillRect(b.x + 42, b.y + 104 + i * 64.5, b.w - 55, 56.5); }
    if (camera.zoom > 0.18) { ctx.fillStyle = "#d1d5db"; ctx.font = `${Math.min(14, 12 / camera.zoom * 0.25 + 10)}px sans-serif`; ctx.fillText((byId.get(id)?.name ?? id).slice(0, 28), b.x + 10, b.y + 24); }
  }
  ctx.globalAlpha = 0.7;
  for (const e of r.routes) { ctx.strokeStyle = COLORS[e.kind] ?? "#9aa4b2"; ctx.lineWidth = 1.4 / camera.zoom; tracePath(ctx, e.cmds); }
  ctx.restore();
}

let fitKey = "";
function fit() {
  const all = [left, right].flatMap((r) => (r ? [...r.boxes.values()] : []));
  if (!all.length) return;
  const x0 = Math.min(...all.map((b) => b.x)), y0 = Math.min(...all.map((b) => b.y));
  const x1 = Math.max(...all.map((b) => b.x + b.w)), y1 = Math.max(...all.map((b) => b.y + b.h));
  const c = $("canvas-a") as HTMLCanvasElement;
  const z = Math.min((c.clientWidth - 40) / (x1 - x0), (c.clientHeight - 40) / (y1 - y0));
  camera = { zoom: z, x: 20 - x0 * z, y: 20 - y0 * z };
}

function draw() { drawOne($("canvas-a"), left); drawOne($("canvas-b"), right); }

function table() {
  if (!left || !right) return;
  const keys: Array<[keyof RunResult["metrics"], string, boolean]> = [
    ["crossings", "edge crossings", true], ["totalLength", "total length", true], ["meanLength", "mean length", true], ["medianLength", "median length", true], ["p95Length", "p95 length", true],
    ["intersectingEdges", "edges through unrelated nodes", true], ["intersections", "node intersections", true], ["overlapLength", "overlap length", true], ["bends", "bends", true],
    ["nodeOverlaps", "node overlaps", true], ["groupOverlaps", "group overlaps", true], ["bboxArea", "bbox area", true], ["aspectMiss", "aspect miss (|log|)", true], ["minGap", "min card gap", false],
  ];
  const fmt = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : (Math.round(v * 100) / 100).toString());
  const rows = keys.map(([k, label, lowerBetter]) => {
    const a = left!.metrics[k] as number, b = right!.metrics[k] as number;
    const d = a ? ((b - a) / a) * 100 : 0;
    const good = lowerBetter ? b < a : b > a;
    return `<tr><td>${label}</td><td>${fmt(a)}</td><td>${fmt(b)}</td><td class="${b === a ? "" : good ? "good" : "bad"}">${a ? (d > 0 ? "+" : "") + d.toFixed(1) + " %" : "—"}</td></tr>`;
  });
  rows.push(`<tr><td>relations drawn (members)</td><td>${left.relationIds.length}</td><td>${right.relationIds.length}</td><td>${left.relationIds.join() === right.relationIds.join() ? "same set" : "DIFFERENT"}</td></tr>`);
  rows.push(`<tr><td>layout time</td><td>${Math.round(left.layoutMs)} ms</td><td>${Math.round(right.layoutMs)} ms</td><td></td></tr>`);
  $("metrics").innerHTML = `<table><tr><th>metric</th><th>A</th><th>B</th><th>B vs A</th></tr>${rows.join("")}</table>`;
}

function exportJson() {
  const payload = {
    graph: ($("graph") as HTMLSelectElement).value, level: ($("level") as HTMLSelectElement).value, aspect: Number(($("aspect") as HTMLInputElement).value),
    a: left && { candidate: left.candidate, metrics: left.metrics, layoutMs: left.layoutMs, boxes: Object.fromEntries(left.boxes) },
    b: right && { candidate: right.candidate, metrics: right.metrics, layoutMs: right.layoutMs, boxes: Object.fromEntries(right.boxes) },
  };
  const blob = new Blob([JSON.stringify(payload, null, 1)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `layout-${payload.graph}-${payload.level}.json`; a.click();
}

function init() {
  const sel = $("graph") as HTMLSelectElement;
  for (const [k, g] of Object.entries(graphs)) { const o = document.createElement("option"); o.value = k; o.textContent = `${k} (${g.role}, ${g.graph.nodes.length} nodes / ${g.graph.edges.length} relations)`; sel.appendChild(o); }
  for (const k of KINDS) {
    const wrap = document.createElement("label"); wrap.innerHTML = `${k} <input id="w-${k}" type="range" min="0" max="4" step="0.25" value="1"><span id="v-${k}">1</span>`;
    $("weights").appendChild(wrap);
    $(`w-${k}`).addEventListener("input", () => { $(`v-${k}`).textContent = ($(`w-${k}`) as HTMLInputElement).value; });
  }
  $("preset").addEventListener("change", () => {
    const p = WEIGHT_PRESETS[($("preset") as HTMLSelectElement).value];
    for (const k of KINDS) { ($(`w-${k}`) as HTMLInputElement).value = String(p.weights[k]); $(`v-${k}`).textContent = String(p.weights[k]); }
    ($("mult") as HTMLSelectElement).value = p.multiplicity; ($("degnorm") as HTMLInputElement).checked = p.degreeNormalize;
  });
  $("run").addEventListener("click", () => compute());
  $("export").addEventListener("click", exportJson);
  $("fit").addEventListener("click", () => { fit(); draw(); });
  (window as unknown as { __pg: unknown }).__pg = { metrics: () => ({ a: left?.metrics, b: right?.metrics }) };
  $("freeze-a").addEventListener("click", () => { frozen.left = frozen.left ? undefined : left ?? undefined; $("freeze-a").textContent = frozen.left ? "Unfix A" : "Fix A"; });
  $("freeze-b").addEventListener("click", () => { frozen.right = frozen.right ? undefined : right ?? undefined; $("freeze-b").textContent = frozen.right ? "Unfix B" : "Fix B"; });
  $("step").addEventListener("click", async () => {
    const n = Number(($("iters") as HTMLInputElement).value);
    for (let i = 0; i <= n; i++) { $("status").textContent = `iteration ${i} / ${n}`; compute(i); await new Promise((r) => setTimeout(r, 450)); }
    $("status").textContent = "";
  });
  for (const id of ["canvas-a", "canvas-b"]) {
    const c = $(id) as HTMLCanvasElement;
    let drag: { x: number; y: number } | null = null;
    c.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); });
    c.addEventListener("pointermove", (e) => { if (!drag) return; camera.x += e.clientX - drag.x; camera.y += e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; draw(); });
    c.addEventListener("pointerup", () => { drag = null; });
    c.addEventListener("wheel", (e) => { e.preventDefault(); const r = c.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top; const k = Math.exp(-e.deltaY * 0.0015); const z = Math.min(2, Math.max(0.02, camera.zoom * k)); camera.x = mx - ((mx - camera.x) * z) / camera.zoom; camera.y = my - ((my - camera.y) * z) / camera.zoom; camera.zoom = z; draw(); }, { passive: false });
  }
  window.addEventListener("resize", draw);
  compute();
}

init();
