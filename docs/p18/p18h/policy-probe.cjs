// Arithmetic policy probe only: this is not a rendered fixture or a UX comparison.
const { adaptiveSemanticZoom, nextSemanticLod, SEMANTIC_ZOOM_THRESHOLDS: fixed } = require('../../../out/shared/semanticZoom');
const references = {
  small: { width: 500, height: 400, viewportWidth: 1200, viewportHeight: 800 },
  medium: { width: 2400, height: 1800, viewportWidth: 1200, viewportHeight: 800 },
  large: { width: 6000, height: 6000, viewportWidth: 1200, viewportHeight: 800 },
};
const sequence = [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.8, 1.2, 1.6, 2.2, 1.6, 1.4, 0.8, 0.5, 0.4, 0.3, 0.2, 0.1];
const walk = (thresholds) => {
  let current = null, transitions = 0;
  const levels = new Set();
  for (const z of sequence) {
    const next = nextSemanticLod(current, z, thresholds);
    if (current !== null && current !== next) transitions++;
    current = next;
    levels.add(current);
  }
  return { transitions, levels: [...levels] };
};
for (const [name, ref] of Object.entries(references)) {
  const candidate = adaptiveSemanticZoom(ref);
  console.log(JSON.stringify({ name, reference: ref, fitZoom: candidate.fitZoom, fixed, adaptive: candidate.thresholds, fixedWalk: walk(fixed), adaptiveWalk: walk(candidate.thresholds) }));
}
