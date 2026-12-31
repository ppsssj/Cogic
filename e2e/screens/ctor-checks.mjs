// Q2 constructor regression checks for `npm run verify:screens` (the other sessions use fixtures without classes). Both renderers, real VS Code Host through Playwright, geometry read
// from the renderers (WebGL debug bridge, React Flow DOM), clicks through the page at the row's geometry (never a fixed screen position). Fixture: fixtures/ctor
// (`notebook.ts` = the survey's code, `shop.ts` = a constructor in another file, `complex.ts` = eight classes with six constructors).
//
// What it guards: the constructor row is shown whenever and exactly as a method row is; the arguments (DATAFLOW) end on the constructor row, `constructs` on the class; relations written in
// the constructor start at its row; selection, Inspector, Focus, Multi-Focus and the source jump follow the method path; a collapsed file aggregates the same relations; the renderer switch and
// the exports keep the constructor; a project with many constructors has no overlapping cards and both renderers draw the same rows.
// A check that cannot pass today is a NOTE with the measured value (the known limitation of a constructor in another file), never a PASS.
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./session.mjs";

/** In the page: class cards (title "class ...") with their member rows, and the start and end point of every relation drawn, in the webview's pixels. */
function collect(isRf) {
  if (!isRf) {
    const dbg = window.__cogicWebglDebug, g = dbg.geometry(), vp = g.viewport, z = vp.zoom;
    const c = document.querySelector(".canvasFlow canvas")?.getBoundingClientRect() ?? { left: 0, top: 0 };
    const toS = (x, y) => [c.left + x * z + vp.x, c.top + y * z + vp.y];
    const classes = g.nodes.filter((n) => n.kind === "code" && n.title.startsWith("class ")).map((n) => ({ title: n.title, rect: n.rect, children: (n.children ?? []).map((k) => ({ id: k.id, title: k.title, rect: k.rect })) }));
    const edges = dbg.routes().filter((r) => r.cmds?.length).map((r) => {
      const a = r.cmds[0].p, b = r.cmds[r.cmds.length - 1].p;
      return { id: r.id, start: toS(a[0], a[1]), end: toS(b[b.length - 2], b[b.length - 1]) };
    });
    const badges = dbg.labels().filter((l) => l.badge).map((l) => ({ kind: l.kind, count: l.count, members: l.memberIds ?? [] }));
    const headers = g.nodes.filter((n) => n.kind === "file" && n.header).map((n) => ({ title: n.title, rect: n.header }));
    return { zoom: z, classes, edges, badges, headers };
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
    if (!id || !p?.getTotalLength) return null;
    const len = p.getTotalLength(), a = p.getPointAtLength(0), b = p.getPointAtLength(len), m = p.getScreenCTM();
    const T = (q) => [m.a * q.x + m.c * q.y + m.e, m.b * q.x + m.d * q.y + m.f];
    return { id, start: T(a), end: T(b) };
  }).filter(Boolean);
  const badges = [...document.querySelectorAll(".cgAggregateBadge")].map((b) => ({ kind: "", count: Number((/×\s*(\d+)/.exec(b.textContent ?? "") ?? [])[1] ?? 0), members: [], text: b.textContent }));
  const headers = [...document.querySelectorAll(".react-flow__node-fileGroup")].map((el) => { const r = el.getBoundingClientRect(); return { title: el.getAttribute("data-id") ?? "", rect: { x: r.left + 20, y: r.top + 6, w: 80, h: 30 } }; });
  const mm = /matrix\(([^)]+)\)/.exec(getComputedStyle(document.querySelector(".react-flow__viewport")).transform);
  return { zoom: mm ? Number(mm[1].split(",")[0]) : null, classes, edges, badges, headers };
}

const within = (pt, r, padX = 14, padY = 3) => pt[0] >= r.x - padX && pt[0] <= r.x + r.w + padX && pt[1] >= r.y - padY && pt[1] <= r.y + r.h + padY;
const rows = (c) => c.children.map((k) => k.title);
const geom = (c) => c.children.map((k) => [k.title, Math.round(k.rect.y - c.rect.y), Math.round(k.rect.h), Math.round(k.rect.x - c.rect.x), Math.round(k.rect.w)]);
const overlap = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;

