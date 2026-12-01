// P16-E test hook: controlled WebGL failures for the guarded harness. The extension writes this meta only
// when its host process has COGIC_WEBGL_FAULT set (like COGIC_PIPELINE_PROFILE); there is no setting or UI.
// Points: chunk, warm-create, compile, resize, create, scene, frame; eval-probe (records whether eval is blocked).
// P17-G.1c: "armable" exposes window.__cogicWebglFaults so the harness can arm and disarm points during a session
// (a failure, then a Retry that succeeds or fails). Same guard: no meta, no hook.
const faults = new Set(
  (document.querySelector('meta[name="cogic-webgl-fault"]')?.getAttribute("content") ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean),
);

export type FaultPoint = "chunk" | "warm-create" | "compile" | "resize" | "create" | "scene" | "frame";

export function injectFault(point: FaultPoint) {
  if (faults.has(point)) throw new Error(`injected WebGL fault: ${point}`);
}

declare global {
  interface Window {
    /** P16-E: result of the eval probe (COGIC_WEBGL_FAULT=eval-probe), run from page script, not DevTools. */
    __cogicEvalProbe?: { eval: string; function: string };
    /** P17-G.1c test hook (COGIC_WEBGL_FAULT=armable only): arm or disarm fault points at run time. */
    __cogicWebglFaults?: { arm: (point: FaultPoint) => void; disarm: (point: FaultPoint) => void; armed: () => string[] };
  }
}

if (faults.has("armable")) {
  window.__cogicWebglFaults = {
    arm: (point) => { faults.add(point); },
    disarm: (point) => { faults.delete(point); },
    armed: () => [...faults].filter((f) => f !== "armable"),
  };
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
