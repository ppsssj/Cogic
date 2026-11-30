// P16-D: one Pixi renderer created ahead of the graph. Creating the WebGL context and Pixi systems, and
// compiling the programs of the first frame (batcher, tiling background, edge mesh), took about half a second
// on the 8 GB / GT 710 host, all of it after the graph arrived. A WebGL session now does this while the
// analysis runs. There is never more than one warm renderer; the scene adopts it (so no context is created
// twice) and it is destroyed if the session switches back to React Flow before a scene takes it.
import {
  autoDetectRenderer,
  Container,
  Graphics,
  RendererType,
  Sprite,
  Texture,
  TilingSprite,
  type Renderer,
} from "pixi.js";
import { EdgeMeshes, tessellateEdge } from "./edgeMeshes";
import { injectFault } from "./fault";

declare global {
  interface Window {
    /** P16-D diagnostics: warm renderer creation, program compile time and whether a scene adopted it. */
    __cogicWarmRenderer?: typeof warmRendererTiming;
    /** P16-E diagnostics: Pixi renderers (WebGL contexts) created and destroyed in this webview. */
    __cogicWebglLedger?: typeof rendererLedger;
  }
}

export type RendererSize = { width: number; height: number; resolution: number };

function options(size: RendererSize) {
  return {
    preference: "webgl" as const,
    width: Math.max(1, size.width),
    height: Math.max(1, size.height),
    resolution: size.resolution,
    autoDensity: true,
    antialias: true,
    backgroundAlpha: 0,
    powerPreference: "high-performance" as const,
    preserveDrawingBuffer: true, // screenshots of the webview must see the last frame
  };
}

/** Every renderer this module hands out or creates is counted here; created - destroyed is what is alive. */
export const rendererLedger = { created: 0, destroyed: 0, warmCreated: 0, warmDiscarded: 0, adopted: 0, failures: [] as string[] };
window.__cogicWebglLedger = rendererLedger;

async function createRenderer(size: RendererSize) {
  injectFault("create"); // every renderer creation (warm and cold) fails
  const renderer = await autoDetectRenderer(options(size));
  rendererLedger.created++;
  return renderer;
}

/** Destroys a renderer once (its canvas, context and GPU resources); later calls do nothing. */
export function destroyRenderer(renderer: Renderer) {
  const r = renderer as Renderer & { __cogicDestroyed?: boolean };
  if (r.__cogicDestroyed) return;
  r.__cogicDestroyed = true;
  rendererLedger.destroyed++;
  try {
    renderer.destroy({ removeView: true });
  } catch (error) {
    rendererLedger.failures.push(`destroy: ${String(error)}`);
  }
}

function note(stage: string, error: unknown) {
  rendererLedger.failures.push(`${stage}: ${String(error)}`);
}

let liveScenes = 0;
type WarmEntry = { promise: Promise<Renderer>; resolution: number };
let warm: WarmEntry | null = null;

/** Diagnostics for the measurement harness. */
export const warmRendererTiming: { startedAt: number | null; createMs: number | null; compileMs: number | null; adopted: boolean | null } = {
  startedAt: null,
  createMs: null,
  compileMs: null,
  adopted: null,
};

function isUsable(renderer: Renderer) {
  if (renderer.type !== RendererType.WEBGL) return false;
  const gl = (renderer as unknown as { gl?: WebGLRenderingContext }).gl;
  return !!gl && !gl.isContextLost();
}

/** Draws one throwaway item of each kind the first graph frame draws, so their programs are linked now. */
function compilePrograms(renderer: Renderer) {
  injectFault("compile");
  const root = new Container();
  const sprite = new Sprite(Texture.WHITE);
  const shape = new Graphics().rect(0, 0, 1, 1).fill(0xffffff);
  const dots = new TilingSprite({ texture: Texture.WHITE, width: 1, height: 1 });
  const edgeLayer = new Container();
  const edges = new EdgeMeshes(edgeLayer);
  const path = tessellateEdge([{ c: "M", p: [0, 0] }, { c: "L", p: [1, 1] }]).part;
  edges.update([{ z: 0, path, width: 1, color: 0xffffff, alpha: 1, dash: null, animated: false, markerColor: 0, markerAlpha: 0 }]);
  edges.render({ x0: -1, y0: -1, x1: 2, y1: 2 }, 1, true, 0);
  root.addChild(dots, sprite, shape, edgeLayer);
  root.alpha = 0;
  try {
    renderer.render(root);
  } finally {
    edges.destroy();
    root.destroy({ children: true });
  }
}

export function prewarmRenderer() {
  // A live scene already owns a context; the setting is posted again on reloads and configuration changes.
  if (warm || liveScenes > 0 || document.documentElement.dataset.cogicEdgeMode === "graphics") return;
  const resolution = window.devicePixelRatio || 1;
  const t0 = performance.now();
  warmRendererTiming.startedAt = t0;
  window.__cogicWarmRenderer = warmRendererTiming;
  warmRendererTiming.adopted = false;
  const entry: WarmEntry = {
    resolution,
    promise: (async () => {
      injectFault("warm-create");
      const renderer = await createRenderer({ width: 1, height: 1, resolution });
      rendererLedger.warmCreated++;
      const t1 = performance.now();
      warmRendererTiming.createMs = t1 - t0;
      try {
        if (!isUsable(renderer)) throw new Error("WebGL is unavailable");
        compilePrograms(renderer);
      } catch (error) {
        // The context and whatever the compile pass allocated go with the renderer.
        destroyRenderer(renderer);
        throw error;
      }
      warmRendererTiming.compileMs = performance.now() - t1;
      return renderer;
    })(),
  };
  warm = entry;
  entry.promise.catch((error: unknown) => {
    note("prewarm", error);
    if (warm === entry) warm = null;
  });
}

/** Releases the warm renderer that no scene took (the session switched back to React Flow). */
export function releaseWarmRenderer() {
  const entry = warm;
  warm = null;
  entry?.promise.then(discard, () => undefined);
}

function discard(renderer: Renderer) {
  rendererLedger.warmDiscarded++;
  destroyRenderer(renderer);
}

/** The warm renderer, sized for the scene (call release() when the scene is destroyed), or a new one when none is warm (or it is no longer usable). */
export async function acquireRenderer(size: RendererSize): Promise<{ renderer: Renderer; warm: boolean; release: () => void }> {
  liveScenes++;
  let released = false;
  const release = () => {
    if (!released) liveScenes--;
    released = true;
  };
  try {
    const result = await acquire(size);
    return { ...result, release };
  } catch (error) {
    release();
    throw error;
  }
}

async function acquire(size: RendererSize): Promise<{ renderer: Renderer; warm: boolean }> {
  const entry = warm;
  warm = null;
  if (entry && entry.resolution === size.resolution) {
    let renderer: Renderer | null = null;
    try {
      renderer = await entry.promise;
      if (!isUsable(renderer)) throw new Error("warm renderer lost its context");
      injectFault("resize");
      renderer.resize(Math.max(1, size.width), Math.max(1, size.height));
      warmRendererTiming.adopted = true;
      rendererLedger.adopted++;
      return { renderer, warm: true };
    } catch (error) {
      // Unusable, failed to resize, or failed to warm: release it and start a renderer the normal way.
      if (renderer) discard(renderer);
      note("adopt", error);
    }
  } else if (entry) {
    entry.promise.then(discard, () => undefined);
  }
  return { renderer: await createRenderer(size), warm: false };
}
