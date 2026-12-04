// P18-F B0/B*: the webgl-compare check-16 procedure in the review profile. Every group opened through the keyboard
// controls (G2_EXPAND_ALL), Symbol level, then: plain pan/zoom, 5 x File <-> Symbol level changes, 6 group toggles.
// Per rAF frame: gap, the scene's transition rebuild delta, transition frames, edge/label build, heap. Plus the
// rebuild breakdown delta and long tasks. REPEAT runs the level-change sample several times.
export default async ({ page, f, ctx, frameOffset, sleep }) => {
  const exp = (fn, a) => f.evaluate(fn, a);
  const idle = async () => { for (let i = 0; i < 80; i++) { const a = await exp(() => window.__cogicWebglStats?.transitions.active ?? null); if (!a) break; await sleep(100); } await sleep(400); };
  const controls = async () => { await f.locator(".cgWebglKeyboard button").first().focus(); await sleep(150); const c = await exp(() => [...document.querySelectorAll(".cgWebglKeyboard button")].map((b) => ({ value: b.value, expanded: b.getAttribute("aria-expanded") }))); await exp(() => document.activeElement?.blur?.()); return c; };
  const press = async (value) => { const t = f.locator(`.cgWebglKeyboard button[value=${JSON.stringify(value)}]`); if (!(await t.count())) await f.locator(".cgWebglKeyboard button").first().focus(); await t.focus(); await page.keyboard.press("Enter"); await exp(() => document.activeElement?.blur?.()); };
  const choose = async (v) => { await f.locator(`.viewOption[data-view="${v}"]`).click(); await sleep(150); await idle(); };
  await choose("symbol");
  if (process.env.EXPAND_ALL !== "0") {
    for (let pass = 0; pass < 12; pass++) {
      const closed = (await controls()).filter((x) => x.value.startsWith("group:") && x.expanded === "false");
      if (!closed.length) break;
      for (const g of closed.slice(0, 40)) await press(g.value);
      await idle();
    }
  }
  // as check 16: Escape clears the Edge Focus the group presses set (and the selection)
  await page.keyboard.press("Escape"); await sleep(300); await page.keyboard.press("Escape"); await idle();
  await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1500); await idle();
  const state = await exp(() => { const s = window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot(); const D = window.__cogicWebglDebug; return { focus: s.edgeFocus?.focus ?? null, nodes: D.geometry().nodes.length, edges: D.routes().length, labels: D.labels().length, zoom: D.geometry().viewport.zoom, level: s.semanticZoom?.effective ?? null, routing: s.routing?.mode ?? null }; });
  const stats = () => exp(() => { const w = window.__cogicWebglStats; return JSON.parse(JSON.stringify({ tr: w.transitions, edgeWork: w.edgeWork, hit: w.edgeHit, label: w.labelPlacement ?? null })); });
  const frames = async (act) => {
    await exp(() => {
      const rec = { gaps: [], long: [], per: [], last: 0, on: true, t0: performance.now() }; window.__p18frec = rec;
      const snap = () => { const w = window.__cogicWebglStats; return { rb: w.transitions.rebuildMs, tf: w.transitions.frames, a: w.transitions.active }; };
      let prev = snap(), heap = performance.memory?.usedJSHeapSize ?? 0;
      const tick = (t) => { if (!rec.on) return; const now = snap(); const h = performance.memory?.usedJSHeapSize ?? 0; if (rec.last) rec.per.push({ gap: t - rec.last, rebuild: now.rb - prev.rb, tf: now.tf - prev.tf, active: now.a, gc: heap - h > 4 * 1048576 }); prev = now; heap = h; rec.last = t; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      try { rec.obs = new PerformanceObserver((l) => l.getEntries().forEach((e) => rec.long.push(+e.duration.toFixed(1)))); rec.obs.observe({ type: "longtask" }); } catch {}
    });
    const s0 = await stats();
    await act();
    const r = await exp(() => { const rec = window.__p18frec; rec.on = false; rec.obs?.disconnect(); return { per: rec.per, long: rec.long }; });
    const s1 = await stats();
    const q = (v, p) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2); };
    const gaps = r.per.map((x) => x.gap);
    const rb = r.per.filter((x) => x.tf > 0).map((x) => x.rebuild / x.tf);
    const bd = Object.fromEntries(Object.keys(s1.tr.breakdown).map((k) => [k, +((s1.tr.breakdown[k] ?? 0) - (s0.tr.breakdown[k] ?? 0)).toFixed(2)]));
    return { frames: gaps.length, gap: { p50: q(gaps, 0.5), p95: q(gaps, 0.95), p99: q(gaps, 0.99), max: q(gaps, 1) }, over33: gaps.filter((g) => g > 33.3).length, rebuildPerTrFrame: { n: rb.length, p50: q(rb, 0.5), p95: q(rb, 0.95), p99: q(rb, 0.99), max: q(rb, 1) }, longTasks: r.long, gcFrames: r.per.filter((x) => x.gc).length, breakdown: bd, trFrames: s1.tr.frames - s0.tr.frames, rebuildMs: +(s1.tr.rebuildMs - s0.tr.rebuildMs).toFixed(1), refine: { n: s1.tr.refines - s0.tr.refines, ms: +(s1.tr.refineMs - s0.tr.refineMs).toFixed(1), max: +s1.tr.refineMaxMs.toFixed(1) }, hit: s1.hit };
  };
  const out = { state, configs: {} };
  const box = await exp(() => document.querySelector("canvas").getBoundingClientRect().toJSON()); const o = await frameOffset(ctx);
  const FL = { B0: {}, A1: { A1: true }, B1: { B1: true }, A1B1: { A1: true, B1: true }, C1: { C1: true }, C2: { C2: true }, D1: { D1: true }, C1C2: { C1: true, C2: true }, C1D1: { C1: true, D1: true }, ALL: { A1: true, B1: true, C1: true, C2: true, D1: true }, A2: { A2: true }, A2V: { A2: true, A2V: true }, E1: { E1: true }, A1E1: { A1: true, E1: true }, A1A2: { A1: true, A2: true }, A2E1: { A2: true, E1: true }, A1A2E1: { A1: true, A2: true, E1: true }, A1A2B1E1: { A1: true, A2: true, B1: true, E1: true }, FINAL: { A1: true, E1: true, C1: true, C2: true, C3: true }, A1E1C: { A1: true, E1: true, C1: true, C2: true } };
  const configs = (process.env.CONFIGS ?? "B0").split(",");
  // warm-up (cold run reported separately)
  out.cold = await frames(async () => { for (let i = 0; i < 5; i++) { await choose("file"); await choose("symbol"); } });
  for (let cyc = 0; cyc < Number(process.env.CYCLES ?? 2); cyc++) {
    for (const c of configs) {
      await exp((fl) => { window.__cogicPerf = fl; }, FL[c]);
      const lv = await frames(async () => { for (let i = 0; i < 5; i++) { await choose("file"); await choose("symbol"); } });
      // T3: at rest every route is exact again (no motion strip left), after the transitions settle
      await sleep(1500);
      for (let w = 0; w < 30; w++) { const m = await exp(() => window.__cogicWebglDebug.routeModes?.() ?? null); if (!m || !m.motion) break; await sleep(300); } lv.rest = await exp(() => window.__cogicWebglDebug.routeModes?.() ?? null);
      lv.a2 = await exp(() => ({ translated: window.__cogicWebglStats.edgeWork.a2Translated ?? 0, maxDiff: window.__cogicWebglStats.edgeWork.a2MaxDiff ?? null }));
      (out.configs[c] ??= []).push(lv);
    }
  }
  await exp(() => { window.__cogicPerf = undefined; });
  return out;
};
