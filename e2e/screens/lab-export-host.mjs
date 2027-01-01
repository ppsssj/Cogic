// Optional step of the lab export: opens the same project in a real WebGL window (read-only), compares the exported layout with what the renderer draws, and adds what only the renderer knows
// (the drawn size of the cards and the room their names really have, measuredRoom) to the JSON written by scripts/lab-export.mjs. One host window, a few wheel steps; no product code changes.
//
//   node scripts/lab-export.mjs --workspace <folder> --root App.tsx --depth 2 --pane <W>x<H> --out lab.json      (use the pane this script prints for a like-for-like layout)
//   node e2e/screens/lab-export-host.mjs --extension C:/dev/Cogic --workspace <folder> --root App.tsx --depth 2 --json lab.json [--out-dir <dir>]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openCogic, resourceGuard, sleep } from "./session.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const EXT = path.resolve(opt("extension", path.join(HERE, "..", "..")));
const WORKSPACE = path.resolve(opt("workspace", ""));
const ROOT = opt("root", "");
const DEPTH = opt("depth", "2");
const JSON_PATH = opt("json", "");
const OUTDIR = path.resolve(opt("out-dir", path.join(HERE, "..", "..", "out", "lab-export-host")));
if (!WORKSPACE || !ROOT) { console.error("usage: node e2e/screens/lab-export-host.mjs --extension <folder> --workspace <folder> --root <entry> [--depth 2] [--json lab.json]"); process.exit(2); }

// the ids of the renderer embed the path of the workspace copy it opened: replaced by <ws> like the export does
const canon = (id, ws) => {
  if (typeof id !== "string") return id;
  const w = ws.split(path.sep).join("/").toLowerCase(), s = id.split(path.sep).join("/");
  let out = "", from = 0;
  for (let k = s.toLowerCase().indexOf(w); k >= 0; k = s.toLowerCase().indexOf(w, from)) { out += s.slice(from, k) + "<ws>"; from = k + w.length; }
  return (out + s.slice(from)).replace(/(^|[^A-Za-z])[A-Za-z]:[/]/g, "$1<ext>/");
};

const guard = await resourceGuard();
console.log("guard", JSON.stringify({ ok: guard.ok, freeMb: guard.freeMb, problems: guard.problems }));
if (!guard.ok) process.exit(2);

