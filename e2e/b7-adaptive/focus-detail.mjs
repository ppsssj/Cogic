// Focus Detail verification (B7): Single-Focus, Multi-Focus, every node, repeated add/release. WebGL renderer, Playwright-Electron.
// Cards are clicked through the app's own geometry hook (the card's rect read from the page), no fixed screen coordinates.
// Usage: node focus-detail.mjs <policy> <outDir> [depth] [workspaceDir]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { _electron: electron } = require("playwright-core");
const REPO = "C:/dev/Cogic";
const VSCODE = "C:/Users/tt/AppData/Local/Programs/Microsoft VS Code/Code.exe";
const [policy, outArg, depthArg, wsArg] = process.argv.slice(2);
const OUT = path.resolve(outArg);
if (fs.existsSync(OUT)) fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "shots"), { recursive: true });
const userData = path.join(OUT, "user-data"), workspace = path.join(OUT, "workspace");
fs.mkdirSync(path.join(userData, "User"), { recursive: true });
fs.cpSync(wsArg ? path.resolve(wsArg) : path.join(REPO, "docs", "demo-workspace"), workspace, { recursive: true });
fs.writeFileSync(path.join(userData, "User", "settings.json"), JSON.stringify({
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "window.restoreWindows": "none",
  "window.commandCenter": false, "git.enabled": false, "chat.disableAIFeatures": true, "workbench.secondarySideBar.defaultVisibility": "hidden",
  "cogic.experimental.renderer": "webgl", "cogic.experimental.semanticZoomPolicy": policy, ...(process.env.ADAPTIVE_PARAMS ? { "cogic.experimental.adaptiveParams": JSON.parse(process.env.ADAPTIVE_PARAMS) } : {}),
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let stage0 = null;
const results = { policy, depth: depthArg ?? "3", stages: [] };
let app;
try {
  app = await electron.launch({
    executablePath: VSCODE,
    args: [workspace, `--extensionDevelopmentPath=${REPO}`, `--user-data-dir=${userData}`, `--extensions-dir=${path.join(OUT, "extensions")}`, "--disable-workspace-trust", "--disable-extension=vscode.typescript-language-features", "--skip-welcome", "--skip-release-notes", "--disable-telemetry"],
    env: { ...process.env, VSCODE_SKIP_PRELAUNCH: "1" }, timeout: 60000,
  });
  const page = await app.firstWindow();
  await page.waitForSelector(".monaco-workbench", { timeout: 60000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 0, y: 0, width: 1900, height: 1000 }); });
  await sleep(3000);
  const quick = async (key, text, row) => {
    await page.keyboard.press(key);
    const input = page.locator(".quick-input-widget input.input"); await input.waitFor({ state: "visible", timeout: 15000 });
    await input.fill(text); await sleep(900);
    await page.locator(".quick-input-widget .quick-input-list-row", { hasText: row }).first().waitFor({ timeout: 15000 });
    await page.keyboard.press("Enter"); await sleep(1500);
  };
  await quick("Control+P", process.env.ROOT_FILE ?? "checkout.ts", process.env.ROOT_FILE ?? "checkout.ts");
  await page.keyboard.press("Control+B");
  await quick("Control+Shift+P", ">Cogic: Open Editor Panel", "Cogic: Open Editor Panel");
  let frame;
  for (let i = 0; i < 60 && !frame; i++) { for (const f of page.frames()) if (f.url().startsWith("vscode-webview://") && await f.locator('select[aria-label="Graph depth"]').count()) frame = f; if (!frame) await sleep(1000); }
  if (!frame) throw new Error("no Cogic webview");
  await frame.locator('select[aria-label="Graph depth"]').selectOption(depthArg ?? "3");
  await sleep(1500);
  const gen = frame.getByRole("button", { name: "Generate" });
  if (await gen.count()) await gen.first().click({ delay: 60 });
  const canvas = frame.locator('[data-renderer="webgl"] canvas').first();
  await canvas.waitFor({ timeout: 60000 });
  await sleep(6000);
  await canvas.click({ position: { x: 8, y: 8 }, delay: 60 });
  await sleep(500);
  await quick("Control+Shift+P", ">View: Toggle Maximize Editor Group", "Toggle Maximize Editor Group");
  await sleep(2500);
  await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2200);

  // ---- in-page measurement (screen px of the canvas) ----
  await frame.evaluate(() => {
    window.__measure = () => {
      const g = window.__cogicWebglDebug.geometry();
      const el = document.querySelector(".canvasFlow"); const p = el.getBoundingClientRect();
      const vis = (n) => n.alpha !== 0 && n.rect.x < p.right && n.rect.x + n.rect.w > p.left && n.rect.y < p.bottom && n.rect.y + n.rect.h > p.top;
      const codes = g.nodes.filter((n) => n.kind === "code" && n.alpha !== 0);
      const groups = g.nodes.filter((n) => n.kind === "file" && n.alpha !== 0);
      const folders = g.nodes.filter((n) => n.kind === "folder" && n.alpha !== 0);
      let overlaps = 0, minGap = Infinity;
      for (let i = 0; i < codes.length; i++) for (let j = i + 1; j < codes.length; j++) {
        const a = codes[i].rect, b = codes[j].rect;
        const gx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)), gy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
        const gap = Math.max(gx, gy);
        if (gap < -1.5) overlaps++; else minGap = Math.min(minGap, gap);
      }
      let groupOverlaps = 0;
      for (const set of [groups, folders]) for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) {
        const a = set[i].rect, b = set[j].rect;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        // nested groups (a folder inside a folder) overlap by design: count only pairs where neither contains the other
        const contains = (o, q) => q.x >= o.x - 1.5 && q.y >= o.y - 1.5 && q.x + q.w <= o.x + o.w + 1.5 && q.y + q.h <= o.y + o.h + 1.5;
        if (ox > 1.5 && oy > 1.5 && !contains(a, b) && !contains(b, a)) groupOverlaps++;
      }
      let outside = 0;
      for (const c of codes) {
        const cx = c.rect.x + c.rect.w / 2, cy = c.rect.y + c.rect.h / 2;
        const grp = groups.filter((q) => cx > q.rect.x && cx < q.rect.x + q.rect.w && cy > q.rect.y && cy < q.rect.y + q.rect.h).sort((a, b) => a.rect.w * a.rect.h - b.rect.w * b.rect.h)[0];
        if (!grp) continue;
        const o = Math.max(grp.rect.x - c.rect.x, c.rect.x + c.rect.w - (grp.rect.x + grp.rect.w), grp.rect.y - c.rect.y, c.rect.y + c.rect.h - (grp.rect.y + grp.rect.h));
        if (o > 1.5) outside++;
      }
      // a file group inside its folder
      for (const q of groups) {
        const cx = q.rect.x + q.rect.w / 2, cy = q.rect.y + q.rect.h / 2;
        const f = folders.filter((o) => cx > o.rect.x && cx < o.rect.x + o.rect.w && cy > o.rect.y && cy < o.rect.y + o.rect.h).sort((a, b) => a.rect.w * a.rect.h - b.rect.w * b.rect.h)[0];
        if (!f) continue;
        const o = Math.max(f.rect.x - q.rect.x, q.rect.x + q.rect.w - (f.rect.x + f.rect.w), f.rect.y - q.rect.y, q.rect.y + q.rect.h - (f.rect.y + f.rect.h));
        if (o > 1.5) outside++;
      }
      const byId = new Map(g.nodes.map((n) => [n.id, n]));
      const border = (pt, r) => { const dx = Math.max(r.x - pt.x, 0, pt.x - (r.x + r.w)), dy = Math.max(r.y - pt.y, 0, pt.y - (r.y + r.h)); if (dx || dy) return Math.hypot(dx, dy); return Math.min(pt.x - r.x, r.x + r.w - pt.x, pt.y - r.y, r.y + r.h - pt.y); };
      let maxGap = 0;
      for (const e of g.edges) { if (!e.points.length) continue; for (const [id, pt] of [[e.source, e.points[0]], [e.target, e.points[e.points.length - 1]]]) { const n = byId.get(id); if (!n || n.kind !== "code" || (n.children && n.children.length) || !vis(n)) continue; maxGap = Math.max(maxGap, border(pt, n.rect)); } }
      const z = g.viewport.zoom;
      return {
        t: Math.round(performance.now()), lod: el.dataset.semanticLod, zoom: +z.toFixed(4), vp: [Math.round(g.viewport.x * 10) / 10, Math.round(g.viewport.y * 10) / 10],
        cards: codes.length, overlaps, groupOverlaps, outsideGroup: outside, minGapWorld: Number.isFinite(minGap) ? +(minGap / z).toFixed(1) : null, maxEdgeGapPx: +maxGap.toFixed(1),
        rects: Object.fromEntries(codes.map((n) => [n.id, [n.rect.x, n.rect.y, n.rect.w, n.rect.h, n.title]])),
        groupRects: Object.fromEntries([...groups, ...folders].map((n) => [n.id, [n.rect.x, n.rect.y, n.rect.w, n.rect.h]])),
        canvas: [p.left, p.top, p.width, p.height],
      };
    };
    window.__burst = (ms) => new Promise((resolve) => {
      const out = []; const t0 = performance.now();
      const tick = () => { const m = window.__measure(); delete m.rects; delete m.groupRects; out.push(m); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
    });
  });
  const measure = () => frame.evaluate(() => window.__measure());
  let shotN = 0;
  const shot = async (label) => { const box = await canvas.boundingBox(); await page.screenshot({ path: path.join(OUT, "shots", `${String(shotN++).padStart(3, "0")}-${label}.png`), clip: { x: box.x, y: box.y, width: box.width, height: box.height } }); };
  const wheel = async (dy) => { const box = await canvas.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.wheel(0, dy); await sleep(1000); };

  // zoom in to a readable Symbol view
  const ZOOM_WANT = Number(process.env.ZOOM ?? 0.6);
  for (let i = 0; i < 40; i++) { const m = await measure(); if (m.lod === "symbol" && m.zoom >= ZOOM_WANT) break; await wheel(-40); }
  await sleep(1200);
  stage0 = { viewDetailButton: await frame.locator('button[data-view="detail"]').count(), viewButtons: await frame.locator(".viewOption").count() };
  const base = await measure();
  await shot("symbol-start");
  const stage = (name, extra) => { const s = { name, ...extra }; results.stages.push(s); console.log(JSON.stringify(s)); return s; };
  stage("view control", stage0);
  stage("start", { lod: base.lod, zoom: base.zoom, cards: base.cards, overlaps: base.overlaps, minGapWorld: base.minGapWorld, outsideGroup: base.outsideGroup, groupOverlaps: base.groupOverlaps, maxEdgeGapPx: base.maxEdgeGapPx });

  const kindOf = (id) => id.split(":")[0];
  const inView = (m, id) => { const r = m.rects[id]; const [cl, ct, cw, ch] = m.canvas; return r[0] > cl + 40 && r[1] > ct + 40 && r[0] + r[2] < cl + cw - 80 && r[1] + r[3] < ct + ch - 40; };
  const clickCard = async (m, id, ctrl) => {
    const r = m.rects[id]; const box = await canvas.boundingBox(); const [cl, ct] = m.canvas;
    const x = box.x + (r[0] - cl) + Math.min(r[2] - 6, Math.max(6, r[2] / 2)), y = box.y + (r[1] - ct) + Math.min(r[3] - 6, Math.max(6, 20));
    if (ctrl) await page.keyboard.down("Control");
    const burst = frame.evaluate(() => window.__burst(900));
    await page.mouse.click(x, y, { delay: 50 });
    if (ctrl) await page.keyboard.up("Control");
    const frames = await burst; await sleep(200);
    return frames;
  };
  const clearFocus = async () => { const btn = frame.getByRole("button", { name: "Clear", exact: true }); const burst = frame.evaluate(() => window.__burst(900)); if (await btn.count()) await btn.first().click({ delay: 50 }); else { const box = await canvas.boundingBox(); await page.mouse.click(box.x + 8, box.y + 8, { delay: 50 }); } const frames = await burst; await sleep(200); return frames; };
  const burstSummary = (frames) => ({ frames: frames.length, maxOverlaps: Math.max(0, ...frames.map((f) => f.overlaps)), maxGroupOverlaps: Math.max(0, ...frames.map((f) => f.groupOverlaps)), maxOutside: Math.max(0, ...frames.map((f) => f.outsideGroup)), maxEdgeGapPx: Math.max(0, ...frames.map((f) => f.maxEdgeGapPx)), zoomRange: [Math.min(...frames.map((f) => f.zoom)), Math.max(...frames.map((f) => f.zoom))] });
  const world = (m, r) => [(r[0] - m.canvas[0] - m.vp[0]) / m.zoom, (r[1] - m.canvas[1] - m.vp[1]) / m.zoom, r[2] / m.zoom, r[3] / m.zoom];
  const sameLayout = (a, b, tol = 0.6) => {
    let worst = 0, worstId = null, differing = 0;
    for (const key of ["rects", "groupRects"]) for (const id of Object.keys(a[key])) {
      const p = world(a, a[key][id]), q = b[key][id] && world(b, b[key][id]);
      if (!q) return { ok: false, worst: Infinity, missing: id };
      const d = Math.max(...p.map((v, i) => Math.abs(v - q[i])));
      if (d > tol) differing++;
      if (d > worst) { worst = d; worstId = id; }
    }
    return { ok: worst <= tol, worst: +worst.toFixed(2), ...(worst > tol ? { worstId, differing } : {}) };
  };
  const grew = (before, after, ids) => ids.map((id) => ({ id: before.rects[id][4], w0: Math.round(before.rects[id][2] / before.zoom), h0: Math.round(before.rects[id][3] / before.zoom), w1: Math.round(after.rects[id][2] / after.zoom), h1: Math.round(after.rects[id][3] / after.zoom) }));
  const finishStage = (name, before, after, frames, focused) => {
    const wb = (m, id) => world(m, m.rects[id]);
    const moved = Object.keys(before.rects).filter((id) => !focused.includes(id) && after.rects[id] && wb(before, id).some((v, i) => Math.abs(v - wb(after, id)[i]) > 0.6)).length;
    stage(name, { focused: focused.length, expanded: grew(before, after, focused), cardsMoved: moved, cardsTotal: Object.keys(before.rects).length, overlaps: after.overlaps, groupOverlaps: after.groupOverlaps, outsideGroup: after.outsideGroup, minGapWorld: after.minGapWorld, maxEdgeGapPx: after.maxEdgeGapPx, zoomBefore: before.zoom, zoomAfter: after.zoom, lod: after.lod, duringTransition: burstSummary(frames) });
  };

  // A node click also centres the camera on it at zoom 1.2 (existing behaviour in every policy); go back to the overview zoom after it.
  const settleZoom = async (target = ZOOM_WANT) => { for (let i = 0; i < 12; i++) { const m = await measure(); if (m.zoom <= target + 0.02) return m; await wheel(160); } return measure(); };
  const pick = (m, kinds, skip = []) => Object.keys(m.rects).filter((id) => kinds.includes(kindOf(id)) && !skip.includes(id) && inView(m, id));

  // 1. Single-Focus on a function
  const fns = pick(base, ["function"]);
  if (!fns.length) throw new Error("no function card in view");
  const f1 = fns[0];
  let frames = await clickCard(base, f1, false);
  let m1 = await measure(); await shot("single-focus-function");
  finishStage("single-focus function", base, m1, frames, [f1]);
  // 1b. release
  frames = await clearFocus();
  let mr = await settleZoom(); await shot("released");
  stage("release", { restored: sameLayout(base, mr), vpShift: [+(mr.vp[0] - base.vp[0]).toFixed(1), +(mr.vp[1] - base.vp[1]).toFixed(1)], zoom: mr.zoom, duringTransition: burstSummary(frames) });

  // 2. Single-Focus on an interface and a class (what the analysis gives)
  for (const kind of ["interface", "class"]) {
    const mm = await measure();
    const ids = pick(mm, [kind]);
    if (!ids.length) { stage(`single-focus ${kind}`, { skipped: "none in view" }); continue; }
    frames = await clickCard(mm, ids[0], false);
    const m = await measure(); await shot(`single-focus-${kind}`);
    finishStage(`single-focus ${kind}`, mm, m, frames, [ids[0]]);
    await clearFocus(); await settleZoom();
  }

  // 3. Multi-Focus: three functions (Ctrl+click), then release
  let cur = await measure();
  const chosen = [];
  for (let i = 0; i < 3; i++) {
    const cand = pick(cur, ["function"], chosen);
    if (!cand.length) break;
    chosen.push(cand[0]);
    frames = await clickCard(cur, cand[0], chosen.length > 1);
    cur = await settleZoom();
  }
  await shot("multi-focus-3");
  finishStage("multi-focus 3 functions", base, cur, frames, chosen);
  frames = await clearFocus(); mr = await settleZoom();
  stage("release after multi-focus", { restored: sameLayout(base, mr), zoom: mr.zoom, vpShift: [+(mr.vp[0] - base.vp[0]).toFixed(1), +(mr.vp[1] - base.vp[1]).toFixed(1)] });

  // 4. every card of the view (functions and interfaces; classes through their cards too), one after the other, re-reading the layout each time
  cur = await measure();
  const done = [];
  let worst = { overlaps: 0, groupOverlaps: 0, outsideGroup: 0, edge: 0, minGap: Infinity };
  for (let i = 0; i < 60; i++) {
    const cand = pick(cur, ["function", "interface", "class"], done);
    if (!cand.length) break;
    done.push(cand[0]);
    frames = await clickCard(cur, cand[0], done.length > 1);
    const during = await measure();
    cur = await settleZoom();
    const s = burstSummary(frames);
    cur.overlaps = Math.max(cur.overlaps, during.overlaps); cur.groupOverlaps = Math.max(cur.groupOverlaps, during.groupOverlaps); cur.outsideGroup = Math.max(cur.outsideGroup, during.outsideGroup);
    worst = { overlaps: Math.max(worst.overlaps, cur.overlaps, s.maxOverlaps), groupOverlaps: Math.max(worst.groupOverlaps, cur.groupOverlaps, s.maxGroupOverlaps), outsideGroup: Math.max(worst.outsideGroup, cur.outsideGroup, s.maxOutside), edge: Math.max(worst.edge, cur.maxEdgeGapPx, s.maxEdgeGapPx), minGap: Math.min(worst.minGap, cur.minGapWorld ?? Infinity) };
    if (i % 4 === 3) await shot(`multi-all-${done.length}`);
  }
  await shot("multi-focus-all-in-view");
  stage("multi-focus every card in view", { focused: done.length, worstDuringBuildUp: worst, overlapsNow: cur.overlaps, groupOverlapsNow: cur.groupOverlaps, outsideNow: cur.outsideGroup, minGapWorld: cur.minGapWorld, zoomBefore: base.zoom, zoomAfter: cur.zoom, vpShift: [+(cur.vp[0] - base.vp[0]).toFixed(1), +(cur.vp[1] - base.vp[1]).toFixed(1)] });
  await clearFocus(); mr = await settleZoom();
  stage("release after all", { restored: sameLayout(base, mr), zoom: mr.zoom, vpShift: [+(mr.vp[0] - base.vp[0]).toFixed(1), +(mr.vp[1] - base.vp[1]).toFixed(1)] });

  // 5. repeated add / release
  const resetView = async () => { await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2000); for (let i = 0; i < 40; i++) { const m = await measure(); if (m.lod === "symbol" && m.zoom >= ZOOM_WANT) return m; await wheel(-40); } return measure(); };
  const reps = [];
  for (let i = 0; i < 6; i++) {
    const m0 = await resetView();
    const cands = pick(m0, ["function"]);
    if (!cands.length) { reps.push({ i, skipped: "no function in view" }); continue; }
    const id = cands[i % cands.length];
    const fr = await clickCard(m0, id, false);
    const m1b = await measure();
    const fr2 = await clearFocus();
    const m2 = await settleZoom();
    const baseNow = m0;
    reps.push({ i, expandedPx: [Math.round(m1b.rects[id][2]), Math.round(m1b.rects[id][3])], overlaps: Math.max(m1b.overlaps, burstSummary(fr).maxOverlaps), restored: sameLayout(m0, m2).ok, worst: sameLayout(m0, m2).worst, zoomStable: Math.abs(m2.zoom - m0.zoom) < 0.03, edge: Math.max(burstSummary(fr).maxEdgeGapPx, burstSummary(fr2).maxEdgeGapPx) });
  }
  stage("repeat x6", { reps });

  // 6. every card of the graph: View pinned to Symbol (it stays Symbol at any zoom), Fit Graph after each click, all cards focused
  if (policy === "adaptive") {
    await frame.locator('button[data-view="symbol"]').click({ delay: 60 }); await sleep(1500);
    await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2500);
    const all0 = await measure();
    await shot("all-start");
    const ids = Object.keys(all0.rects).filter((id) => ["function", "interface", "class"].includes(kindOf(id)));
    const taken = [];
    let w6 = { overlaps: 0, groupOverlaps: 0, outsideGroup: 0, edge: 0, minGap: Infinity };
    for (let i = 0; i < ids.length; i++) {
      const mNow = await measure();
      const cand = ids.find((id) => !taken.includes(id) && mNow.rects[id] && mNow.rects[id][0] > mNow.canvas[0] && mNow.rects[id][1] > mNow.canvas[1] && mNow.rects[id][0] + mNow.rects[id][2] < mNow.canvas[0] + mNow.canvas[2]);
      if (!cand) break;
      taken.push(cand);
      const fr = await clickCard(mNow, cand, taken.length > 1);
      const during = await measure();
      await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2300);
      const after = await measure();
      const sm = burstSummary(fr);
      w6 = { overlaps: Math.max(w6.overlaps, during.overlaps, after.overlaps, sm.maxOverlaps), groupOverlaps: Math.max(w6.groupOverlaps, during.groupOverlaps, after.groupOverlaps, sm.maxGroupOverlaps), outsideGroup: Math.max(w6.outsideGroup, during.outsideGroup, after.outsideGroup, sm.maxOutside), edge: Math.max(w6.edge, sm.maxEdgeGapPx, after.maxEdgeGapPx), minGap: Math.min(w6.minGap, after.minGapWorld ?? Infinity) };
      if (taken.length % 5 === 0) await shot(`all-${taken.length}`);
    }
    const allNow = await measure();
    await shot("all-focused");
    const bigger = Object.keys(all0.rects).filter((id) => allNow.rects[id] && allNow.rects[id][2] / allNow.zoom > all0.rects[id][2] / all0.zoom * 1.05).length;
    stage("every card of the graph focused (Symbol pinned, Fit after each)", { cards: ids.length, focused: taken.length, expandedCards: bigger, worst: w6, overlapsNow: allNow.overlaps, groupOverlapsNow: allNow.groupOverlaps, outsideNow: allNow.outsideGroup, minGapWorld: allNow.minGapWorld, maxEdgeGapPxNow: allNow.maxEdgeGapPx, lod: allNow.lod, worldBounds: { before: Math.round(Math.max(...Object.values(all0.groupRects).map((r) => (r[0] + r[2]) / all0.zoom)) - Math.min(...Object.values(all0.groupRects).map((r) => r[0] / all0.zoom))), after: Math.round(Math.max(...Object.values(allNow.groupRects).map((r) => (r[0] + r[2]) / allNow.zoom)) - Math.min(...Object.values(allNow.groupRects).map((r) => r[0] / allNow.zoom))) } });
    await clearFocus(); await frame.locator('button[title="Fit Graph"]').click({ delay: 60 }); await sleep(2500);
    const rel = await measure();
    stage("release after every card", { restored: sameLayout(all0, rel), lodOk: rel.lod === "symbol", zoom: rel.zoom });
  }
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 1));
  console.log("done");
} catch (e) {
  console.error("FAILED", e?.message ?? e);
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 1));
  process.exitCode = 1;
} finally {
  await app?.close().catch(() => {});
}
