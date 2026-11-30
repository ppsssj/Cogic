// P16-D diagnostics: when the entry module finished evaluating (all statically imported modules have run by
// then). With the resource timing of the entry script this separates download from parse/compile/evaluate.
declare global {
  interface Window {
    __cogicBoot?: { entryEvaluatedAt: number };
  }
}

export function markEntryEvaluated() {
  window.__cogicBoot = { entryEvaluatedAt: performance.now() };
}
