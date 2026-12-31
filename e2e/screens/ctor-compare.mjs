// Q2 constructor, before and after on both renderers: the class card with its member rows, where the constructor row sits, where the argument (dataflow) edge ends,
// and the Focus of the constructor row against the Focus of a method row (the existing behaviour it must equal). Real VS Code Host through Playwright (session.mjs), no real
// mouse or keyboard; geometry comes from the renderers (WebGL debug bridge, React Flow DOM). Measures and photographs; changes nothing.
//
//   node e2e/screens/ctor-compare.mjs --before <extension folder> --after <extension folder> --out <dir> [--files notebook.ts,complex.ts] [--renderer webgl|reactflow] [--builds before,after]
// Heavy: 2 builds x 2 renderers x 2 fixtures = 8 sessions, about 10 minutes, one Electron host at a time, needs the resource guard to pass.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openCogic, resourceGuard, sleep } from "./session.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BEFORE = path.resolve(opt("before", "C:/dev/cogic-q2base")), AFTER = path.resolve(opt("after", path.join(HERE, "..", "..")));
const OUT = path.resolve(opt("out", path.join(HERE, "..", "..", "out", "ctor-compare")));
const FILES = opt("files", "notebook.ts,complex.ts").split(",");
const BUILDS = opt("builds", "before,after").split(",");
const RENDERERS = opt("renderer", "") ? [opt("renderer")] : ["webgl", "reactflow"];
const FIXTURE = path.join(HERE, "fixtures", "ctor");

/** In the page: every class card (title starts with "class ") with its member rows, and the end point of every dataflow edge, in screen px. */
function collect(isRf) {
  if (!isRf) {
    const dbg = window.__cogicWebglDebug, g = dbg.geometry(), vp = g.viewport, z = vp.zoom;
    const c = document.querySelector(".canvasFlow canvas")?.getBoundingClientRect() ?? { left: 0, top: 0 };
    const toS = (x, y) => [c.left + x * z + vp.x, c.top + y * z + vp.y];
    const classes = g.nodes.filter((n) => n.kind === "code" && n.title.startsWith("class ")).map((n) => ({ title: n.title, rect: n.rect, children: (n.children ?? []).map((k) => ({ id: k.id, title: k.title, rect: k.rect })) }));
    const edges = dbg.routes().filter((r) => r.cmds && r.id.startsWith("dataflow:")).map((r) => {
      const last = r.cmds[r.cmds.length - 1], p = last.p;
      const [x, y] = toS(p[p.length - 2], p[p.length - 1]);
      return { id: r.id, end: [x, y] };
    });
    return { zoom: z, classes, edges };
  }
  const classes = [...document.querySelectorAll(".react-flow__node-code")].filter((el) => el.querySelector(".cgChildList")).map((el) => {
    const r = el.getBoundingClientRect();
    return {
      title: el.querySelector(".cgNodeTitle")?.textContent ?? "",
      rect: { x: r.left, y: r.top, w: r.width, h: r.height },
      children: [...el.querySelectorAll(".cgChildNode")].map((k) => { const q = k.getBoundingClientRect(); return { id: k.getAttribute("data-node-id") ?? "", title: k.querySelector(".cgChildTitle")?.textContent ?? "", rect: { x: q.left, y: q.top, w: q.width, h: q.height } }; }),
    };
  });
  const edges = [...document.querySelectorAll(".react-flow__edge")].map((el) => {
    const id = (el.dataset.testid ?? "").replace(/^rf__edge-/, "");
    const p = el.querySelector("path.react-flow__edge-path") ?? el.querySelector("path");
    if (!id.startsWith("dataflow:") || !p?.getTotalLength) return null;
    const len = p.getTotalLength(), q = p.getPointAtLength(len), m = p.getScreenCTM();
    return { id, end: [m.a * q.x + m.c * q.y + m.e, m.b * q.x + m.d * q.y + m.f] };
  }).filter(Boolean);
  const mm = /matrix\(([^)]+)\)/.exec(getComputedStyle(document.querySelector(".react-flow__viewport")).transform);
  return { zoom: mm ? Number(mm[1].split(",")[0]) : null, classes, edges };
}

