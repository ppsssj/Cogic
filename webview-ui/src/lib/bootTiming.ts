// P16-D diagnostics: when the entry module finished evaluating (all statically imported modules have run by
// then). With the resource timing of the entry script this separates download from parse/compile/evaluate.
declare global {
  interface Window {
    __cogicBoot?: { entryEvaluatedAt: number };
    /** P16-E diagnostics: Content-Security-Policy violations reported to this document. */
    __cogicCspViolations?: Array<{ directive: string; blocked: string; sample: string; source: string }>;
  }
}

export function markEntryEvaluated() {
  window.__cogicBoot = { entryEvaluatedAt: performance.now() };
  const violations: NonNullable<Window["__cogicCspViolations"]> = [];
  window.__cogicCspViolations = violations;
  document.addEventListener("securitypolicyviolation", (e) => {
    if (violations.length < 50) {
      violations.push({ directive: e.effectiveDirective, blocked: e.blockedURI, sample: e.sample, source: `${e.sourceFile}:${e.lineNumber}` });
    }
  });
}