async function toSymbol(s) {
  for (let i = 0; i < 45; i++) { const st = await s.state(); if (st.lod === "symbol" && (st.zoom ?? 0) >= 0.9) return st; await s.wheel(-120, { at: [0.5, 0.5] }); }
  return s.state();
}
/** click the centre of a rect given in the webview's pixels (the page mouse works in window pixels: add the webview frame's origin) */
async function clickRect(s, rect, mod) {
  const fb = await (await s.frame.frameElement()).boundingBox();
  if (mod) await s.page.keyboard.down(mod);
  await s.page.mouse.click(fb.x + rect.x + rect.w / 2, fb.y + rect.y + rect.h / 2, { delay: 80 });
  if (mod) await s.page.keyboard.up(mod);
  await sleep(1800);
}
const text = (s) => s.frame.locator("body").innerText();
const flat = (t) => t.replace(/\s+/g, " ");

/** notebook.ts (the survey's code): display parity with a method, edge end points, selection, Inspector, Focus, Multi-Focus, source jump. */
export async function ctorNotebookSession(ctx, renderer) {
  const s = await ctx.open(renderer, "ctor", { name: "ctor-notebook", rootFile: "notebook.ts", depth: "3" });
  const R = (id, pass, detail) => ctx.record(`${renderer}: ${id}`, pass, detail);
  const isRf = renderer === "reactflow";
  try {
    // display condition: at every zoom step a class card shows both rows or neither (the constructor is shown whenever a method is)
    const sweep = [];
    await s.fit();
    for (let i = 0; i < 40; i++) {
      const raw = await s.frame.evaluate(collect, isRf);
      const nb = raw.classes.find((c) => c.title.includes("Notebook"));
      sweep.push([+raw.zoom.toFixed(3), nb ? rows(nb).join("+") : "-"]);
      const st = await s.state();
      if (st.lod === "symbol" && (st.zoom ?? 0) >= 1.2) break;
      await s.wheel(-120, { at: [0.5, 0.5] });
    }
    R("N1 a class card shows `constructor()` exactly when it shows `open()` (every zoom step, Folder to Symbol)", sweep.every(([, r]) => r === "-" || r === "constructor()+open()"), sweep.filter(([, r]) => r !== "-" && r !== "constructor()+open()"));
    R("N1b the rows appear at some step (the sweep reached the Symbol layer)", sweep.some(([, r]) => r === "constructor()+open()"), sweep.map(([z, r]) => `${z}:${r}`).slice(-4));
    await toSymbol(s);
    const raw = await s.frame.evaluate(collect, isRf);
    const nb = raw.classes.find((c) => c.title.includes("Notebook"));
    const [c0, m0] = nb ? nb.children : [];
    R("N2 the constructor row has the geometry of a method row (same x, width, height; the next row one pitch below)", Boolean(c0 && m0) && Math.abs(c0.rect.x - m0.rect.x) < 1 && Math.abs(c0.rect.w - m0.rect.w) < 1 && Math.abs(c0.rect.h - m0.rect.h) < 1 && m0.rect.y > c0.rect.y + c0.rect.h, nb && geom(nb));
    const flowE = raw.edges.find((e) => /dataflow/.test(e.id) && /title <- /.test(e.id));
    const consE = raw.edges.find((e) => /^constructs/.test(e.id));
    R("N3 the argument edge `title <- \"Daily\"` ends on the constructor row", Boolean(flowE && c0) && within(flowE.end, c0.rect), flowE && { end: flowE.end.map(Math.round), row: c0 && { y: Math.round(c0.rect.y), h: Math.round(c0.rect.h) } });
    R("N3b `constructs` ends on the class card, not on a member row", Boolean(consE && nb) && within(consE.end, nb.rect) && !nb.children.some((k) => within(consE.end, k.rect, 0, 0)), consE && consE.end.map(Math.round));
    await s.shot("symbol");
    // selection: the constructor row selects the constructor (Inspector, Focus), like a method
    await clickRect(s, c0.rect);
    let body = flat(await text(s));
    R("N4 selecting the constructor row: Inspector names `Notebook.constructor`, kind `constructor`, its signature; the Focus bar names it", /Notebook\.constructor/.test(body.slice(body.indexOf("SELECTED NODE"), body.indexOf("SELECTED NODE") + 400)) && /constructor · notebook\.ts/.test(body) && /\(title: string\)/.test(body) && /Focus 1 node Notebook\.constructor/.test(body), body.slice(body.indexOf("SELECTED NODE"), body.indexOf("SELECTED NODE") + 200));
    await s.shot("focus-constructor");
    // the same click on a method row gives the same kind of result (the path is shared)
    const raw2 = await s.frame.evaluate(collect, isRf);
    const m2 = raw2.classes.find((c) => c.title.includes("Notebook")).children.find((k) => k.title === "open()");
    await clickRect(s, m2.rect);
    body = flat(await text(s));
    R("N5 the method row behaves the same: Inspector `Notebook.open`, kind `method`, the Focus bar names it", /Notebook\.open/.test(body.slice(body.indexOf("SELECTED NODE"), body.indexOf("SELECTED NODE") + 400)) && /method · notebook\.ts/.test(body) && /Focus 1 node Notebook\.open/.test(body), body.slice(body.indexOf("SELECTED NODE"), body.indexOf("SELECTED NODE") + 160));
    // Multi-Focus: Ctrl+click adds the constructor
    const raw3 = await s.frame.evaluate(collect, isRf);
    const c3 = raw3.classes.find((c) => c.title.includes("Notebook")).children.find((k) => k.title === "constructor()");
    await clickRect(s, c3.rect, "Control");
    body = flat(await text(s));
    R("N6 Multi-Focus: Ctrl+click adds the constructor to the method (Focus 2 nodes, both named)", /Focus 2 nodes/.test(body) && /Notebook\.open/.test(body) && /Notebook\.constructor/.test(body), body.slice(body.indexOf("Focus "), body.indexOf("Focus ") + 90));
    await s.shot("multifocus");
    // source jump: "Open source" of the selected constructor reveals its declaration (line 3, column 3), of a method its own (line 7)
    const status = async () => flat(await s.page.locator("#workbench\\.parts\\.statusbar").innerText().catch(() => ""));
    const jump = async (title) => {
      const r = await s.frame.evaluate(collect, isRf);
      const k = r.classes.find((c) => c.title.includes("Notebook")).children.find((x) => x.title === title);
      await clickRect(s, k.rect);
      await s.frame.locator('button[aria-label="Open source"]').first().click({ delay: 60 });
      await sleep(2500);
      return status();
    };
    const stC = await jump("constructor()"), stM = await jump("open()");
    // the jump selects the whole declaration (its range), so the cursor sits at the declaration's end: the constructor ends at line 5 column 4 (`  }`), `open() {}` at line 7 column 12
    const at = (t) => (/Ln \d+, Col \d+( \(\d+ selected\))?/.exec(t) ?? [])[0];
    R("N7 source jump: the constructor selects its own declaration (ends line 5, column 4), the method its own (ends line 7, column 12)", /^Ln 5, Col 4 \(\d+ selected\)$/.test(at(stC) ?? "") && /^Ln 7, Col 12 \(\d+ selected\)$/.test(at(stM) ?? ""), { constructor: at(stC), method: at(stM) });
  } finally { await s.close(); }
}

