// Label density on a real project (issue #123): how many JSX props labels sit over a card, over another label, over another edge, at each zoom step, for WebGL and
// React Flow, measured with ONE classifier (src/shared/labelOverlap.ts, compiled to out/shared/labelOverlap.js: run `npm run compile` first).
// Only measures; it changes nothing in the product. Real VS Code Host through Playwright (session.mjs), no real mouse or keyboard. Heavy: run by hand.
//
//   node e2e/screens/density.mjs --src webview-ui/src --root App.tsx --depth 2 --out out/density [--renderer webgl|reactflow] [--steps 14]
//
// Reading the result: "all" counts every label drawn at that step (also off screen), "onScreen" only labels whose box touches the canvas. A label that is off screen
// cannot hurt readability now; it is reported because the same label is on screen one pan away. WebGL: the label's own edge comes from the renderer; React Flow tags a props label with data-edge-id when the build has it;
// otherwise the route nearest to the label centre is taken as its own edge (counted as ownEdgeEstimated in the output). Every drawn label (props and relation labels) is an obstacle,
// so props-over-relation-label cases are counted too; the summary is for the props labels.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openCogic, resourceGuard, sleep } from "./session.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..", "..");
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const SRC = path.resolve(opt("src", path.join(ROOT, "webview-ui", "src")));
const OUT = path.resolve(opt("out", path.join(ROOT, "out", "density")));
const renderers = opt("renderer", "") ? [opt("renderer")] : ["webgl", "reactflow"];
const STEPS = Number(opt("steps", "14"));
const lib = await import(pathToFileURL(path.join(ROOT, "out", "shared", "labelOverlap.js")).href);

/** Runs in the page: boxes and polylines in screen pixels. */
function collect(isRf) {
  const view = (() => { const r = document.querySelector(".canvasFlow")?.getBoundingClientRect(); return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : { x: 0, y: 0, w: innerWidth, h: innerHeight }; })();
  if (!isRf) {
    const dbg = window.__cogicWebglDebug, g = dbg.geometry(), vp = g.viewport, z = vp.zoom;
    const c = document.querySelector(".canvasFlow canvas")?.getBoundingClientRect() ?? { left: view.x, top: view.y };
    const toS = (x, y) => [c.left + x * z + vp.x, c.top + y * z + vp.y];
    // every drawn label is an obstacle (all label sprites are world-space); "props" ones are the subject
    const labels = dbg.labels().filter((l) => l.alpha > 0 && !l.zoomHidden).map((l, i) => {
      const [sx, sy] = toS(l.x - l.w / 2, l.y - l.h / 2);
      const props = Array.isArray(l.propsLines);
      return { id: l.edgeId ? `${props ? "p" : "r"}:${l.edgeId}` : `${props ? "p" : "r"}#${i}`, edgeId: l.edgeId ?? null, kind: props ? "props" : "relation", box: { x: sx, y: sy, w: l.w * z, h: l.h * z }, lines: l.propsLines ?? null };
    });
    const cards = g.nodes.filter((n) => n.kind === "code" && n.alpha > 0).map((n) => ({ id: n.id, box: n.shown ?? n.rect }));
    const routes = dbg.routes().filter((r) => r.cmds).map((r) => ({ id: r.id, cmds: r.cmds.map((k) => ({ c: k.c, p: k.p.map((v, j) => (j % 2 === 0 ? c.left + v * z + vp.x : c.top + v * z + vp.y)) })) }));
    return { view, zoom: z, vp: { x: vp.x, y: vp.y, z, left: c.left, top: c.top }, labels, cards, routes, ownEdge: "renderer" };
  }
  // props labels carry data-edge-id when the build has it (the real relation id); otherwise the owner is estimated in measure()
  const labelEls = [...document.querySelectorAll(".cgEdgeLabel, .cgPropsLabel, [data-testid='jsx-props-label']")].filter((el) => getComputedStyle(el).visibility !== "hidden");
  const labels = labelEls.map((el, i) => {
    const r = el.getBoundingClientRect();
    const props = el.matches(".cgPropsLabel, [data-testid='jsx-props-label']");
    const eid = el.getAttribute("data-edge-id");
    return { id: eid ? `${props ? "p" : "r"}:${eid}` : `${props ? "p" : "r"}#${i}`, edgeId: eid, kind: props ? "props" : "relation", box: { x: r.left, y: r.top, w: r.width, h: r.height }, lines: props ? el.textContent.split(String.fromCharCode(10)) : null };
  });
  const cards = [...document.querySelectorAll(".react-flow__node-code")].map((el) => { const r = el.getBoundingClientRect(); return { id: el.dataset.id ?? "", box: { x: r.left, y: r.top, w: r.width, h: r.height } }; });
  const routes = [...document.querySelectorAll(".react-flow__edge")].map((el, i) => {
    const p = el.querySelector("path.react-flow__edge-path") ?? el.querySelector("path");
    if (!p || typeof p.getTotalLength !== "function") return null;
    const len = p.getTotalLength(), n = Math.max(2, Math.min(80, Math.ceil(len / 12)));
    const m = p.getScreenCTM();
    const pts = [];
    for (let k = 0; k <= n; k++) { const q = p.getPointAtLength((len * k) / n); pts.push([m.a * q.x + m.c * q.y + m.e, m.b * q.x + m.d * q.y + m.f]); }
    return { id: (el.dataset.testid ?? el.getAttribute("data-id") ?? `e${i}`).replace(/^rf__edge-/, ""), pts };
  }).filter(Boolean);
  const zoomM = /matrix\(([^)]+)\)/.exec(getComputedStyle(document.querySelector(".react-flow__viewport")).transform);
  const pane = document.querySelector(".react-flow")?.getBoundingClientRect() ?? { left: view.x, top: view.y };
  const mm = zoomM ? zoomM[1].split(",").map(Number) : [1, 0, 0, 1, 0, 0];
  return { view, zoom: mm[0], vp: { x: mm[4], y: mm[5], z: mm[0], left: pane.left, top: pane.top }, labels, cards, routes, ownEdge: labels.every((l) => l.edgeId) ? "relation id (data-edge-id)" : "nearest route to the label centre (no data-edge-id in this build)" };
}

