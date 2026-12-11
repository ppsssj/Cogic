// Records the real JavaScript call stack at a tagged point. Used only by the R02 harness.
export const samples = [];
export function snap(tag) {
  samples.push({ tag, stack: new Error().stack });
}