/** shop.ts: a constructor in another file; relations written in the constructor; a collapsed file keeps the relation count. */
export async function ctorShopSession(ctx, renderer) {
  const s = await ctx.open(renderer, "ctor", { name: "ctor-shop", rootFile: "shop.ts", depth: "3" });
  const R = (id, pass, detail) => ctx.record(`${renderer}: ${id}`, pass, detail);
  const isRf = renderer === "reactflow";
  try {
    await toSymbol(s);
    const raw = await s.frame.evaluate(collect, isRf);
    const book = raw.classes.find((c) => c.title.includes("Book"));
    const ctor = book?.children.find((k) => k.title === "constructor()");
    R("K1 the constructor of a class in another file is a row of its class card (analysis range includes book.ts)", Boolean(ctor) && rows(book).join("+") === "constructor()+open()", book && rows(book));
    const callE = raw.edges.find((e) => /^calls/.test(e.id) && /book\.ts/.test(e.id.split("->")[0]) && /util\.ts/.test(e.id.split("->")[1] ?? ""));
    R("K2 a call written in the constructor body (`log(title)`) starts on the constructor row", Boolean(callE && ctor) && within(callE.start, ctor.rect), callE && { start: callE.start.map(Math.round), row: ctor && { y: Math.round(ctor.rect.y), h: Math.round(ctor.rect.h) } });
    const argE = raw.edges.filter((e) => e.id.startsWith("dataflow") && (e.id.includes("title <- ") || e.id.includes("pages <- ")));
    const consE = raw.edges.find((e) => e.id.startsWith("constructs"));
    R("K3 `constructs` from the other file ends on the class card, not on a member row", Boolean(book && consE) && within(consE.end, book.rect) && !book.children.some((k) => within(consE.end, k.rect, 0, 0)), { constructs: consE && consE.end.map(Math.round) });
    R("K3b both argument relations from the other file end on the constructor row (found by the constructor's declaration)", Boolean(ctor) && argE.length === 2 && argE.every((e) => within(e.end, ctor.rect)), { args: argE.map((e) => e.end.map(Math.round)), row: ctor && { y: Math.round(ctor.rect.y), h: Math.round(ctor.rect.h) } });
    await s.shot("symbol");
    // hiding a file group (the group click of the adaptive policy) draws its relations as aggregates and takes the class card's rows away; showing it brings the rows back.
    // (That the aggregates account for every relation is checked on the projection itself: src/test/ctorProjection.test.ts.)
    await s.fit();
    const raw1 = await s.frame.evaluate(collect, isRf);
    const hdr1 = raw1.headers.find((h) => /book.ts/.test(h.title));
    if (!hdr1) { R("K4 hide book.ts", false, "no header found"); return; }
    await clickRect(s, hdr1.rect);
    await sleep(1500);
    const rawC = await s.frame.evaluate(collect, isRf);
    await s.shot("collapsed");
    R("K4 hiding book.ts draws its two argument relations as one aggregate (x2) and no constructor row", rawC.badges.some((b) => b.count === 2) && !rawC.classes.some((c) => c.title.includes("Book")), { badges: rawC.badges.map((b) => b.text ?? `${b.kind} x${b.count}`), bookCard: rawC.classes.some((c) => c.title.includes("Book")) });
    const hdr2 = (await s.frame.evaluate(collect, isRf)).headers.find((h) => /book.ts/.test(h.title));
    if (hdr2) await clickRect(s, hdr2.rect);
    await sleep(1800);
    await toSymbol(s);
    const book2 = (await s.frame.evaluate(collect, isRf)).classes.find((c) => c.title.includes("Book"));
    R("K5 showing book.ts again brings back both rows", Boolean(book2) && rows(book2).join("+") === "constructor()+open()", book2 && rows(book2));
  } finally { await s.close(); }
}

