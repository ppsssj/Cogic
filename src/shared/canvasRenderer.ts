/**
 * P17-C: the canvas renderer from the hidden setting cogic.experimental.renderer. WebGL (PixiJS) is the primary
 * renderer: it is used unless the setting explicitly says "reactflow" (kept as the legacy renderer). React Flow is
 * also the fallback when WebGL cannot start or its context is lost (CanvasPane), independent of this setting.
 */
export type CanvasRendererChoice = "reactflow" | "webgl";

export const DEFAULT_CANVAS_RENDERER: CanvasRendererChoice = "webgl";

export function parseCanvasRenderer(value: unknown): CanvasRendererChoice {
  return value === "reactflow" ? "reactflow" : DEFAULT_CANVAS_RENDERER;
}
