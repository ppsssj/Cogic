export const MON = () => {
  window.__mon = null;
  const m = (window.__mon = { frames: 0, stableBad: 0, transBad: 0, worst: null, first: null, sizeStale: 0, samples: [] });
  const T = 2.5;
  const tick = () => {
    const dbg = window.__cogicWebglDebug;
    if (dbg?.bodies) {
      const bodies = dbg.bodies(); const by = new Map(bodies.map((b) => [b.id, b]));
      const trans = window.__cogicWebglStats?.transitions?.active ?? null;
      m.frames++;
      let bad = 0, maxOver = 0, which = null, stale = 0;
      for (const b of bodies) {
        if (b.kind !== "code") {
          if (!b.bodySize || Math.abs(b.bodySize.w - b.vnode.w) > 0.5 || Math.abs(b.bodySize.h - b.vnode.h) > 0.5) stale++;
        }
        const par = b.parent && by.get(b.parent);
        if (par?.painted) {
          const c = b.kind === "code" ? { x: b.container.x, y: b.container.y, w: b.vnode.w, h: b.vnode.h } : b.painted; if (!c) continue;
          const P = par.painted, e = 1.5 + T;
          const over = Math.max(P.x - c.x, P.y - c.y, c.x + c.w - (P.x + P.w), c.y + c.h - (P.y + P.h));
          if (over > e) { bad++; if (trans != null && m.samples.length < 30) m.samples.push({ child: b.id.split('/').pop(), parent: b.parent.split('/').pop(), over: Math.round(over), zoom: +window.__cogicWebglDebug.geometry().viewport.zoom.toFixed(3), alphaChild: +b.alpha.container.toFixed(2), alphaParent: +par.alpha.container.toFixed(2), vAlpha: +b.alpha.vnode.toFixed(2), trans }); if (over > maxOver) { maxOver = over; which = { child: b.id.split("/").pop(), parent: b.parent.split("/").pop(), over: Math.round(over), trans }; } }
        }
      }
      // settled = no transition active
      if (trans == null) { if (bad || stale) { m.stableBad++; m.first ??= { frame: m.frames, bad, stale, which }; } m.sizeStale += stale; }
      else if (bad) m.transBad++;
      if (which && (!m.worst || maxOver > m.worst.over)) m.worst = { ...which, over: Math.round(maxOver) };
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
