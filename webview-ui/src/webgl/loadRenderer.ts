// P16-D: the WebGL renderer (PixiJS and the scene code) is a separate chunk. React Flow sessions never fetch
// it; a WebGL session starts the fetch as soon as the renderer setting arrives, so it overlaps the analysis.
// One promise is shared by every caller. A failed load clears it so a later switch can retry.
import { injectFault } from "./fault";

export type WebglModule = typeof import("./webglChunk");

declare global {
  interface Window {
    /** P16-D diagnostics: WebGL chunk request and evaluation times (see webglChunkTiming). */
    __cogicWebglChunk?: typeof webglChunkTiming;
  }
}

let pending: Promise<WebglModule> | null = null;
let loaded: WebglModule | null = null;

/** Diagnostics for the measurement harness: when the chunk was requested and how long it took to evaluate. */
export const webglChunkTiming: { requestedAt: number | null; loadedAt: number | null; loadMs: number | null } = {
  requestedAt: null,
  loadedAt: null,
  loadMs: null,
};

export function loadedWebglRenderer(): WebglModule | null {
  return loaded;
}

export function loadWebglRenderer(): Promise<WebglModule> {
  if (!pending) {
    const t0 = performance.now();
    webglChunkTiming.requestedAt = t0;
    window.__cogicWebglChunk = webglChunkTiming;
    pending = (async () => {
      injectFault("chunk");
      return import("./webglChunk");
    })().then(
      (mod) => {
        loaded = mod;
        webglChunkTiming.loadedAt = performance.now();
        webglChunkTiming.loadMs = webglChunkTiming.loadedAt - t0;
        return mod;
      },
      (error: unknown) => {
        pending = null;
        throw error;
      },
    );
  }
  return pending;
}
