// P18-F hit index: per config, repeated level changes (A <-> B); right after each transition ends, synchronous
// pointermove dispatches every 4 ms until the index is in sync (the window where P18-E forced a full sync), then:
// full update time (sum of slices), largest slice, pointermove max / p99, and whether a hovered edge was ever stale.
export default async ({ f, sleep }) => {
  const exp = (fn, a) => f.evaluate(fn, a);
  const FL = { B0: {}, C1: { C1: true }, C2: { C2: true }, D1: { D1: true }, C1C2: { C1: true, C2: true }, C1C2D1: { C1: true, C2: true, D1: true }, S5: { A1: true, E1: true, C1: true, C2: true }, FINAL: { A1: true, E1: true, C1: true, C2: true, C3: true } };
  const [la, lb] = (process.env.LEVELS ?? "file,folder").split(",");
  const out = {};
  const q = (v, p) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
  for (let cyc = 0; cyc < Number(process.env.CYCLES ?? 2); cyc++) for (const c of (process.env.CONFIGS ?? "B0,C1,C2,C1C2").split(",")) {
    await exp((fl) => { window.__cogicPerf = fl; }, FL[c]);
    const rows = [];
    for (let k = 0; k < 6; k++) {
      const lvl = k % 2 ? la : lb;
      const r = await exp(async (lvl) => {
        const st = window.__cogicWebglStats.edgeHit; const s0 = { syncs: st.syncs, total: st.totalSyncMs }; st.maxSliceMs = 0;
        const started = performance.now();
        document.querySelector(`.viewOption[data-view="${lvl}"]`).click();
        const c = document.querySelector("canvas"); const r = c.getBoundingClientRect();
        // wait for the transition to end
        for (let i = 0; i < 400 && (window.__cogicWebglStats.transitions.active || !window.__cogicWebglDebug.routeModes().hitDirty); i++) { await new Promise((res) => setTimeout(res, 5)); if (!window.__cogicWebglStats.transitions.active && i > 40) break; }
        const times = []; let n = 0; let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
        const t0 = performance.now();
        while (performance.now() - t0 < 1500) {
          const x = r.left + rnd() * r.width, y = r.top + rnd() * r.height;
          const a = performance.now(); c.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true, pointerId: 1 })); times.push(performance.now() - a); n++;
          await new Promise((res) => setTimeout(res, 4));
          if (!window.__cogicWebglDebug.routeModes().hitDirty && performance.now() - t0 > 400) break;
        }
        c.dispatchEvent(new PointerEvent("pointerleave", { bubbles: true, pointerId: 1 }));
        for (let i = 0; i < 200 && window.__cogicWebglDebug.routeModes().hitDirty; i++) await new Promise((res) => setTimeout(res, 10));
        const m = window.__cogicWebglDebug.routeModes();
        return { times, elapsedMs: performance.now() - started, complete: !m.hitDirty && !m.transition, totalSyncMs: st.totalSyncMs - s0.total, lastSyncMs: st.lastSyncMs, slices: st.lastSlices, maxSlice: st.maxSliceMs, synced: st.syncs - s0.syncs, hitStale: m.hitStale, edges: st.edges, segments: st.segments };
      }, lvl);
      await sleep(600);
      rows.push(r);
    }
    const t = rows.flatMap((r) => r.times);
    (out[c] ??= []).push({ pointermove: { n: t.length, p50: q(t, 0.5), p95: q(t, 0.95), p99: q(t, 0.99), max: q(t, 1) }, sync: rows.map((r) => r.lastSyncMs !== undefined ? +r.lastSyncMs.toFixed(1) : null), totalSyncMs: rows.map((r) => +r.totalSyncMs.toFixed(2)), elapsedMs: rows.map((r) => +r.elapsedMs.toFixed(1)), complete: rows.map((r) => r.complete), slicesMax: Math.max(...rows.map((r) => r.maxSlice ?? 0)).toFixed(1), synced: rows.map((r) => r.synced), staleAfter: rows.map((r) => r.hitStale), edges: rows.map((r) => r.edges), segments: rows.map((r) => r.segments) });
  }
  await exp(() => { window.__cogicPerf = undefined; });
  return out;
};
