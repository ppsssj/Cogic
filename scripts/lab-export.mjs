// Exports a REAL Cogic analysis and its D2 layout as JSON for offline UX prototypes (HTML labs): no product code is involved in drawing, nothing is changed.
//
//   npm run compile            (the script reads the compiled modules in out/)
//   node scripts/lab-export.mjs --workspace <folder> --root <entry file> [--depth 2] [--pane 1436x819] [--name label] [--out file.json] [--max-members 40] [--aspect A | --match-host host.json] [--js]
//
// What it runs (all existing, pure modules): the analyzer (analyzeWorkspaceDepth), the display graph (resolveExternalDuplicates), the canvas layout (computeCanvasLayout with the session layout profile
// of the pane, the Symbol layout that D2 draws every layer on), the edge projection for the Symbol / File / Folder layers (projectEdges with the layer's collapsed sets, as the canvas does), the
// adaptive policy (ADAPTIVE_PARAMS and its own thresholds for THIS graph: totals, fits, exit / leave / switch / enter zoom) and a decision table: what the current Adaptive Zoom shows at each zoom on
// the way in and on the way out (nextAdaptiveLod with the same inputs the canvas gives it), plus the band of the scroll-linked experiment.
//
// Not available offline (needs the renderer's text measurement): drawn card widths of plain cards, the cards' real name room (measuredRoom). They are marked estimated / null; the optional host
// step (e2e/screens/lab-export-host.mjs) fills them from a real WebGL window.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const require = createRequire(import.meta.url);
const load = (p) => require(path.join(ROOT, "out", p));

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const WORKSPACE = path.resolve(opt("workspace", ""));
const ENTRY = path.resolve(WORKSPACE, opt("root", ""));
const DEPTH = Number(opt("depth", "2"));
const [PANE_W, PANE_H] = opt("pane", "1436x819").split("x").map(Number);
const NAME = opt("name", path.basename(WORKSPACE));
const MAX_MEMBERS = Number(opt("max-members", "40"));
const OUT = path.resolve(opt("out", path.join(ROOT, "out", "lab-export", `${NAME}.json`)));
if (!opt("workspace", "") || !opt("root", "")) {
  console.error("usage: node scripts/lab-export.mjs --workspace <folder> --root <entry file> [--depth 2] [--pane 1436x819] [--name label] [--out file.json]");
  process.exit(2);
}

const { analyzeWorkspaceDepth } = load("analyzer/depth");
const { resolveExternalDuplicates, projectEdges, visibilityGroupState, NO_VISIBILITY_OVERRIDES, normalizePath } = { ...load("shared/semanticProjection") };
const { computeCanvasLayout, canvasLayoutBoxes, layoutProfileFor, PLAIN_CARD_HEIGHT, CANVAS_LAYOUT } = load("shared/canvasLayout");
const { CODE_CARD } = load("shared/graphSizeSpec");
const adaptive = load("shared/semanticAdaptive");
const density = load("shared/semanticDensity");
const { adaptiveBand } = load("shared/scrollZoom");
const { DEFAULT_TUNING } = load("shared/scrollTuning");
const { minZoomFor } = load("shared/transitionMath");