/** complex.ts: eight classes, six constructors: no overlap, the arguments end on constructor rows, the rows are those of the other renderer. Returns the rows for the parity check. */
export async function ctorComplexSession(ctx, renderer) {
  const s = await ctx.open(renderer, "ctor", { name: "ctor-complex", rootFile: "complex.ts", depth: "3" });
  const R = (id, pass, detail) => ctx.record(`${renderer}: ${id}`, pass, detail);
  const isRf = renderer === "reactflow";
  try {
    await toSymbol(s);
    const raw = await s.frame.evaluate(collect, isRf);
    const names = raw.classes.map((c) => c.title.replace("class ", ""));
    const withCtor = raw.classes.filter((c) => rows(c).includes("constructor()")).map((c) => c.title.replace("class ", "")).sort();
    R("X1 six of the eight classes show a constructor row; Plain and Inherited (no declared constructor) show none", names.length === 8 && JSON.stringify(withCtor) === JSON.stringify(["Base", "Derived", "Money", "OnlyCtor", "Shape", "Tags"]), { names, withCtor });
    let overlaps = 0;
    for (let i = 0; i < raw.classes.length; i++) for (let j = i + 1; j < raw.classes.length; j++) if (overlap(raw.classes[i].rect, raw.classes[j].rect)) overlaps++;
    R("X2 no two class cards overlap", overlaps === 0, overlaps);
    const ctorRows = raw.classes.flatMap((c) => c.children.filter((k) => k.title === "constructor()").map((k) => k.rect));
    const flows = raw.edges.filter((e) => /^dataflow/.test(e.id) && / <- /.test(e.id));
    const onRow = flows.filter((e) => ctorRows.some((r) => within(e.end, r))).length;
    R("X3 every argument edge of this project ends on a constructor row (none on a class header)", flows.length >= 18 && onRow === flows.length, { flows: flows.length, onConstructorRow: onRow });
    const calls = raw.edges.filter((e) => /^calls/.test(e.id) && /constructor|super/.test(e.id) === false);
    void calls;
    await s.shot("symbol");
    return { rows: raw.classes.map((c) => [c.title, Math.round(raw.zoom * 1000) / 1000, geom(c)]) };
  } finally { await s.close(); }
}

