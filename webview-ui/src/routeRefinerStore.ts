/**
 * P18-C3A: the displayed state's route refiner (src/shared/routeRefiner.ts), shared by the WebGL scene and the React
 * Flow edges (and so the SVG export). One canvas per webview, so one active refiner. Deferred refinements run in short
 * idle slices; each slice that changed something notifies the renderers to redraw.
 */
import type { RouteRefiner } from "../../src/shared/routeRefiner";

let active: RouteRefiner | null = null;
let version = 0;
let draining = 0;
const subs = new Set<() => void>();

export const getRouteRefiner = () => active;
export const routeRefinerVersion = () => version;
export function subscribeRouteRefiner(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
function notify() { version++; for (const f of [...subs]) f(); }

export function setRouteRefiner(r: RouteRefiner | null) {
  if (r === active) return;
  active = r;
  if (r) r.onProgress = notify;
  notify();
}

/** Refine queued edges in 8 ms slices between frames until none is left. */
export function scheduleRouteDrain() {
  if (draining || !active?.pending) return;
  draining = window.setTimeout(function slice() {
    draining = 0;
    const r = active;
    if (!r) return;
    if (r.drain(8)) notify();
    if (r.pending) draining = window.setTimeout(slice, 16);
  }, 16);
}
