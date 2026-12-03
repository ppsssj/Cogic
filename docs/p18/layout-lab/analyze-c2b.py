"""P18-C2B guard validation tables from raw-c2b/<graph>.json (c2b-guard.mjs) -> raw-c2b/guard-tables.md."""
import json, os, sys

ORDER = ['anchor-fixture', 'demo-d1', 'demo-d2', 'hono-context', 'query-client', 'synthetic-650-nobudget', 'vite-server-nobudget', 'excalidraw-scene']
out = []
P = out.append
def pct(a, b):
    return '—' if not b else f'{(a - b) / b * 100:+.1f}%'

P('## Decisions per policy (mode guarded; one order set, Symbol / File / Folder checked)\n')
P('| graph | role | relations | G0 decision | G0 reason | G1 decision | G1 reason | first failures G0 | first failures G1 |')
P('|---|---|---|---|---|---|---|---|---|')
counts = {'G0': {}, 'G1': {}}
for g in ORDER:
    p = f'raw-c2b/{g}.json'
    if not os.path.exists(p): continue
    d = json.load(open(p))
    runs = {(r['policy'], r['mode']): r for r in d['runs']}
    cells = []
    for pol in ['G0', 'G1']:
        r = runs[(pol, 'guarded')]
        counts[pol][r['decision']] = counts[pol].get(r['decision'], 0) + 1
    def fails(r):
        return '; '.join(f"{f['level']}/{f['candidate']}/{f['gate']} {round(f['value']):,}>{round(f['limit']):,}" for f in r['failures'][:4])
    g0, g1 = runs[('G0', 'guarded')], runs[('G1', 'guarded')]
    P(f"| {g} | {d['role']} | {d['relations']} | {g0['decision']} | {g0['reason']} | {g1['decision']} | {g1['reason']} | {fails(g0)} | {fails(g1)} |")
P('')
for pol in ['G0', 'G1']:
    P(f"- **{pol}**: " + ', '.join(f'{k} {v}' for k, v in sorted(counts[pol].items())))
P('\n## Candidate metrics vs C0 per level (absolute C0, then change; bends absolute; area and aspect)\n')
P('| graph | level | candidate | crossings | through | bends (abs) | length | area | aspect |')
P('|---|---|---|---|---|---|---|---|---|')
for g in ORDER:
    p = f'raw-c2b/{g}.json'
    if not os.path.exists(p): continue
    d = json.load(open(p))
    r = next(x for x in d['runs'] if x['policy'] == 'G0' and x['mode'] == 'guarded')
    for lv, v in r['quality'].items():
        c0 = v['c0']
        P(f"| {g} | {lv} | C0 | {c0['crossings']:,} | {c0['throughEdges']:,} | {c0['bends']:,} | {round(c0['totalLength']):,} | {c0['bboxArea']/1e6:.1f} M | {c0['aspect']:.2f} |")
        for c in ['c5lite', 'cards']:
            if c not in v: continue
            m = v[c]
            P(f"| | | {c} | {pct(m['crossings'], c0['crossings'])} | {pct(m['throughEdges'], c0['throughEdges'])} | {m['bends']:,} ({pct(m['bends'], c0['bends'])}) | {pct(m['totalLength'], c0['totalLength'])} | {pct(m['bboxArea'], c0['bboxArea'])} | {m['aspect']:.2f} |")
P('\n## Stage timings (G0 guarded, exhaustive lab run; ms)\n')
P('| graph | aggregate | cardOrder | groupOrder | localGuard | guardBaseline | globalGuard | fallbackGuard | total | peak RSS |')
P('|---|---|---|---|---|---|---|---|---|---|')
for g in ORDER:
    p = f'raw-c2b/{g}.json'
    if not os.path.exists(p): continue
    d = json.load(open(p))
    r = next(x for x in d['runs'] if x['policy'] == 'G0' and x['mode'] == 'guarded')
    t = r['timings']
    P(f"| {g} | " + ' | '.join(str(t.get(k, '—')) for k in ['aggregate', 'cardOrder', 'groupOrder', 'localGuard', 'guardBaseline', 'globalGuard', 'fallbackGuard']) + f" | {r['totalMs']} | {d.get('peakRssMB')} MB |")
open('raw-c2b/guard-tables.md', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('\n'.join(out))