function measure(raw) {
  const routes = raw.routes.map((r) => ({ id: r.id, pts: r.pts ?? lib.flattenRoute(r.cmds.map((k) => ({ c: k.c, p: k.p }))) }));
  let labels = raw.labels;
  const byId = labels.filter((l) => l.edgeId).length;
  if (!labels.every((l) => l.edgeId)) {
    // React Flow: a label sits on its own edge, so that edge is the route nearest to the label centre
    labels = labels.map((l) => {
      if (l.edgeId) return l;
      const cx = l.box.x + l.box.w / 2, cy = l.box.y + l.box.h / 2;
      let best = null, bd = Infinity;
      for (const r of routes) for (let i = 1; i < r.pts.length; i++) {
        const [ax, ay] = r.pts[i - 1], [bx, by] = r.pts[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(ax + t * dx - cx, ay + t * dy - cy);
        if (d < bd) { bd = d; best = r.id; }
      }
      return { ...l, edgeId: best };
    });
  }
  const rows = lib.measureLabelOverlaps(labels, raw.cards, routes, raw.view);
  return { rows, summary: lib.summarizeOverlaps(rows, "props"), relationLabels: rows.filter((r) => r.kind === "relation").length, ownEdgeById: byId, ownEdgeEstimated: labels.length - byId };
}

const g = await resourceGuard();
console.log("resources", JSON.stringify({ freeMb: g.freeMb, cpu: g.cpu, others: g.others }));
if (!g.ok) { console.log("REFUSED", g.problems.join("; ")); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const result = { src: SRC, root: opt("root", "App.tsx"), depth: opt("depth", "2"), steps: STEPS, note: "Subject labels: JSX props labels. Obstacles: every drawn label (props and relation labels), card boxes, all other edges' routes. The owner edge of a label is its relation id when the build tags it (WebGL always; React Flow with data-edge-id), else the nearest route (counted in ownEdgeEstimated).", renderers: {} };
for (const renderer of renderers) {
  const s = await openCogic({ extensionPath: path.resolve(opt("extension", ROOT)), workspaceSrc: SRC, outDir: path.join(OUT, renderer), renderer, rootFile: opt("root", "App.tsx"), depth: opt("depth", "2") });
  const isRf = renderer === "reactflow";
  const steps = [];
  try {
    for (let i = 0; i <= STEPS; i++) {
      if (i > 0) await s.wheel(-120, { at: [Number(opt("ax", "0.5")), Number(opt("ay", "0.5"))] });
      const st = await s.state();
      const raw = await s.frame.evaluate(collect, isRf);
      const m = measure(raw);
      steps.push({ step: i, zoom: st.zoom, lod: st.lod, cards: raw.cards.length, routes: raw.routes.length, ...m.summary, relationLabels: m.relationLabels, ownEdgeById: m.ownEdgeById, ownEdgeEstimated: m.ownEdgeEstimated, detail: m.rows.filter((r) => r.kind === "props" && ( r.overCards.length || r.overLabels.length || r.overEdges.length)).slice(0, 12) });
      console.log(`${renderer} step ${i} zoom ${st.zoom} ${st.lod} labels ${m.summary.total} (on screen ${m.summary.onScreen}) card ${m.summary.card.all}/${m.summary.card.onScreen} label ${m.summary.label.all}/${m.summary.label.onScreen} edge ${m.summary.edge.all}/${m.summary.edge.onScreen}`);
    }
    // Cluster phase: a wheel zoom keeps the point under the cursor fixed, so each dense cluster is zoomed into from Fit Graph at the cursor position it has there.
    const clusters = [];
    const raw0 = await s.frame.evaluate(collect, isRf);
    const toWorld = (p) => [(p[0] - raw0.vp.left - raw0.vp.x) / raw0.vp.z, (p[1] - raw0.vp.top - raw0.vp.y) / raw0.vp.z];
    const cen = (l) => [l.box.x + l.box.w / 2, l.box.y + l.box.h / 2];
    const world = raw0.labels.map((l) => toWorld(cen(l)));
    const picks = world.map((w) => ({ w, n: world.filter((o) => Math.hypot(o[0] - w[0], o[1] - w[1]) < 350 / raw0.vp.z).length })).sort((x, y) => y.n - x.n);
    const chosen = [];
    for (const p of picks) { if (chosen.every((c) => Math.hypot(c.w[0] - p.w[0], c.w[1] - p.w[1]) > 700 / raw0.vp.z)) chosen.push(p); if (chosen.length === Number(opt("clusters", "3"))) break; }
    for (let ci = 0; ci < chosen.length; ci++) {
      await s.fit();
      const f = await s.frame.evaluate(collect, isRf);
      const box = await s.canvas.boundingBox();
      const px = f.vp.left + chosen[ci].w[0] * f.vp.z + f.vp.x, py = f.vp.top + chosen[ci].w[1] * f.vp.z + f.vp.y;
      const at = [Math.min(0.98, Math.max(0.02, (px - box.x) / box.width)), Math.min(0.98, Math.max(0.02, (py - box.y) / box.height))];
      let st = await s.state();
      for (let k = 0; k < 40 && (st.zoom ?? 0) < Number(opt("zoomTo", "1.4")); k++) { await s.wheel(-120, { at }); st = await s.state(); }
      const raw = await s.frame.evaluate(collect, isRf);
      const m = measure(raw);
      await s.shot(`${renderer}-cluster${ci + 1}`);
      clusters.push({ cluster: ci + 1, around: chosen[ci].n, zoom: st.zoom, lod: st.lod, cards: raw.cards.length, ...m.summary, relationLabels: m.relationLabels, ownEdgeById: m.ownEdgeById, ownEdgeEstimated: m.ownEdgeEstimated, detail: m.rows.filter((q) => q.kind === "props" && q.onScreen && (q.overCards.length || q.overLabels.length || q.overEdges.length)) });
      console.log(`${renderer} cluster ${ci + 1} (around ${chosen[ci].n} labels) zoom ${st.zoom} labels ${m.summary.total} (on screen ${m.summary.onScreen}) card ${m.summary.card.all}/${m.summary.card.onScreen} label ${m.summary.label.all}/${m.summary.label.onScreen} edge ${m.summary.edge.all}/${m.summary.edge.onScreen}`);
    }
    const dense = steps.reduce((a, b) => (b.onScreen > a.onScreen ? b : a), steps[0]);
    result.renderers[renderer] = { steps, densest: { step: dense.step, zoom: dense.zoom, onScreen: dense.onScreen }, clusters };
    await s.shot(`${renderer}-last`);
  } catch (e) { result.renderers[renderer] = { error: String(e).slice(0, 300), steps }; console.log("ERROR", renderer, String(e).slice(0, 300)); }
  await s.close();
  await sleep(3000);
}
fs.writeFileSync(path.join(OUT, "density.json"), JSON.stringify(result, null, 2));
console.log("written", path.join(OUT, "density.json"));
