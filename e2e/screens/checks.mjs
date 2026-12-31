// The checks of `npm run verify:screens`. Each takes a context { open(renderer, opts), record(id, pass, detail), note(id, text) } and works for BOTH renderers
// where the renderer draws the thing (a check that cannot apply to one renderer says so with note(), never with a silent pass).
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./session.mjs";

// The five JSX relations of fixtures/props and the props label each one carries (owner-approved design, Q3): lines of a label are joined with "|".
export const PROPS_EXPECT = [
  "extra={extra}|onSave={save}",
  "count: 2 values|onSelect={handleSelect}|title: 2 values|2 sites · +2 more props",
  'label="live"',
  "label: 2 values|onClick={onSave}|2 sites · + spread",
  'label="beta"',
].sort();
const key = (labels) => labels.map((l) => l.lines.join("|")).sort();
const close = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 0.001);

/** Zoom sweep on fixtures/props: layer, zoom and props labels at every wheel step; Alt and Ctrl zoom; pinned layers (WebGL); Focus. One session per renderer. */
export async function mainSession(ctx, renderer, { golden, shots = true }) {
  const s = await ctx.open(renderer, "props", { name: "zoom" });
  const rows = [];
  try {
    const row = async (i) => { const st = await s.state(); const p = await s.propsLabels(); return { i, ...st, props: p.length, lines: key(p) }; };
    rows.push(await row(0));
    if (shots) await s.shot("fit");
    for (let i = 1; i <= 28; i++) {
      await s.wheel(-40);
      rows.push(await row(i));
      if (shots && [14, 16, 22].includes(i)) await s.shot(`step-${i}`);
    }
    const first = rows.find((r) => r.props > 0);
    const R = (id, pass, detail) => ctx.record(`${renderer}: ${id}`, pass, detail);
    R("Z1 Fit: Symbol layer, no props label", rows[0].lod === "symbol" && rows[0].props === 0, rows[0]);
    R("Z2 labels appear at a readable zoom (1.0 to 1.3) and all five are there", Boolean(first) && first.zoom >= 1.0 && first.zoom <= 1.3 && first.props === 5, first);
    R("Z3 the five labels carry the approved lines", Boolean(first) && JSON.stringify(first.lines) === JSON.stringify(PROPS_EXPECT), first?.lines);
    R("Z4 hidden just before, and visible at every later step", Boolean(first) && rows.filter((r) => r.i < first.i).every((r) => r.props === 0) && rows.filter((r) => r.i >= first.i).every((r) => r.props === 5), rows.map((r) => r.props));
    for (let i = 0; i < 28; i++) await s.wheel(40);
    const back = await row(28);
    R("Z5 zooming out hides them again", back.props === 0 && back.zoom < (first?.zoom ?? 0), back);
    if (golden?.[renderer]) R("Z6 zoom and layer sequence equals the recorded golden", close(rows.map((r) => r.zoom), golden[renderer].zooms) && JSON.stringify(rows.map((r) => r.lod)) === JSON.stringify(golden[renderer].lods), { first: first?.zoom, golden: golden[renderer].first });
    else ctx.note(`${renderer}: Z6`, "NOT_RUN: no golden recorded (run with --update-golden once the screens are approved)");
    // Alt and Ctrl zoom: same zoom and layer path as the plain wheel, labels at the same zoom
    for (const mod of ["Alt", "Control"]) {
      await s.fit();
      const mrows = [await row(0)];
      for (let i = 1; i <= 20; i++) { await s.wheel(-40, { mod }); mrows.push(await row(i)); }
      const same = mrows.every((m, i) => Math.abs(m.zoom - rows[i].zoom) < 0.001 && m.lod === rows[i].lod && m.props === rows[i].props);
      R(`M ${mod} + wheel zooms like the plain wheel (zoom, layer, labels, 20 steps)`, same, mrows.filter((m, i) => m.zoom !== rows[i].zoom || m.props !== rows[i].props).slice(0, 2));
    }
    // layer pinning: WebGL only (React Flow has no View buttons that work)
    if (renderer === "webgl") {
      for (const layer of ["Folder", "File", "Symbol"]) {
        await s.setView(layer); await s.fit();
        for (let i = 0; i < 20; i++) await s.wheel(-40);
        const r = await row(20);
        const want = layer.toLowerCase();
        R(`L ${layer} pinned: layer kept at any zoom, props label only at Symbol`, r.lod === want && (want === "symbol" ? r.props === 5 : r.props === 0), r);
      }
      await s.setView("Auto");
    } else {
      const disabled = await s.frame.locator('.viewOptions [data-view="folder"]').first().isDisabled().catch(() => "missing");
      ctx.note(`${renderer}: L`, `Layer pinning is not available in React Flow (View buttons ${disabled === true ? "disabled" : String(disabled)}): not applicable`);
    }
    // Focus: selecting the Card shows it in the Inspector and keeps the layer
    await s.fit();
    if (renderer === "webgl") {
      const g = await s.frame.evaluate(() => window.__cogicWebglDebug.geometry());
      const n = g.nodes.find((x) => /^Card/.test(x.title ?? "") && x.kind === "code");
      const cb = await s.canvas.boundingBox(); const cr = await s.canvas.evaluate((el) => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top }; });
      await s.page.mouse.click(cb.x - cr.x + n.rect.x + n.rect.w / 2, cb.y - cr.y + n.rect.y + n.rect.h / 2, { delay: 80 });
    } else {
      await s.frame.evaluate(() => { const n = [...document.querySelectorAll(".react-flow__node-code")].find((x) => /Card/.test(x.getAttribute("data-id") ?? "")); n?.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    }
    await sleep(2500);
    if (shots) await s.shot("focus-card");
    const body = await s.frame.locator("body").innerText();
    const st = await s.state();
    R("F selecting Card shows it in the Inspector and keeps the Symbol layer", !/No node selected/.test(body.slice(body.indexOf("SELECTED NODE"), body.indexOf("SELECTED NODE") + 200)) && st.lod === "symbol", { lod: st.lod });
  } finally { await s.close(); }
  return { rows, shotsDir: path.join(s.OUT, "shots") };
}

