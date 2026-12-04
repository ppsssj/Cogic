/**
 * P18-F: switches for the measured optimization candidates (docs/p18/p18f/EXPERIMENT-PROTOCOL.md). The defaults are
 * the adopted set; a harness may override any of them through `window.__cogicPerf` (read at use time) to measure a
 * candidate alone or in a combination with one build.
 */
export type PerfFlags = { A1: boolean; A2: boolean; A2V: boolean; B1: boolean; C1: boolean; C2: boolean; C3: boolean; D1: boolean; E1: boolean };
export const PERF_DEFAULTS: PerfFlags = { A1: false, A2: false, A2V: false, B1: false, C1: false, C2: false, C3: false, D1: false, E1: false };

export function perfFlags(): PerfFlags {
  const o = (globalThis as { __cogicPerf?: Partial<PerfFlags> }).__cogicPerf;
  return o ? { ...PERF_DEFAULTS, ...o } : PERF_DEFAULTS;
}