const s = await openCogic({ extensionPath: EXT, workspaceSrc: WORKSPACE, outDir: OUTDIR, renderer: "webgl", rootFile: ROOT, depth: DEPTH });
try {
  await s.setView("Symbol");   // the Symbol layout and the cards, whatever the zoom
  await sleep(1500);
  await s.fit();
  const read = () => s.frame.evaluate(() => {
    const d = window.__cogicWebglDebug, g = d.geometry(), c = document.querySelector(".canvasFlow canvas").getBoundingClientRect();
    return {
      vp: g.viewport, canvas: { left: c.left, top: c.top, width: c.width, height: c.height },
      nodes: g.nodes.map((n) => ({ id: n.id, kind: n.kind, rect: n.rect, drawn: n.drawn, nameScale: n.nameScale, alpha: n.alpha, children: n.children.length })),
    };
  });
  const world = (r, snap) => ({ x: (r.x - snap.canvas.left - snap.vp.x) / snap.vp.zoom, y: (r.y - snap.canvas.top - snap.vp.y) / snap.vp.zoom, w: r.w / snap.vp.zoom, h: r.h / snap.vp.zoom });
  const atFit = await read();
  const wsCopy = path.join(OUTDIR, "workspace");
  for (const n of atFit.nodes) n.id = canon(n.id, wsCopy);
  console.log(`pane ${Math.round(atFit.canvas.width)}x${Math.round(atFit.canvas.height)} fit zoom ${atFit.vp.zoom.toFixed(4)} nodes ${atFit.nodes.length}`);

  // the drawn cards (world px)
  const cards = atFit.nodes.filter((n) => n.kind === "code");
  const plain = cards.filter((n) => n.children === 0);
  const drawnOf = (n) => world(n.drawn ?? n.rect, atFit);
  const sizes = plain.map((n) => drawnOf(n));
  const q = (a, f) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(f * b.length))] : null; };
  const round = (v) => (v === null ? null : Math.round(v * 100) / 100);

  // the room the names really have: the name scale a card really gets where the wanted step is above what it can hold (low zoom, Symbol pinned)
  const box = await s.canvas.boundingBox();
  await s.page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  let low = atFit;
  for (let i = 0; i < 40 && low.vp.zoom > 0.3; i++) { await s.page.mouse.wheel(0, 150); await sleep(150); low = await read(); }
  for (let i = 0; i < 40 && low.vp.zoom < 0.3; i++) { await s.page.mouse.wheel(0, -60); await sleep(150); low = await read(); }
  await sleep(1200);
  low = await read();
  for (const n of low.nodes) n.id = canon(n.id, wsCopy);
  const scales = low.nodes.filter((n) => n.kind === "code" && n.children === 0 && typeof n.nameScale === "number").map((n) => ({ id: n.id, scale: n.nameScale }));
  const room = { zoom: round(low.vp.zoom), cards: scales.length, p25: round(q(scales.map((x) => x.scale), 0.25)), median: round(q(scales.map((x) => x.scale), 0.5)), note: "name scale really applied to plain cards at this zoom with Symbol pinned (capped by the policy: scaleCap symbol = 2)" };
  console.log(`name room at zoom ${room.zoom}: ${room.cards} plain cards, p25 ${room.p25}, median ${room.median}`);

  let comparison = null;
  if (JSON_PATH && fs.existsSync(JSON_PATH)) {
    const lab = JSON.parse(fs.readFileSync(JSON_PATH, "utf8"));
    const byId = new Map(lab.layout.boxes.map((b) => [b.id, b]));
    const dev = { dx: 0, dy: 0, dw: 0, dh: 0 };
    let matched = 0, missing = 0;
    for (const n of atFit.nodes) {
      const b = byId.get(n.id);
      if (!b) { missing++; continue; }
      if (n.kind === "code" && n.children === 0) continue; // a plain card's layout box is its cell; the drawn card is smaller
      const w = world(n.rect, atFit);
      matched++;
      dev.dx = Math.max(dev.dx, Math.abs(w.x - b.x)); dev.dy = Math.max(dev.dy, Math.abs(w.y - b.y)); dev.dw = Math.max(dev.dw, Math.abs(w.w - b.w)); dev.dh = Math.max(dev.dh, Math.abs(w.h - b.h));
    }
    comparison = { boxesCompared: matched, renderedNodesWithoutExportBox: missing, maxDeviationWorldPx: Object.fromEntries(Object.entries(dev).map(([k, v]) => [k, round(v)])), exportPane: lab.layout.pane, hostPane: { width: Math.round(atFit.canvas.width), height: Math.round(atFit.canvas.height) }, exportFitZoom: round(lab.layout.fitZoom), hostFitZoom: round(atFit.vp.zoom) };
    console.log("comparison", JSON.stringify(comparison));
    lab.renderer = {
      source: "WebGL host window, Symbol pinned", pane: comparison.hostPane, fitZoom: round(atFit.vp.zoom),
      cardDrawn: { plainCards: plain.length, width: { min: round(Math.min(...sizes.map((x) => x.w))), median: round(q(sizes.map((x) => x.w), 0.5)), max: round(Math.max(...sizes.map((x) => x.w))) }, height: { min: round(Math.min(...sizes.map((x) => x.h))), median: round(q(sizes.map((x) => x.h), 0.5)), max: round(Math.max(...sizes.map((x) => x.h))) } },
      boxes: atFit.nodes.filter((n) => !(n.kind === "code" && n.children === 0)).map((n) => { const w = world(n.rect, atFit); return { id: n.id, kind: n.kind, x: round(w.x), y: round(w.y), w: round(w.w), h: round(w.h) }; }),
      perCard: plain.map((n, i) => ({ id: n.id, w: round(sizes[i].w), h: round(sizes[i].h) })),
      comparison,
    };
    lab.measuredRoom = { available: true, source: "host", ...room, perCard: scales };
    fs.writeFileSync(JSON_PATH, JSON.stringify(lab));
    console.log(`merged into ${JSON_PATH}`);
  }
} finally {
  await s.close();
}