/** Policy fixed (the product default): no props label at any zoom. */
export async function fixedSession(ctx, renderer) {
  const s = await ctx.open(renderer, "props", { policy: "fixed", params: null, name: "fixed" });
  try {
    const counts = [(await s.propsLabels()).length];
    for (let i = 1; i <= 28; i++) { await s.wheel(-40); if (i % 4 === 0) counts.push((await s.propsLabels()).length); }
    ctx.record(`${renderer}: H policy fixed: no props label at any zoom`, counts.every((c) => c === 0), counts);
  } finally { await s.close(); }
}

/** Renderer parity from the two main sessions: same zoom path, same first visible zoom, same labels at every step. */
export function parity(ctx, rf, gl) {
  const z = (r) => r.rows.map((x) => x.zoom);
  ctx.record("P1 React Flow and WebGL: same zoom and layer at every step", close(z(rf), z(gl)) && rf.rows.every((x, i) => x.lod === gl.rows[i].lod), null);
  ctx.record("P2 React Flow and WebGL: same number of props labels at every step", JSON.stringify(rf.rows.map((x) => x.props)) === JSON.stringify(gl.rows.map((x) => x.props)), { rf: rf.rows.map((x) => x.props), gl: gl.rows.map((x) => x.props) });
  ctx.record("P3 React Flow and WebGL: the same label text at every step", JSON.stringify(rf.rows.map((x) => x.lines)) === JSON.stringify(gl.rows.map((x) => x.lines)), null);
}

/** Baseline build: the zoom and layer path of a build that is NOT the change must equal the current one (regression of Semantic Zoom). */
export async function baselineSession(ctx, renderer, current) {
  const s = await ctx.open(renderer, "props", { extensionPath: ctx.baseline, tag: "baseline", name: "zoom" });
  try {
    const rows = [await s.state()];
    await s.shot("fit");
    for (let i = 1; i <= 28; i++) { await s.wheel(-40); rows.push(await s.state()); if ([14, 16, 22].includes(i)) await s.shot(`step-${i}`); }
    const same = close(rows.map((r) => r.zoom), current.rows.map((r) => r.zoom)) && rows.every((r, i) => r.lod === current.rows[i].lod);
    ctx.record(`${renderer}: B zoom and layer path equal the baseline build's (29 steps)`, same, same ? null : rows.map((r, i) => [r.zoom, current.rows[i].zoom]).filter(([a, b]) => Math.abs(a - b) > 0.001).slice(0, 3));
  } finally { await s.close(); }
  return { shotsDir: path.join(s.OUT, "shots") };
}

const aggParts = (l) => { try { return JSON.parse(String(l.edgeId).replace(/^aggregate:/, "")); } catch { return []; } };