// Ids embed the absolute path of the workspace; the export replaces it by <ws> so that ids are the same on every machine and in every copy of the project.
const wsNorm = WORKSPACE.split(path.sep).join("/");
const cid = (id) => {
  if (typeof id !== "string") return id;
  let s = id.split(path.sep).join("/"), out = "", from = 0;
  for (let k = s.toLowerCase().indexOf(wsNorm.toLowerCase()); k >= 0; k = s.toLowerCase().indexOf(wsNorm.toLowerCase(), from)) { out += s.slice(from, k) + "<ws>"; from = k + wsNorm.length; }
  // a path outside the workspace (shared modules, type packages) keeps its place below <ext> instead of its drive letter
  return (out + s.slice(from)).replace(/(^|[^A-Za-z])[A-Za-z]:[/]/g, "$1<ext>/");
};
const SKIP = new Set(["node_modules", "out", "dist", "build", ".git", ".next", "coverage", "media"]);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (SKIP.has(e.name) ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
const files = walk(WORKSPACE).filter((f) => /\.(tsx?|jsx?)$/.test(f) && !/\.d\.ts$/.test(f));
const rel = (p) => path.relative(WORKSPACE, p).split(path.sep).join("/");
const relOf = (p) => (path.isAbsolute(p) || /^[a-zA-Z]:/.test(p) ? rel(path.resolve(p)) : p);
const lang = /\.tsx$/.test(ENTRY) ? "typescriptreact" : /\.jsx$/.test(ENTRY) ? "javascriptreact" : /\.js$/.test(ENTRY) ? "javascript" : "typescript";

const t0 = Date.now();
const analysed = await analyzeWorkspaceDepth({
  code: fs.readFileSync(ENTRY, "utf8"), fileName: ENTRY, languageId: lang, traceMode: false, graphDepth: DEPTH, traceScope: "current-depth",
  workspaceRoot: WORKSPACE, filePaths: files, cacheEnabled: false, readFile: async (p) => fs.readFileSync(p, "utf8"),
});
const analysisMs = Date.now() - t0;
const graph = resolveExternalDuplicates(analysed.graph).graph;

// ---- layout: the Symbol layout D2 draws every layer on ----
// The canvas takes its layout profile (the aspect the layout aims for) from the size of the canvas at the moment the first graph is drawn, which is not always the size it has afterwards.
// `--aspect A` sets it; `--match-host <json>` finds the aspect that reproduces the boxes a real window drew (renderer.boxes written by e2e/screens/lab-export-host.mjs) and keeps that
// window's renderer data. Without either, the profile of the given pane is used.
const none = new Set();
const layoutFor = (profile) => { const l = computeCanvasLayout(graph, none, none, WORKSPACE, profile); return { layout: l, boxes: canvasLayoutBoxes(graph, l) }; };
const prior = opt("match-host", "") ? JSON.parse(fs.readFileSync(path.resolve(opt("match-host", "")), "utf8")) : null;
let profile = opt("aspect", "") ? { aspect: Number(opt("aspect", "1.75")), revision: 1 } : layoutProfileFor(PANE_W, PANE_H, 1);
let matchInfo = null;
if (prior?.renderer?.boxes?.length) {
  const want = new Map(prior.renderer.boxes.map((b) => [b.id, b]));
  let best = null;
  for (let i = 0; i <= 120; i++) {
    const aspect = 0.45 * (3 / 0.45) ** (i / 120);
    const { boxes: bs } = layoutFor({ aspect, revision: 1 });
    let err = 0, n = 0;
    for (const b of bs.values()) { const w = want.get(cid(b.id)); if (!w) continue; err += Math.abs(w.x - b.x) + Math.abs(w.y - b.y) + Math.abs(w.w - b.w) + Math.abs(w.h - b.h); n++; }
    if (n && (!best || err < best.err)) best = { aspect, err, n };
  }
  if (best) { profile = { aspect: best.aspect, revision: 1 }; matchInfo = { matched: best.n, meanAbsErrorPerBoxWorldPx: Math.round((best.err / best.n / 4) * 100) / 100, aspect: best.aspect }; }
}
const { layout, boxes } = layoutFor(profile);
const boxList = [...boxes.values()];
const bx = Math.min(...boxList.map((b) => b.x)), by = Math.min(...boxList.map((b) => b.y));
const bw = Math.max(...boxList.map((b) => b.x + b.w)) - bx, bh = Math.max(...boxList.map((b) => b.y + b.h)) - by;
// the canvas fits with getViewportForBounds(rect, W, H, minZoom(D2), 2.2, padding 0.12)
const fit = Math.min(2.2, Math.max(minZoomFor(true), Math.min(PANE_W / (bw * (1 + 0.12)), PANE_H / (bh * (1 + 0.12)))));

// ---- hierarchy ----
const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
const kindOfBox = (b) => (b.kind === "folderGroup" ? "folder" : b.kind === "fileGroup" ? "file" : "card");
const boxesOut = boxList.map((b) => {
  const n = nodeById.get(b.id);
  const kind = kindOfBox(b);
  return {
    id: cid(b.id), kind, parent: cid(b.parent), x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100, w: Math.round(b.w * 100) / 100, h: Math.round(b.h * 100) / 100,
    ...(kind === "folder" ? { path: cid(b.id).slice("folder:".length) } : {}),
    ...(kind === "file" ? (() => { const p = n ? relOf(n.file) : cid(b.id).replace(/^file:/, "").replace(/:\d+$/, "").replace(/^<ws>\//, ""); return { path: p, name: p.split("/").pop() }; })() : {}),
    ...(kind === "card" && n ? { name: n.name, nodeKind: n.kind, members: (layout.childItemsByParentId.get(n.id) ?? []).length } : {}),
  };
});

// ---- nodes and relations (as analysed) ----
const nodesOut = graph.nodes.map((n) => ({
  id: cid(n.id), name: n.name, kind: n.kind, file: relOf(n.file), line: n.range?.start?.line !== undefined ? n.range.start.line + 1 : undefined,
  ...(n.parentId ? { parentId: cid(n.parentId) } : {}), ...(n.role ? { role: n.role } : {}), ...(n.decorators?.length ? { decorators: n.decorators.map((d) => d.name) } : {}),
  ...(n.jsxOutline ? { jsxItems: n.jsxOutline.items.length + (n.jsxOutline.more ?? 0) } : {}),
}));
const relations = graph.edges.map((e) => ({ id: cid(e.id), kind: e.kind, source: cid(e.source), target: cid(e.target), ...(e.label ? { label: e.label } : {}), sites: e.siteCount ?? e.sites?.length ?? 0 }));

// ---- aggregates per layer (the canvas's own projection with the layer's collapsed sets) ----
const visibleFiles = [...new Set(graph.nodes.map((n) => normalizePath(n.file)))];
const layerProjection = (level) => {
  const sets = visibilityGroupState(level, visibleFiles, { files: new Set(), folders: new Set() }, NO_VISIBILITY_OVERRIDES, WORKSPACE);
  const p = projectEdges(graph, sets.files, sets.folders, WORKSPACE);
  return {
    collapsedFiles: sets.files.size, collapsedFolders: sets.folders.size,
    drawn: p.drawn.map((d) => ({
      id: cid(d.id), kind: d.kind, source: cid(d.source), target: cid(d.target), count: d.members.length,
      members: d.members.slice(0, MAX_MEMBERS).map((m) => cid(m.id)), ...(d.members.length > MAX_MEMBERS ? { moreMembers: d.members.length - MAX_MEMBERS } : {}),
    })),
    internal: p.internal.length, excluded: p.excluded.length,
  };
};
const layers = { symbol: layerProjection("symbol"), file: layerProjection("file"), folder: layerProjection("folder") };

// ---- adaptive policy for THIS graph ----
const params = adaptive.resolveAdaptiveParams({ fixedGeometry: "d2" });
const index = density.buildDensityIndex(graph.nodes);
const totals = index.totals;
const fits = { folder: fit, file: fit, symbol: fit, detail: fit }; // D2: every layer is drawn on the Symbol layout, so one fit zoom
const baseInputs = { totals, fits };
const densityBoxes = boxList.map((b) => ({ id: b.id, parent: b.parent, x: b.x, y: b.y, w: b.w, h: b.h, kind: b.kind }));
const cx = bx + bw / 2, cy = by + bh / 2;
const inputsAt = (z) => ({ ...density.estimateVisible(densityBoxes, { x: PANE_W / 2 - cx * z, y: PANE_H / 2 - cy * z, zoom: z }, { width: PANE_W, height: PANE_H }, index), ...baseInputs });
const levels = ["folder", "file", "symbol", "detail"];
const thresholds = {};
for (const lv of levels) {
  thresholds[lv] = { exitZoom: adaptive.exitZoom(lv, params), switchZoom: adaptive.switchZoom(lv, baseInputs, params), leaveZoom: adaptive.leaveZoom(lv, baseInputs, params) };
}
thresholds.symbol.enterZoom = adaptive.enterZoom("symbol", { ...baseInputs, visible: totals }, params, 0.02, 3);
thresholds.file.enterZoom = adaptive.enterZoom("file", { ...baseInputs, visible: totals }, params, 0.02, 3);
const band = adaptiveBand({ ...baseInputs, visible: totals }, params, DEFAULT_TUNING, { cardHeight: 64 });

// the decision table: what Adaptive Zoom applies at each zoom, going in (from Folder) and going out (from Symbol); the canvas never changes a level against the direction of the zoom
const grid = [];
for (let z = 0.05; z <= 3.0001; z *= 1.04) grid.push(Math.round(z * 10000) / 10000);
const order = ["folder", "file", "symbol", "detail"];
const sweep = (ascending) => {
  const out = [];
  let cur = ascending ? "folder" : "symbol";
  let prev = null;
  for (const z of ascending ? grid : [...grid].reverse()) {
    let next = adaptive.nextAdaptiveLod(cur, z, inputsAt(z), params);
    if (prev !== null) { const finer = order.indexOf(next) - order.indexOf(cur); if (!((z > prev && finer >= 0) || (z < prev && finer <= 0))) next = cur; }
    const inp = inputsAt(z);
    out.push({ zoom: z, lod: next, visible: { file: Math.round(inp.visible.file), symbol: Math.round(inp.visible.symbol) } });
    cur = next; prev = z;
  }
  return ascending ? out : out.reverse();
};
const decisionUp = sweep(true), decisionDown = sweep(false);
// where each layer applies on the way in and on the way out, and what is in view when it changes (the canvas centred on the layout)
const spans = (rows) => { const out = []; for (const r of rows) { const last = out[out.length - 1]; if (last && last.lod === r.lod) { last.to = r.zoom; } else { out.push({ lod: r.lod, from: r.zoom, to: r.zoom, visibleAtStart: r.visible }); } } return out; };
const summary = { up: spans(decisionUp), down: spans([...decisionDown].reverse()).reverse().map((x) => ({ ...x, from: x.to, to: x.from })), fitZoom: fit, cardPxAt: (z) => 64 * z };

const kinds = {};
for (const n of graph.nodes) kinds[n.kind] = (kinds[n.kind] ?? 0) + 1;
const out = {
  schema: "cogic-lab-export/1",
  generated: new Date().toISOString(),
  project: { name: NAME, workspace: path.basename(WORKSPACE), entry: rel(ENTRY), depth: DEPTH, filesInWorkspace: files.length, analysisMs },
  counts: { nodes: graph.nodes.length, relations: relations.length, byKind: kinds, filesDrawn: boxesOut.filter((b) => b.kind === "file").length, foldersDrawn: boxesOut.filter((b) => b.kind === "folder").length, cardsDrawn: boxesOut.filter((b) => b.kind === "card").length },
  // units: world px of the canvas (zoom 1 = 1 px). The boxes are the LAYOUT boxes: a plain card's box is the layout cell (width CODE_CARD.classWidth, height PLAIN_CARD_HEIGHT);
  // the card is DRAWN smaller (plain card height about 68, width from its text, see cardDrawn) inside that cell.
  layout: {
    pane: { width: PANE_W, height: PANE_H }, profile, ...(matchInfo ? { matchedToHost: matchInfo } : {}), bounds: { x: bx, y: by, w: bw, h: bh }, fitZoom: fit,
    constants: { plainCardCell: { w: CODE_CARD.classWidth, h: PLAIN_CARD_HEIGHT }, pad: CANVAS_LAYOUT.pad, headerH: CANVAS_LAYOUT.headerH, folderPad: CANVAS_LAYOUT.folderPad, folderHeaderH: CANVAS_LAYOUT.folderHeaderH },
    // observed in WebGL host runs (small-survey, small-compare): plain cards 64 to 67.5 high, 190 to 260 wide (the width follows the name and caption text: renderer only)
    cardDrawn: { plainHeight: 64, plainWidth: { min: 190, max: 260 }, estimated: true, observedIn: "WebGL host runs of two small projects" },
    boxes: boxesOut,
  },
  nodes: nodesOut,
  relations,
  layers,
  policy: {
    name: "adaptive, fixedGeometry d2 (the hidden baseline)",
    params: { ...params, measuredRoom: undefined },
    totals, fits, thresholds,
    scrollLinkedBand: band,
    summary: { up: summary.up, down: summary.down, note: "zoom ranges in which each layer applies (from -> to zoom, visibleAtStart = files / symbols in view when the range starts, for a camera centred on the layout); plain card drawn height about 64 px x zoom" },
    decision: { note: "what the current Adaptive Zoom applies at each zoom, with the visible count estimated for a camera centred on the layout", zoomGrid: grid, up: decisionUp, down: decisionDown },
  },
  measuredRoom: prior?.measuredRoom?.available ? prior.measuredRoom : { available: false, reason: "needs the renderer's text measurement (WebGL card name room); run e2e/screens/lab-export-host.mjs --merge <this file>" },
};
if (prior?.renderer) out.renderer = prior.renderer;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
// A page opened from disk (file://) cannot fetch a JSON file: --js also writes the same data as a script (<script src="name.js">), available as window.COGIC_LAB[name].
if (argv.includes("--js")) fs.writeFileSync(OUT.replace(/.json$/, "") + ".js", `window.COGIC_LAB = window.COGIC_LAB || {};
window.COGIC_LAB[${JSON.stringify(NAME)}] = ${JSON.stringify(out)};
`);
const kb = Math.round(fs.statSync(OUT).size / 1024);
console.log(`${NAME}: ${out.counts.nodes} nodes, ${out.counts.relations} relations, ${out.counts.filesDrawn} files, ${out.counts.foldersDrawn} folders, ${out.counts.cardsDrawn} cards; layout ${Math.round(bw)} x ${Math.round(bh)}, fit ${fit.toFixed(3)}; aggregates: symbol ${layers.symbol.drawn.length}, file ${layers.file.drawn.length}, folder ${layers.folder.drawn.length}; ${kb} KB -> ${OUT}`);
console.log(`thresholds symbol: exit ${thresholds.symbol.exitZoom.toFixed(3)} leave ${thresholds.symbol.leaveZoom.toFixed(3)} enter ${thresholds.symbol.enterZoom?.toFixed(3)}; file: leave ${thresholds.file.leaveZoom.toFixed(3)} enter ${thresholds.file.enterZoom?.toFixed(3)}; band ${band ? `${band.start.toFixed(3)} -> ${band.end.toFixed(3)}` : "none"}`);
