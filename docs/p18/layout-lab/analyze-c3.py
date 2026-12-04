"""P18-C3A routing comparison tables from raw-c3/<graph>.json -> raw-c3/tables.md."""
import json, os
G = ['anchor-fixture', 'demo-d1', 'demo-d2', 'hono-context', 'query-client', 'excalidraw-scene', 'synthetic-650', 'vite-server']
V = ['R0 canonical', 'R1 local detour', 'R2 orthogonal search', 'R3 hybrid', 'R3n hybrid + channel nudging', 'R2s search + channel share cost', 'R3s hybrid + channel share cost', 'R2n search + channel nudging']
out = []
P = out.append
def pct(a, b): return '0' if a == b else ('—' if not b else f'{(a - b) / b * 100:+.0f}%')
for level in ['symbol', 'file']:
    P(f'\n## {level.title()} level: change vs R0 (R0 absolute)\n')
    P('| graph | variant | through-node edges | card / row / header / group hits | own re-entry | crossings | overlap | length (total / p95) | bends | ms | reuse / detour / search / fallback |')
    P('|---|---|---|---|---|---|---|---|---|---|---|')
    for g in G:
        p = f'raw-c3/{g}.json'
        if not os.path.exists(p): continue
        rows = [r for r in json.load(open(p))['rows'] if r['level'] == level]
        r0 = next((r for r in rows if r['variant'] == 'R0 canonical'), None)
        if not r0: continue
        for v in V:
            r = next((x for x in rows if x['variant'] == v), None)
            if not r: continue
            m = r['methods']
            meth = f"{m.get('reuse', 0) + m.get('samecard', 0)} / {m.get('detour', 0)} / {m.get('search', 0)} / {m.get('fallback', 0)}" if m else '—'
            if r is r0:
                h = r['hits']
                P(f"| {g} | **R0** | {r['c1']['intersectingEdges']} | {h['card']} / {h['row']} / {h['header']} / {h['group']} | {h['own']} | {r['c1']['crossings']:,} | {r['c1']['overlapLength']:,} | {r['c1']['totalLength']:,} / {r['length']['p95']:,} | {r['c1']['bends']} | 0 | — |")
            else:
                h, h0 = r['hits'], r0['hits']
                P(f"| | {v} | {pct(r['c1']['intersectingEdges'], r0['c1']['intersectingEdges'])} ({r['c1']['intersectingEdges']}) | {h['card']} / {h['row']} / {h['header']} / {h['group']} | {h['own']} | {pct(r['c1']['crossings'], r0['c1']['crossings'])} | {pct(r['c1']['overlapLength'], r0['c1']['overlapLength'])} | {pct(r['c1']['totalLength'], r0['c1']['totalLength'])} / {pct(r['length']['p95'], r0['length']['p95'])} | {r['c1']['bends']} | {r['ms']} | {meth} |")
P('\n## Invariants per run\n')
bad = []
for g in G:
    p = f'raw-c3/{g}.json'
    if not os.path.exists(p): continue
    for r in json.load(open(p))['rows']:
        if not (r['nanFree'] and r['anchorsKept']): bad.append(f"{g} {r['level']} {r['variant']}")
P('- every run NaN-free and with every anchor kept: ' + ('**yes**' if not bad else 'NO: ' + ', '.join(bad)))
open('raw-c3/tables.md', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('\n'.join(out))
