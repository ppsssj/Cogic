// Offline controlled-GC index measurement using the recorded 650-node route commands.
// Route vertex arrays are allocated before the baseline; index stores references, not copies.
import { readFileSync } from 'node:fs';
import { tessellateEdge } from '../../../../webview-ui/src/webgl/edgeMeshes';
import { EdgeHitIndex } from '../../../../src/shared/edgeHitIndex';

if (!global.gc) throw new Error('Run node --expose-gc');
const commands = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Parameters<typeof tessellateEdge>[0][];
const paths = commands.map((r) => tessellateEdge(r, 'exact').part.vertices);
const mem = () => { const m = process.memoryUsage(); return { heap: m.heapUsed, external: m.external, arrayBuffers: m.arrayBuffers, rss: m.rss }; };
global.gc(); const before = mem(), samples = [];
const index = new EdgeHitIndex();
for (let round=0;round<11;round++) {
  if (round) index.clear();
  let peakHeap = 0;
  for (let i=0;i<paths.length;i++) {
    const data=paths[i]; index.set(String(i),String(round),{data,stride:12,count:data.length/12});
    if (i%16===0) peakHeap=Math.max(peakHeap,process.memoryUsage().heapUsed);
  }
  const beforeGc=mem(); global.gc(); const afterGc=mem();
  samples.push({round,entries:index.size,segments:index.segmentCount,peakHeap,beforeGc,afterGc});
}
console.log(JSON.stringify({note:'Offline V8 heap, preallocated tessellated route arrays excluded; sampled peak is a lower bound, not a browser or GPU allocation measurement.', routeVertexBytes:paths.reduce((n,p)=>n+p.byteLength,0), before,samples},null,2));
