// Fixed before execution: exact Float32 vertex equality for positions and sides; 1e-6 absolute for finite normals,
// 1e-6 relative (floor 1) for finite length, and equal non-finite classifications. Non-finite input is observational.
import { tessellateEdge, tessellateArrow } from '../../../../webview-ui/src/webgl/edgeMeshes';

const scenarios: Record<string, number[][]> = {
  normal: [[-20, 8], [0, 1], [30, -12]],
  tiny: [[0, 0], [1e-160, 1e-160]],
  underflow: [[0, 0], [1e-200, 1e-200]],
  zero: [[4, -2], [4, -2]],
  duplicate: [[1, 1], [1, 1], [2, 3]],
  negative: [[-5, -8], [-12, -17]],
  large: [[0, 0], [1e200, 1e200]],
  infinite: [[0, 0], [Infinity, 1]],
  nan: [[0, 0], [NaN, 1]],
};
const close = (a: number, b: number, tolerance: number) => Object.is(a, b) || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance);
const out: Record<string, unknown> = {};
for (const [name, pts] of Object.entries(scenarios)) {
  const cmds = pts.map((p, i) => ({ c: i ? 'L' : 'M', p })) as Parameters<typeof tessellateEdge>[0];
  const a = tessellateEdge(cmds, 'motion');
  const b = tessellateEdge(cmds, 'motion', { fast: true });
  const diffs = [];
  for (let i = 0; i < a.part.vertices.length; i++) {
    const k = i % 6, x = a.part.vertices[i], y = b.part.vertices[i];
    const tolerance = k === 2 || k === 3 ? 1e-6 : k === 4 ? 1e-6 * Math.max(1, Math.abs(x)) : 0;
    if (!close(x, y, tolerance)) diffs.push({ i, baseline: String(x), fast: String(y) });
  }
  const aa = a.end ? tessellateArrow(a.end, a.angle, 1) : null;
  const ba = b.end ? tessellateArrow(b.end, b.angle, 1) : null;
  out[name] = { diffs: diffs.slice(0, 12), diffCount: diffs.length, lengths: [String(a.length), String(b.length)], angles: [String(a.angle), String(b.angle)], arrowEqual: JSON.stringify(aa) === JSON.stringify(ba) };
}
const a = tessellateEdge([{ c: 'M', p: [0, 0] }, { c: 'L', p: [10, 20] }], 'motion');
const unrelated = tessellateEdge([{ c: 'M', p: [-4, 2] }, { c: 'L', p: [5, 8] }], 'motion');
const unrelatedBefore = [...unrelated.part.vertices];
const changed = [{ c: 'M', p: [5, 8] }, { c: 'L', p: [15, 28] }] as Parameters<typeof tessellateEdge>[0];
const reused = tessellateEdge(changed, 'motion', { reuse: a.part });
const fresh = tessellateEdge(changed, 'motion');
out.reuse = { sameArray: reused.part.vertices === a.part.vertices, matchesFresh: [...reused.part.vertices].every((x, i) => Object.is(x, fresh.part.vertices[i])), otherUnchanged: unrelatedBefore.every((x, i) => Object.is(x, unrelated.part.vertices[i])) };
let seed = 318; const rand = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 0x100000000);
let old = tessellateEdge([{c:'M',p:[0,0]},{c:'C',p:[1,2,3,4,5,6]}], 'motion');
let reusedCount = 0, allocCount = 0, mismatches = 0, crossEdgeMutations = 0;
for (let i = 0; i < 1000; i++) {
  const point = () => (rand() - .5) * 10000;
  const cmds = [{ c:'M', p:[point(),point()] }, { c:'C', p:[point(),point(),point(),point(),point(),point()] }, ...(i % 5 ? [] : [{c:'L',p:[point(),point()]}])] as Parameters<typeof tessellateEdge>[0];
  const isolated = tessellateEdge([{c:'M',p:[point(),point()]},{c:'L',p:[point(),point()]}], 'motion');
  const snapshot = [...isolated.part.vertices];
  const priorArray = old.part.vertices;
  const next = tessellateEdge(cmds, 'motion', { reuse: old.part });
  const expected = tessellateEdge(cmds, 'motion');
  if (next.part.vertices === priorArray) reusedCount++; else allocCount++;
  if (next.part.vertices.length !== expected.part.vertices.length || ![...next.part.vertices].every((v, k) => Object.is(v, expected.part.vertices[k])) || JSON.stringify(next.end) !== JSON.stringify(expected.end) || next.angle !== expected.angle) mismatches++;
  if (!snapshot.every((v, k) => Object.is(v, isolated.part.vertices[k]))) crossEdgeMutations++;
  old = next;
}
out.reuseStress = { cases:1000, reusedCount, allocCount, mismatches, crossEdgeMutations };
console.log(JSON.stringify(out, null, 2));
