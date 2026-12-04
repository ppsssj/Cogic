// P18-E perf (EXPERIMENT-PROTOCOL §2/§3): pointermove sweep (synchronous dispatch cost per event), pan / zoom frame
// gaps and long tasks, heap, and the edge hit stats when the build has them. Same probe for B0 and P18-E.
export default async ({ page, f, ctx, frameOffset, sleep }) => {
  const q = (v, p) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(4); };
  const stat = (v) => ({ n: v.length, p50: q(v, 0.5), p95: q(v, 0.95), p99: q(v, 0.99), max: v.length ? +Math.max(...v).toFixed(4) : null });
  const sweep = await f.evaluate(() => {
    const c = document.querySelector("canvas"); const r = c.getBoundingClientRect();
    const times = []; let rnd = 12345; const rand = () => ((rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    // warm-up
    for (let i = 0; i < 40; i++) c.dispatchEvent(new PointerEvent("pointermove", { clientX: r.left + rand() * r.width, clientY: r.top + rand() * r.height, bubbles: true, pointerId: 1 }));
    for (let i = 0; i < 400; i++) {
      const x = r.left + rand() * r.width, y = r.top + rand() * r.height;
      const t = performance.now();
      c.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true, pointerId: 1 }));
      times.push(performance.now() - t);
    }
    c.dispatchEvent(new PointerEvent("pointerleave", { bubbles: true, pointerId: 1 }));
    return times;
  });
  // pan / zoom: rAF gaps and long tasks while the harness drags and wheels
  await f.evaluate(() => { const w = window; w.__p18ePerf = { gaps: [], long: [], last: performance.now(), on: true }; try { const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__p18ePerf.long.push(Math.round(e.duration)); }); po.observe({ type: "longtask" }); w.__p18ePerf.po = po; } catch {} const tick = () => { if (!w.__p18ePerf.on) return; const n = performance.now(); w.__p18ePerf.gaps.push(n - w.__p18ePerf.last); w.__p18ePerf.last = n; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const c = await f.evaluate(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const o = await frameOffset(ctx);
  await page.mouse.move(c.x + o.dx, c.y + o.dy);
  for (let k = 0; k < 3; k++) { await page.mouse.down(); await page.mouse.move(c.x + o.dx + 260, c.y + o.dy + 120, { steps: 20 }); await page.mouse.move(c.x + o.dx, c.y + o.dy, { steps: 20 }); await page.mouse.up(); }
  for (const dy of [-240, -240, -240, 240, 240, 240, -240, 240]) { await page.mouse.wheel(0, dy); await sleep(120); }
  await sleep(600);
  const pan = await f.evaluate(() => { const p = window.__p18ePerf; p.on = false; p.po?.disconnect(); return { gaps: p.gaps.slice(2), long: p.long }; });
  const extra = await f.evaluate(() => ({ heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, edgeHit: window.__cogicWebglStats?.edgeHit ?? null, zoom: window.__cogicWebglDebug?.geometry?.().viewport.zoom ?? null, edges: window.__cogicWebglDebug?.routes?.().length ?? null }));
  return { pointermove: stat(sweep), frameGap: stat(pan.gaps), longTasks: pan.long, ...extra };
};
