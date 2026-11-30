// P16-E test hook: controlled WebGL failures for the guarded harness. The extension writes this meta only
// when its host process has COGIC_WEBGL_FAULT set (like COGIC_PIPELINE_PROFILE); there is no setting or UI.
// Points: chunk, warm-create, compile, resize, create, scene; eval-probe (records whether eval is blocked).
const faults = new Set(
  (document.querySelector('meta[name="cogic-webgl-fault"]')?.getAttribute("content") ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean),
);

export type FaultPoint = "chunk" | "warm-create" | "compile" | "resize" | "create" | "scene";

export function injectFault(point: FaultPoint) {
  if (faults.has(point)) throw new Error(`injected WebGL fault: ${point}`);
}

declare global {
  interface Window {
    /** P16-E: result of the eval probe (COGIC_WEBGL_FAULT=eval-probe), run from page script, not DevTools. */
    __cogicEvalProbe?: { eval: string; function: string };
  }
}

// DevTools evaluation is exempt from the page's eval policy, so the harness cannot test it directly.
if (faults.has("eval-probe")) {
  const probe = { eval: "ran", function: "ran" };
  try {
    (0, eval)("1");
  } catch (error) {
    probe.eval = `blocked (${(error as Error).name})`;
  }
  try {
    new Function("return 1")();
  } catch (error) {
    probe.function = `blocked (${(error as Error).name})`;
  }
  window.__cogicEvalProbe = probe;
}