/** Both renderers draw the same rows (title, offset, height) for every class of the complex project. */
export function ctorParity(ctx, gl, rf) {
  if (!gl || !rf) { ctx.record("X4 WebGL and React Flow draw the same rows", false, "a session is missing"); return; }
  const norm = (x) => Object.fromEntries(x.rows.map(([t, z, g]) => [t, { z, g: g.map(([n, dy, h, dx, w]) => [n, dy, h, dx, w]) }]));
  const a = norm(gl), b = norm(rf);
  const diffs = [];
  for (const t of Object.keys(a)) {
    if (!b[t]) { diffs.push(`${t}: missing in React Flow`); continue; }
    if (Math.abs(a[t].z - b[t].z) > 0.02) { diffs.push(`${t}: zoom ${a[t].z} / ${b[t].z}`); continue; }
    if (JSON.stringify(a[t].g.map((r) => r[0])) !== JSON.stringify(b[t].g.map((r) => r[0]))) diffs.push(`${t}: rows ${a[t].g.map((r) => r[0])} / ${b[t].g.map((r) => r[0])}`);
    else a[t].g.forEach((r, i) => { if (r.slice(1).some((v, k) => Math.abs(v - b[t].g[i][k + 1]) > 2)) diffs.push(`${t}/${r[0]}: ${r.slice(1)} / ${b[t].g[i].slice(1)}`); });
  }
  ctx.record("X4 WebGL and React Flow draw the same rows (title, offset, height, x, width within 2 px) for all classes", diffs.length === 0, diffs.slice(0, 4));
}

/** Renderer switch at run time keeps the constructor row; the geometry is the same after the round trip. */
export async function ctorSwitchSession(ctx) {
  const s = await ctx.open("webgl", "ctor", { name: "ctor-switch", rootFile: "notebook.ts", depth: "3" });
  const R = (id, pass, detail) => ctx.record(`switch: ${id}`, pass, detail);
  const set = (r) => { const st = JSON.parse(fs.readFileSync(s.settingsFile, "utf8")); st["cogic.experimental.renderer"] = r; fs.writeFileSync(s.settingsFile, JSON.stringify(st)); };
  const until = async (fn, ms = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* retry */ } await sleep(500); } return false; };
  const rfUp = async () => (await s.frame.locator(".canvasFlow .react-flow__pane").count()) > 0 && (await s.frame.locator('[data-renderer="webgl"] canvas').count()) === 0;
  const glUp = async () => (await s.frame.locator('[data-renderer="webgl"] canvas').count()) > 0;
  const read = async (isRf) => { const raw = await s.frame.evaluate(collect, isRf); const c = raw.classes.find((x) => x.title.includes("Notebook")); return c ? rows(c).join("+") : "-"; };
  try {
    await toSymbol(s);
    R("W1 WebGL: the class card shows constructor() and open()", (await read(false)) === "constructor()+open()", await read(false));
    set("reactflow");
    R("W2 switch to React Flow takes effect", await until(rfUp), null);
    await sleep(4000);
    let r = "-";
    for (let i = 0; i < 40 && r !== "constructor()+open()"; i++) { r = await read(true); if (r === "constructor()+open()") break; await s.wheel(-120, { at: [0.5, 0.5] }); }
    R("W3 React Flow shows the same rows", r === "constructor()+open()", r);
    set("webgl");
    R("W4 back to WebGL", await until(glUp), null);
    await sleep(5000);
    let g = "-";
    for (let i = 0; i < 40 && g !== "constructor()+open()"; i++) { g = await read(false); if (g === "constructor()+open()") break; await s.wheel(-120, { at: [0.5, 0.5] }); }
    R("W5 WebGL again shows the same rows", g === "constructor()+open()", g);
  } finally { await s.close(); }
}

