// S4 only. Independent dense curve-distance check of actual pointer locations after level changes.
// A query returning no edge is counted as unavailable, not treated as a successful hit.
export default async ({ f, sleep }) => {
  await f.evaluate(() => { window.__cogicPerf = { C1: true, C2: true }; });
  const rows = [];
  for (const level of ['file', 'symbol', 'file', 'symbol']) {
    const row = await f.evaluate(async (level) => {
      const D = window.__cogicWebglDebug, canvas = document.querySelector('canvas'), cr = canvas.getBoundingClientRect();
      const paths = () => D.routes().filter((r) => r.cmds?.length).map((r) => {
        let x = 0, y = 0; const pts = [];
        for (const {c,p} of r.cmds) {
          if (c === 'M' || c === 'L') { x = p[0]; y = p[1]; pts.push([x,y]); continue; }
          const sx = x, sy = y;
          for (let i = 1; i <= 128; i++) {
            const t = i / 128, u = 1-t;
            if (c === 'Q') pts.push([u*u*sx+2*u*t*p[0]+t*t*p[2], u*u*sy+2*u*t*p[1]+t*t*p[3]]);
            else pts.push([u*u*u*sx+3*u*u*t*p[0]+3*u*t*t*p[2]+t*t*t*p[4], u*u*u*sy+3*u*u*t*p[1]+3*u*t*t*p[3]+t*t*t*p[5]]);
          }
          x = p[p.length-2]; y = p[p.length-1];
        }
        return { id:r.id, pts };
      });
      const dist = (x,y,pts) => {
        let best = Infinity;
        for (let i=1;i<pts.length;i++) { const [ax,ay]=pts[i-1], [bx,by]=pts[i], dx=bx-ax, dy=by-ay, d=dx*dx+dy*dy, t=d?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/d)):0; best=Math.min(best,Math.hypot(ax+t*dx-x,ay+t*dy-y)); }
        return best;
      };
      document.querySelector(`.viewOption[data-view="${level}"]`).click();
      for (let i=0;i<400;i++) { await new Promise(r=>setTimeout(r,5)); if (!window.__cogicWebglStats.transitions.active && i>10) break; }
      const started=performance.now(), observations=[], samples=[];
      // Rebuild oracle on each sampling pass, so an independently measured current route is used.
      for (let pass=0;pass<12;pass++) {
        const mode=D.routeModes(), vp=D.geometry().viewport, routes=paths();
        let tested=0, hits=0, unavailable=0, wrong=0;
        for (const route of routes) {
          if (tested>=12) break;
          if (route.pts.length<2) continue;
          const pt=route.pts[Math.floor(route.pts.length/2)], sx=pt[0]*vp.zoom+vp.x+cr.left, sy=pt[1]*vp.zoom+vp.y+cr.top;
          if (sx<cr.left || sx>cr.right || sy<cr.top || sy>cr.bottom || document.elementFromPoint(sx,sy)!==canvas) continue;
          const h=D.hitAt(sx,sy); if (h.type !== 'edge' && h.type !== 'pane') continue;
          canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:sx,clientY:sy,bubbles:true,pointerId:1}));
          tested++;
          if (h.type!=='edge') { unavailable++; continue; }
          hits++; const chosen=routes.find((r)=>r.id===h.id);
          if (!chosen || dist(pt[0],pt[1],chosen.pts)*vp.zoom>6.1) wrong++;
        }
        samples.push({ms:performance.now()-started, mode,tested,hits,unavailable,wrong});
        if (!mode.hitDirty && !mode.transition && pass>=2) break;
        await new Promise(r=>setTimeout(r,8));
      }
      canvas.dispatchEvent(new PointerEvent('pointerleave',{bubbles:true,pointerId:1}));
      observations.push({level,samples}); return observations[0];
    },level);
    rows.push(row); await sleep(500);
  }
  await f.evaluate(() => { window.__cogicPerf = undefined; });
  return { rows, note:'Timing is perturbed by brute-force diagnostic queries; unavailability is not a time measurement. Click/Inspector and other revision scenarios are not covered.' };
};