/** Aggregated edges on fixtures/aggregate (Page.tsx collapsed): no props label on an aggregate, the ordinary edge keeps its label, the Inspector lists both relations. */
export async function aggregateSession(ctx, renderer) {
  const s = await ctx.open(renderer, "aggregate", { name: "aggregate" });
  const R = (id, pass, detail) => ctx.record(`${renderer}: ${id}`, pass, detail);
  try {
    const lines = async () => (await s.propsLabels()).map((l) => l.lines.join("|")).sort();
    for (let i = 0; i < 20; i++) await s.wheel(-40);
    const expanded = await lines();
    R("AG1 expanded: the single JSX relations carry their labels", JSON.stringify(expanded) === JSON.stringify(['label="live"', 'title="Footer"|tone="loud"', 'title="Header"|tone="calm"'].sort()), expanded);
    await s.fit();
    const cb = await s.canvas.boundingBox();
    const cr = await s.canvas.evaluate((el) => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top }; });
    const off = { x: cb.x - cr.x, y: cb.y - cr.y };
    let badgeAt;   // client position of the badge of the Page -> Card aggregate, at Fit
    if (renderer === "webgl") {
      let g = await s.frame.evaluate(() => window.__cogicWebglDebug.geometry());
      const page = g.nodes.find((n) => n.title === "Page.tsx");
      await s.page.mouse.click(off.x + page.header.x + page.header.w / 2, off.y + page.header.y + page.header.h / 2, { delay: 80 }); await sleep(3000);
      const labels = await s.frame.evaluate(() => window.__cogicWebglDebug.labels());
      const b = labels.find((l) => l.badge && /^file:.*Page\.tsx/.test(String(aggParts(l)[1])));
      badgeAt = b ? { x: b.x * g.viewport.zoom + g.viewport.x + cr.x, y: b.y * g.viewport.zoom + g.viewport.y + cr.y } : null;
    } else {
      const pg = await s.frame.evaluate(() => { const n = [...document.querySelectorAll(".react-flow__node-fileGroup")].find((x) => /Page\.tsx/.test(x.getAttribute("data-id") ?? "")); const r = n.getBoundingClientRect(); return { left: r.left, top: r.top }; });
      await s.page.mouse.click(off.x + pg.left + 30, off.y + pg.top + 18, { delay: 80 }); await sleep(3000);
      const badges = await s.frame.evaluate(() => [...document.querySelectorAll(".cgAggregateBadge")].map((b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
      badgeAt = [...badges].sort((a, b) => b.y - a.y)[0] ?? null;   // Page -> Card is the lowest aggregate on the screen
    }
    R("AG2 Page.tsx collapses into aggregated edges (badges drawn)", Boolean(badgeAt), badgeAt);
    if (!badgeAt) return;
    for (let i = 0; i < 20; i++) await s.wheel(-40, { at: [(badgeAt.x - cr.x) / cb.width, (badgeAt.y - cr.y) / cb.height] });
    const collapsed = await lines();
    await s.shot("aggregate-collapsed");
    R("AG3 no props label on an aggregated edge (only the ordinary edge's label may remain)", collapsed.every((l) => !/Header|Footer/.test(l)), collapsed);
    // Inspector of the aggregate: click each badge, take the one whose list has both Page.tsx use sites
    const badgesNow = renderer === "webgl"
      ? await s.frame.evaluate(() => { const g = window.__cogicWebglDebug.geometry(); return window.__cogicWebglDebug.labels().filter((l) => l.badge).map((l) => ({ x: l.x * g.viewport.zoom + g.viewport.x, y: l.y * g.viewport.zoom + g.viewport.y })); }).then((a) => a.map((p) => ({ x: p.x + cr.x, y: p.y + cr.y })))
      : await s.frame.evaluate(() => [...document.querySelectorAll(".cgAggregateBadge")].map((b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
    let found = "";
    for (const b of badgesNow) {
      await s.page.mouse.click(off.x + b.x, off.y + b.y, { delay: 80 }); await sleep(2000);
      const body = await s.frame.locator("body").innerText();
      const at = body.indexOf("AGGREGATED RELATIONS");
      if (at >= 0 && /Page\.tsx:4:10/.test(body.slice(at, at + 1800)) && /Page\.tsx:8:10/.test(body.slice(at, at + 1800))) { found = body.slice(at, at + 1800); break; }
    }
    await s.shot("aggregate-inspector");
    R("AG4 the Inspector lists both relations behind the aggregate with their use sites", found !== "", found.slice(0, 120));
  } finally { await s.close(); }
}

/** Renderer switch at run time (the hidden setting is changed in the profile; VS Code forwards it): the label state of one renderer never shows in the other. */
export async function switchSession(ctx) {
  const s = await ctx.open("webgl", "props", { name: "switch" });
  const R = (id, pass, detail) => ctx.record(`switch: ${id}`, pass, detail);
  const set = (r) => { const st = JSON.parse(fs.readFileSync(s.settingsFile, "utf8")); st["cogic.experimental.renderer"] = r; fs.writeFileSync(s.settingsFile, JSON.stringify(st)); };
  const gl = () => s.frame.evaluate(() => (window.__cogicWebglDebug ? window.__cogicWebglDebug.labels().filter((l) => Array.isArray(l.propsLines)).length : -1)).catch(() => -1);
  const rfN = () => s.frame.locator('[data-testid="jsx-props-label"]').count();
  const rfZoom = () => s.frame.evaluate(() => { const v = document.querySelector(".react-flow__viewport"); const m = v && /matrix\(([^)]+)\)/.exec(getComputedStyle(v).transform); return m ? Number(m[1].split(",")[0]) : null; });
  const until = async (fn, ms = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* retry */ } await sleep(500); } return false; };
  const rfUp = async () => (await s.frame.locator(".canvasFlow .react-flow__pane").count()) > 0 && (await s.frame.locator('[data-renderer="webgl"] canvas').count()) === 0;
  const glUp = async () => (await s.frame.locator('[data-renderer="webgl"] canvas').count()) > 0 && (await rfN()) === 0;
  try {
    for (let i = 0; i < 22; i++) await s.wheel(-40);
    R("S1 WebGL zoomed in: 5 labels, none from React Flow", (await gl()) === 5 && (await rfN()) === 0, { gl: await gl(), rf: await rfN() });
    set("reactflow");
    R("S2 switch to React Flow takes effect", await until(rfUp), null);
    await sleep(4000);
    const z = await rfZoom(), n = await rfN();
    R("S3 React Flow labels follow its own zoom (>= 1.15: 5, else 0)", z !== null && (z >= 1.1516 ? n === 5 : n === 0), { z, n });
    await s.frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2500);
    R("S4 React Flow at Fit: no labels", (await rfN()) === 0, await rfN());
    set("webgl");
    R("S5 back to WebGL: no React Flow label left", await until(glUp), null);
    await sleep(5000);
    R("S6 WebGL at Fit: no labels", (await gl()) === 0, await gl());
    set("reactflow");
    R("S7 second switch to React Flow works", await until(rfUp), null);
  } finally { await s.close(); }
}