/** Exports made with a constructor in the graph carry it (SVG text, HTML report, JPG made). */
export async function ctorExportSession(ctx, renderer) {
  const s = await ctx.open(renderer, "ctor", { name: "ctor-export", rootFile: "notebook.ts", depth: "3" });
  const R = (id, pass, detail) => ctx.record(`${renderer}: ${id}`, pass, detail);
  const press = async (name, exact = false) => { const l = s.frame.getByRole("button", { name: exact ? name : new RegExp(name, "i") }); if (!(await l.count())) return false; await l.first().dispatchEvent("click"); return true; };
  const exportAs = async (name, output, fmt) => {
    const out = path.join(s.OUT, name);
    await s.app.evaluate(({ dialog }, target) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: target }); }, out);
    await press("Download", true); await sleep(1500);
    await s.frame.getByText(output, { exact: false }).first().dispatchEvent("click").catch(() => {}); await sleep(500);
    if (fmt) { const f = s.frame.getByText(fmt, { exact: true }); if (await f.count()) await f.first().dispatchEvent("click"); await sleep(400); }
    await press("Save…", true);
    for (let k = 0; k < 90 && !fs.existsSync(out); k++) await sleep(500);
    await sleep(1200); await press("Close Export|Cancel"); await sleep(1000);
    return fs.existsSync(out) ? out : null;
  };
  try {
    await toSymbol(s);
    const svg = await exportAs("c.svg", "Graph Snapshot", "SVG");
    const html = await exportAs("c.html", "Analysis Report", null);
    const jpg = await exportAs("c.jpg", "Graph Snapshot", "JPG");
    const t = (f) => (f ? fs.readFileSync(f, "utf8") : "");
    R("E1 the three exports were made with the constructor in the graph", Boolean(svg && html && jpg), { svg: Boolean(svg), html: Boolean(html), jpg: Boolean(jpg) });
    R("E2 the SVG draws `constructor()`", /constructor\(\)/.test(t(svg)), null);
    R("E3 the HTML report lists `Notebook.constructor`", /Notebook\.constructor/.test(t(html)), null);
  } finally { await s.close(); }
}

/** inherit.ts: a constructor inherited from a class in another file, and super(...) across files. Root inherit.ts, depth 3: shop-like callers, Special (no constructor), Sub (super), Book (the constructor). */
export async function ctorInheritSession(ctx, renderer) {
  const s = await ctx.open(renderer, "ctor", { name: "ctor-inherit", rootFile: "inherit.ts", depth: "3" });
  const R = (id, pass, detail) => ctx.record(`${renderer}: ${id}`, pass, detail);
  const isRf = renderer === "reactflow";
  try {
    await toSymbol(s);
    const raw = await s.frame.evaluate(collect, isRf);
    const book = raw.classes.find((c) => c.title.includes("Book"));
    const special = raw.classes.find((c) => c.title.includes("Special"));
    const sub = raw.classes.find((c) => c.title.includes("Sub"));
    const bookCtor = book?.children.find((k) => k.title === "constructor()");
    const subCtor = sub?.children.find((k) => k.title === "constructor()");
    R("I1 Book and Sub show a constructor row; Special (it declares none) shows none", Boolean(bookCtor && subCtor) && Boolean(special) && !rows(special).includes("constructor()"), { book: book && rows(book), sub: sub && rows(sub), special: special && rows(special) });
    const viaSpecial = raw.edges.filter((e) => e.id.startsWith("dataflow") && (e.id.includes('title <- "x"') || e.id.includes("pages <- 2")));
    const consSpecial = raw.edges.find((e) => e.id.startsWith("constructs") && e.id.includes("special.ts"));
    R("I2 `new Special(...)`: `constructs` ends on the Special card", Boolean(special && consSpecial) && within(consSpecial.end, special.rect), consSpecial && consSpecial.end.map(Math.round));
    R("I3 its arguments end on Book's constructor row (the constructor that is run), not on Special", viaSpecial.length === 2 && viaSpecial.every((e) => bookCtor && within(e.end, bookCtor.rect) && !within(e.end, special.rect, 0, 0)), { args: viaSpecial.map((e) => e.end.map(Math.round)) });
    const superCall = raw.edges.find((e) => e.id.startsWith("calls") && e.id.split("->")[0].includes("sub.ts") && (e.id.split("->")[1] ?? "").includes("book.ts"));
    R("I4 super(...) in Sub: the call starts on Sub's constructor row and ends on Book's constructor row", Boolean(superCall && subCtor && bookCtor) && within(superCall.start, subCtor.rect) && within(superCall.end, bookCtor.rect), superCall && { start: superCall.start.map(Math.round), end: superCall.end.map(Math.round) });
    const superArgs = raw.edges.filter((e) => e.id.startsWith("dataflow") && e.id.split("->")[0].includes("sub.ts"));
    R("I5 the arguments of super(...) end on Book's constructor row", superArgs.length === 2 && superArgs.every((e) => bookCtor && within(e.end, bookCtor.rect)), { args: superArgs.map((e) => e.end.map(Math.round)) });
    await s.shot("symbol");
  } finally { await s.close(); }
}