const summarize = (raw) => ({
  zoom: raw.zoom,
  classes: raw.classes.map((c) => ({
    title: c.title, size: [Math.round(c.rect.w), Math.round(c.rect.h)],
    rows: c.children.map((k) => ({ title: k.title, dy: Math.round(k.rect.y - c.rect.y), h: Math.round(k.rect.h), dx: Math.round(k.rect.x - c.rect.x), w: Math.round(k.rect.w) })),
  })),
  // where each argument edge ends relative to the row it should end on: the row whose vertical range holds the end point
  argumentEnds: raw.edges.map((e) => {
    const hit = raw.classes.flatMap((c) => c.children.map((k) => ({ c, k }))).find(({ k }) => e.end[1] >= k.rect.y - 3 && e.end[1] <= k.rect.y + k.rect.h + 3 && e.end[0] >= k.rect.x - 14 && e.end[0] <= k.rect.x + k.rect.w + 14);
    const label = /@@(.*?)@@/.exec(e.id)?.[1] ?? e.id.slice(-30);
    return { label, endsOnRow: hit ? `${hit.c.title} / ${hit.k.title}` : "(class header or outside a row)" };
  }),
});

const g = await resourceGuard();
console.log("resources", JSON.stringify({ freeMb: g.freeMb, cpu: g.cpu, others: g.others }));
if (!g.ok) { console.log("REFUSED", g.problems.join("; ")); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const result = {};
for (const [tag, ext] of [["before", BEFORE], ["after", AFTER]].filter(([t]) => BUILDS.includes(t))) {
  for (const file of FILES) {
    for (const renderer of RENDERERS) {
      const name = `${tag}-${renderer}-${file.replace(/\.ts$/, "")}`;
      const s = await openCogic({ extensionPath: ext, workspaceSrc: path.join(FIXTURE, "src"), outDir: path.join(OUT, name), renderer, rootFile: file, depth: "3" });
      const entry = { build: tag, renderer, file };
      try {
        await s.shot("fit");
        // zoom in until the Symbol layer shows the class cards at a readable size
        for (let i = 0; i < 40; i++) { const st = await s.state(); if (st.lod === "symbol" && (st.zoom ?? 0) >= 0.9) break; await s.wheel(-120, { at: [0.5, 0.5] }); }
        entry.state = await s.state();
        entry.symbol = summarize(await s.frame.evaluate(collect, renderer === "reactflow"));
        await s.shot("symbol");
        // Focus: a click on the constructor row (after only) and on a method row, each photographed
        for (const which of ["constructor()", "open()"]) {
          // the first such row that lies inside the canvas (its geometry from the renderer, clicked through the page, not a fixed screen position)
          const raw = await s.frame.evaluate(collect, renderer === "reactflow");
          // the rows are measured in the webview's own coordinates; the page mouse works in the window's: add the webview frame's origin
          const fb = await (await s.frame.frameElement()).boundingBox();
          const cb = await s.canvas.boundingBox();
          const box = { x: cb.x - fb.x, y: cb.y - fb.y, width: cb.width, height: cb.height };
          const k = raw.classes.flatMap((c) => c.children).find((x) => x.title === which && x.rect.x >= box.x && x.rect.x + x.rect.w <= box.x + box.width && x.rect.y >= box.y && x.rect.y + x.rect.h <= box.y + box.height);
          if (k) { await s.page.mouse.click(fb.x + k.rect.x + k.rect.w / 2, fb.y + k.rect.y + k.rect.h / 2); await sleep(1500); await s.shot(`focus-${which.replace(/W/g, "")}`); entry[`clicked ${which}`] = true; }
          else entry[`clicked ${which}`] = "no such row inside the canvas";
        }
        entry.afterFocus = summarize(await s.frame.evaluate(collect, renderer === "reactflow"));
      } catch (e) { entry.error = String(e).slice(0, 300); }
      result[name] = entry;
      console.log(name, entry.error ? "ERROR " + entry.error : JSON.stringify(entry.symbol.classes.map((c) => [c.title, c.size, c.rows.map((r) => r.title)])));
      await s.close(); await sleep(3000);
    }
  }
}
fs.writeFileSync(path.join(OUT, "ctor-compare.json"), JSON.stringify(result, null, 2));
console.log("written", path.join(OUT, "ctor-compare.json"));