/** Optional (--export): JPG / SVG / HTML exports never carry a props label, zoomed out or in. */
export async function exportSession(ctx, renderer) {
  const s = await ctx.open(renderer, "props", { name: "export" });
  const R = (id, pass, detail) => ctx.record(`${renderer}: ${id}`, pass, detail);
  const press = async (name, exact = false) => { const l = s.frame.getByRole("button", { name: exact ? name : new RegExp(name, "i") }); if (!(await l.count())) return false; await l.first().dispatchEvent("click"); return true; };
  const exportAs = async (name, output, fmt) => {
    const out = path.join(s.OUT, name);
    await s.app.evaluate(({ dialog }, target) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: target }); }, out);
    await press("Download", true); await sleep(1500);
    await s.frame.getByText(output, { exact: false }).first().dispatchEvent("click").catch(() => {}); await sleep(500);
    if (fmt) { const f = s.frame.getByText(fmt, { exact: true }); if (await f.count()) await f.first().dispatchEvent("click"); await sleep(400); }
    await press("Save…", true);   // exact name: in React Flow every node is a button, a regex such as /Save/ would select the save() node
    for (let k = 0; k < 90 && !fs.existsSync(out); k++) await sleep(500);
    await sleep(1200); await press("Close Export|Cancel"); await sleep(1000);
    return fs.existsSync(out) ? out : null;
  };
  const needles = ["more props", ": 2 values", "sites ·", "+ spread"];
  try {
    const files = {};
    for (const [state, steps] of [["out", 0], ["in", 22]]) {
      await s.fit();
      for (let i = 0; i < steps; i++) await s.wheel(-40);
      const onScreen = (await s.propsLabels()).length;
      files[state] = { onScreen, svg: await exportAs(`${state}.svg`, "Graph Snapshot", "SVG"), html: await exportAs(`${state}.html`, "Analysis Report", null), jpg: await exportAs(`${state}.jpg`, "Graph Snapshot", "JPG") };
    }
    const text = (f) => (f ? fs.readFileSync(f, "utf8") : "");
    R("X1 zoomed in with labels on screen, the exports were made", files.in.onScreen === 5 && Boolean(files.in.svg && files.in.html && files.in.jpg), { onScreen: files.in.onScreen });
    R("X2 SVG and HTML carry no props label text (zoomed in and out)", ["out", "in"].every((k) => needles.every((n) => !text(files[k].svg).includes(n) && !text(files[k].html).includes(n))), null);
    if (renderer === "webgl") R("X3 WebGL exports are identical zoomed in and out (JPG, SVG)", Boolean(files.in.jpg) && fs.readFileSync(files.in.jpg).equals(fs.readFileSync(files.out.jpg)) && text(files.in.svg) === text(files.out.svg), null);
  } finally { await s.close(); }
}
