import json, sys, statistics as S
d = json.load(open(sys.argv[1]))['probes']['transition-bench.mjs']
print('state', d['state'])
c = d.get('cold'); print('cold', c['rebuildPerTrFrame'], 'gap', c['gap'], 'long', len(c['longTasks']))
for k, runs in d['configs'].items():
    rb = [r['rebuildPerTrFrame'] for r in runs]
    print(f"{k:6} rebuild p50 {[x['p50'] for x in rb]} p95 {[x['p95'] for x in rb]} p99 {[x['p99'] for x in rb]} | gap p95 {[r['gap']['p95'] for r in runs]} over33 {[r['over33'] for r in runs]} long {[len(r['longTasks']) for r in runs]} gc {[r['gcFrames'] for r in runs]} trFrames {[r['trFrames'] for r in runs]}")
    bd = runs[-1]['breakdown']; n = bd['rebuilds'] or 1
    print('        per rebuild ms: tess %.2f mesh %.2f anchor %.2f route %.2f other %.2f | chunks inPlace %d rebuilt %d | rest %s' % (bd['tessellateMs']/n, bd['meshMs']/n, bd['anchorMs']/n, bd['routeMs']/n, bd['otherMs']/n, bd['chunkInPlace'], bd['chunkRebuilt'], runs[-1].get('rest')))
for k, runs in d['configs'].items():
    print(k, 'a2', [r.get('a2') for r in runs])
